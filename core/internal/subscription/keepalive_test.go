package subscription

import (
	"errors"
	"fmt"
	"testing"
	"time"
)

// reverseShuffle is a deterministic stand-in for random shuffling.
func reverseShuffle(n int, swap func(i, j int)) {
	for i, j := 0, n-1; i < j; i, j = i+1, j-1 {
		swap(i, j)
	}
}

func TestPlanKeepaliveCycleStaggerAndShuffle(t *testing.T) {
	tasks, err := PlanKeepaliveCycle(
		[]string{"JP", "sg", "US", "JP", "DE"}, KeepaliveConfig{}, reverseShuffle)
	if err != nil {
		t.Fatal(err)
	}
	// Duplicates dropped, codes normalized, order shuffled (reversed here).
	wantOrder := []string{"DE", "US", "SG", "JP"}
	if len(tasks) != len(wantOrder) {
		t.Fatalf("tasks = %v", tasks)
	}
	for i, task := range tasks {
		if task.Region != wantOrder[i] || task.Index != i {
			t.Errorf("task %d = %+v, want region %s", i, task, wantOrder[i])
		}
		// Serial stagger: offsets spread evenly across the 30-minute cycle.
		wantOffset := time.Duration(i) * KeepaliveInterval / time.Duration(len(tasks))
		if task.Offset != wantOffset {
			t.Errorf("task %d offset = %s, want %s", i, task.Offset, wantOffset)
		}
		if i > 0 && task.Offset <= tasks[i-1].Offset {
			t.Errorf("offsets not increasing: %v", tasks)
		}
	}
	if tasks[len(tasks)-1].Offset >= KeepaliveInterval {
		t.Errorf("last offset %s must stay inside the cycle", tasks[len(tasks)-1].Offset)
	}

	// A narrower stagger window compresses the offsets.
	tasks, err = PlanKeepaliveCycle([]string{"JP", "SG"},
		KeepaliveConfig{StaggerWindow: 10 * time.Minute}, reverseShuffle)
	if err != nil {
		t.Fatal(err)
	}
	if tasks[0].Offset != 0 || tasks[1].Offset != 5*time.Minute {
		t.Errorf("stagger offsets = %v", tasks)
	}

	if tasks, err := PlanKeepaliveCycle(nil, KeepaliveConfig{}, nil); err != nil || len(tasks) != 0 {
		t.Errorf("empty plan = %v, %v", tasks, err)
	}
	if _, err := PlanKeepaliveCycle([]string{"JPN"}, KeepaliveConfig{}, nil); err == nil {
		t.Error("invalid region code accepted")
	}
	if _, err := PlanKeepaliveCycle([]string{"JP"},
		KeepaliveConfig{Interval: time.Minute, StaggerWindow: time.Hour}, nil); !errors.Is(err, ErrInvalidConfig) {
		t.Errorf("oversized stagger err = %v", err)
	}
	if _, err := NewKeepaliveTracker(KeepaliveConfig{MaxRestarts: -1}); !errors.Is(err, ErrInvalidConfig) {
		t.Errorf("negative config err = %v", err)
	}
}

// driveFailure runs one region through probe-fail cycles until the tracker
// gives up or opens the circuit, returning the action sequence.
func driveFailure(t *testing.T, tracker *KeepaliveTracker, region string, now time.Time) []KeepaliveAction {
	t.Helper()
	var actions []KeepaliveAction
	attempt := 0
	for i := 0; i < 20; i++ {
		decision := tracker.OnFailure(region, attempt, now)
		actions = append(actions, decision.Action)
		switch decision.Action {
		case ActionRetry:
			if decision.Attempt != attempt+1 {
				t.Fatalf("retry decision attempt = %d, want %d", decision.Attempt, attempt+1)
			}
			attempt = decision.Attempt
		case ActionRestart:
			attempt = 0 // executor restarts, then probes from scratch
		case ActionGiveUp, ActionCircuitOpen:
			return actions
		default:
			t.Fatalf("unknown action %q", decision.Action)
		}
	}
	t.Fatal("failure drive did not terminate")
	return nil
}

func TestKeepaliveRetryRestartGiveUp(t *testing.T) {
	tracker, err := NewKeepaliveTracker(KeepaliveConfig{})
	if err != nil {
		t.Fatal(err)
	}
	if cfg := tracker.Config(); cfg != DefaultKeepaliveConfig() {
		t.Errorf("zero config = %+v, want defaults %+v", cfg, DefaultKeepaliveConfig())
	}
	now := time.Date(2026, 12, 30, 0, 0, 0, 0, time.UTC)
	if err := tracker.BeginCycle(now); err != nil {
		t.Fatal(err)
	}

	// Fail, retry once, restart — three restarts — then give up.
	actions := driveFailure(t, tracker, "JP", now)
	want := []KeepaliveAction{
		ActionRetry, ActionRestart,
		ActionRetry, ActionRestart,
		ActionRetry, ActionRestart,
		ActionRetry, ActionGiveUp,
	}
	if fmt.Sprint(actions) != fmt.Sprint(want) {
		t.Errorf("actions = %v, want %v", actions, want)
	}
	if tracker.Restarts("JP") != KeepaliveMaxRestarts {
		t.Errorf("restarts = %d, want %d", tracker.Restarts("JP"), KeepaliveMaxRestarts)
	}
	if tracker.Failures() != 1 || tracker.CircuitOpen() {
		t.Errorf("failures = %d, circuit open = %v", tracker.Failures(), tracker.CircuitOpen())
	}

	// Next cycle: the restart budget is still exhausted (consecutive cap),
	// so one retry then straight to give-up — until a success clears it.
	if err := tracker.BeginCycle(now.Add(KeepaliveInterval)); err != nil {
		t.Fatal(err)
	}
	if tracker.Failures() != 0 {
		t.Errorf("failures not reset by BeginCycle: %d", tracker.Failures())
	}
	actions = driveFailure(t, tracker, "JP", now)
	if fmt.Sprint(actions) != fmt.Sprint([]KeepaliveAction{ActionRetry, ActionGiveUp}) {
		t.Errorf("second-cycle actions = %v", actions)
	}
	tracker.OnSuccess("jp")
	if tracker.Restarts("JP") != 0 {
		t.Errorf("success did not clear restarts: %d", tracker.Restarts("JP"))
	}
	actions = driveFailure(t, tracker, "JP", now)
	if actions[1] != ActionRestart {
		t.Errorf("after success actions = %v, want restart budget restored", actions)
	}
}

func TestKeepaliveCircuitBreaker(t *testing.T) {
	tracker, err := NewKeepaliveTracker(KeepaliveConfig{})
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 30, 0, 0, 0, 0, time.UTC)
	if err := tracker.BeginCycle(now); err != nil {
		t.Fatal(err)
	}

	// Eight final failures are tolerated; the ninth opens the breaker.
	regions := []string{"JP", "SG", "US", "DE", "GB", "KR", "AU", "TH", "HK", "TW"}
	for i, region := range regions[:8] {
		actions := driveFailure(t, tracker, region, now)
		if actions[len(actions)-1] != ActionGiveUp {
			t.Fatalf("region %d (%s) actions = %v, want give_up", i, region, actions)
		}
		if tracker.CircuitOpen() {
			t.Fatalf("circuit opened at %d failures, want >8", i+1)
		}
	}
	actions := driveFailure(t, tracker, regions[8], now)
	if actions[len(actions)-1] != ActionCircuitOpen {
		t.Fatalf("ninth failure actions = %v, want circuit_open", actions)
	}
	if !tracker.CircuitOpen() || tracker.Failures() != 9 {
		t.Errorf("circuit open = %v, failures = %d", tracker.CircuitOpen(), tracker.Failures())
	}
	// Further failures short-circuit immediately.
	if decision := tracker.OnFailure(regions[9], 0, now); decision.Action != ActionCircuitOpen {
		t.Errorf("post-breaker decision = %v", decision.Action)
	}

	// Cooldown: no new cycle until one interval after the breaker opened.
	if err := tracker.BeginCycle(now.Add(KeepaliveInterval - time.Second)); !errors.Is(err, ErrCircuitOpen) {
		t.Errorf("BeginCycle during cooldown err = %v", err)
	}
	if _, err := tracker.PlanCycle(regions, now.Add(time.Minute), reverseShuffle); !errors.Is(err, ErrCircuitOpen) {
		t.Errorf("PlanCycle during cooldown err = %v", err)
	}
	trial := now.Add(KeepaliveInterval)
	tasks, err := tracker.PlanCycle(regions, trial, reverseShuffle)
	if err != nil || len(tasks) != len(regions) {
		t.Fatalf("trial PlanCycle = %d tasks, %v", len(tasks), err)
	}
	if tracker.CircuitOpen() || tracker.Failures() != 0 {
		t.Errorf("trial cycle state: open=%v failures=%d", tracker.CircuitOpen(), tracker.Failures())
	}
	if got := tracker.NextCycleStart(trial); !got.Equal(trial.Add(KeepaliveInterval)) {
		t.Errorf("NextCycleStart = %v", got)
	}

	// Reset clears everything, including an open breaker.
	tracker.Reset()
	if tracker.CircuitOpen() || tracker.Failures() != 0 || tracker.Restarts("JP") != 0 {
		t.Error("Reset did not clear tracker state")
	}
}
