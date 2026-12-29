package subscription

import (
	"fmt"
	rand "math/rand/v2"
	"strings"
	"time"
)

// Keepalive defaults: one cycle every 30 minutes, one retry per failed
// probe, at most three restarts of a region's instance before giving up on
// it, and a circuit breaker that opens when more than eight regions have
// finally failed within one cycle.
const (
	KeepaliveInterval         = 30 * time.Minute
	KeepaliveMaxRetries       = 1
	KeepaliveMaxRestarts      = 3
	KeepaliveFailureThreshold = 8
)

// KeepaliveConfig tunes the pure keepalive logic. Zero fields take the
// defaults above, so the zero value is the standard policy.
type KeepaliveConfig struct {
	// Interval is the cycle period; also the circuit-breaker cooldown.
	Interval time.Duration
	// StaggerWindow spreads task start offsets across this window from the
	// cycle start. Zero means the full Interval.
	StaggerWindow time.Duration
	// MaxRetries is how many times a failed probe is retried before the
	// region's instance is restarted (default 1: two probes in total).
	MaxRetries int
	// MaxRestarts caps consecutive restarts of one region's instance;
	// a success (or ResetRegion) clears the count.
	MaxRestarts int
	// FailureThreshold is the number of final failures tolerated per
	// cycle; one more opens the circuit breaker.
	FailureThreshold int
}

// DefaultKeepaliveConfig returns the standard policy explicitly.
func DefaultKeepaliveConfig() KeepaliveConfig {
	return KeepaliveConfig{
		Interval:         KeepaliveInterval,
		StaggerWindow:    KeepaliveInterval,
		MaxRetries:       KeepaliveMaxRetries,
		MaxRestarts:      KeepaliveMaxRestarts,
		FailureThreshold: KeepaliveFailureThreshold,
	}
}

func (c KeepaliveConfig) normalized() (KeepaliveConfig, error) {
	out := c
	if out.Interval == 0 {
		out.Interval = KeepaliveInterval
	}
	if out.StaggerWindow == 0 {
		out.StaggerWindow = out.Interval
	}
	if out.MaxRetries == 0 {
		out.MaxRetries = KeepaliveMaxRetries
	}
	if out.MaxRestarts == 0 {
		out.MaxRestarts = KeepaliveMaxRestarts
	}
	if out.FailureThreshold == 0 {
		out.FailureThreshold = KeepaliveFailureThreshold
	}
	if out.Interval < 0 || out.StaggerWindow < 0 || out.MaxRetries < 0 ||
		out.MaxRestarts < 0 || out.FailureThreshold < 0 {
		return KeepaliveConfig{}, fmt.Errorf("%w: values must not be negative: %+v", ErrInvalidConfig, c)
	}
	if out.StaggerWindow > out.Interval {
		return KeepaliveConfig{}, fmt.Errorf("%w: stagger window %s exceeds interval %s", ErrInvalidConfig, out.StaggerWindow, out.Interval)
	}
	return out, nil
}

// KeepaliveTask is one region's slot in a cycle. Tasks run serially in
// Index order — never in parallel — and Offset is the earliest start
// relative to the cycle start (staggering). If a task overruns the next
// offset, the next task simply starts when the previous one finishes.
type KeepaliveTask struct {
	Region string
	Index  int
	Offset time.Duration
}

// PlanKeepaliveCycle builds one cycle over regions: duplicates are dropped,
// the order is shuffled (so no region is always first or always last), and
// start offsets are spread evenly across the stagger window. shuffle has
// the math/rand Shuffle signature; nil uses the global random source.
// Pass a deterministic shuffle in tests.
func PlanKeepaliveCycle(regions []string, cfg KeepaliveConfig, shuffle func(n int, swap func(i, j int))) ([]KeepaliveTask, error) {
	normalized, err := cfg.normalized()
	if err != nil {
		return nil, err
	}
	seen := map[string]bool{}
	ordered := make([]string, 0, len(regions))
	for _, region := range regions {
		code := strings.ToUpper(strings.TrimSpace(region))
		if FlagEmoji(code) == "" {
			return nil, fmt.Errorf("%w: keepalive region %q is not a two-letter country code", ErrInvalidNode, region)
		}
		if !seen[code] {
			seen[code] = true
			ordered = append(ordered, code)
		}
	}
	if shuffle == nil {
		shuffle = rand.Shuffle
	}
	shuffle(len(ordered), func(i, j int) { ordered[i], ordered[j] = ordered[j], ordered[i] })

	tasks := make([]KeepaliveTask, len(ordered))
	for i, code := range ordered {
		tasks[i] = KeepaliveTask{
			Region: code,
			Index:  i,
			Offset: normalized.StaggerWindow * time.Duration(i) / time.Duration(len(ordered)),
		}
	}
	return tasks, nil
}

// KeepaliveAction is what the executor should do next for a region.
type KeepaliveAction string

const (
	// ActionRetry: probe the region again (Decision.Attempt is the next
	// attempt number).
	ActionRetry KeepaliveAction = "retry"
	// ActionRestart: restart the region's instance, then probe again from
	// attempt 0.
	ActionRestart KeepaliveAction = "restart"
	// ActionGiveUp: leave the region alone for the rest of this cycle;
	// the failure has been counted toward the circuit breaker.
	ActionGiveUp KeepaliveAction = "give_up"
	// ActionCircuitOpen: stop the whole cycle now; too many regions have
	// failed, which points at a systemic problem rather than one region.
	ActionCircuitOpen KeepaliveAction = "circuit_open"
)

// KeepaliveDecision is the tracker's verdict after a failed probe.
type KeepaliveDecision struct {
	Action   KeepaliveAction
	Region   string
	Attempt  int // next attempt number, for ActionRetry
	Restarts int // consecutive restarts of this region so far
	Failures int // final failures counted in this cycle so far
}

// KeepaliveTracker is the stateful half of the keepalive logic: it counts
// final failures per cycle, consecutive restarts per region, and the
// circuit breaker. It performs no I/O and starts no goroutines; the
// executor probes/restarts and reports outcomes. Not safe for concurrent
// use — the serial cycle design means one executor drives it.
type KeepaliveTracker struct {
	cfg         KeepaliveConfig
	failures    int
	restarts    map[string]int
	circuitOpen bool
	openedAt    time.Time
}

// NewKeepaliveTracker returns a tracker with the given policy (zero fields
// take the defaults).
func NewKeepaliveTracker(cfg KeepaliveConfig) (*KeepaliveTracker, error) {
	normalized, err := cfg.normalized()
	if err != nil {
		return nil, err
	}
	return &KeepaliveTracker{cfg: normalized, restarts: map[string]int{}}, nil
}

// Config returns the tracker's effective policy.
func (t *KeepaliveTracker) Config() KeepaliveConfig { return t.cfg }

// BeginCycle starts a cycle at now: the per-cycle failure count resets.
// When the circuit breaker is open it returns ErrCircuitOpen until the
// cooldown (one Interval from when it opened) has elapsed; the first cycle
// after that is a trial — if it again exceeds the failure threshold the
// breaker re-opens.
func (t *KeepaliveTracker) BeginCycle(now time.Time) error {
	if t.circuitOpen {
		if now.Before(t.openedAt.Add(t.cfg.Interval)) {
			return fmt.Errorf("%w: opened at %s, cooldown until %s",
				ErrCircuitOpen, t.openedAt.Format(time.RFC3339),
				t.openedAt.Add(t.cfg.Interval).Format(time.RFC3339))
		}
		t.circuitOpen = false
	}
	t.failures = 0
	return nil
}

// PlanCycle is BeginCycle plus PlanKeepaliveCycle with the tracker's
// policy.
func (t *KeepaliveTracker) PlanCycle(regions []string, now time.Time, shuffle func(n int, swap func(i, j int))) ([]KeepaliveTask, error) {
	if err := t.BeginCycle(now); err != nil {
		return nil, err
	}
	return PlanKeepaliveCycle(regions, t.cfg, shuffle)
}

// NextCycleStart is when the cycle after one starting at start begins.
func (t *KeepaliveTracker) NextCycleStart(start time.Time) time.Time {
	return start.Add(t.cfg.Interval)
}

// OnSuccess records a successful probe: the region's consecutive-restart
// count clears.
func (t *KeepaliveTracker) OnSuccess(region string) {
	delete(t.restarts, normalizeRegionCode(region))
}

// OnFailure records a failed probe. attempt is the attempt that just
// failed: 0 for the first probe, 1 for the retry, and so on (restarting
// resets the executor's attempt counter to 0). The returned decision says
// whether to retry, restart the instance, give up on the region for this
// cycle, or stop the whole cycle because the circuit breaker opened
// (final failures in this cycle exceeded the threshold).
func (t *KeepaliveTracker) OnFailure(region string, attempt int, now time.Time) KeepaliveDecision {
	code := normalizeRegionCode(region)
	decision := KeepaliveDecision{Region: code, Restarts: t.restarts[code], Failures: t.failures}
	if t.circuitOpen {
		decision.Action = ActionCircuitOpen
		return decision
	}
	if attempt < 0 {
		attempt = 0
	}
	switch {
	case attempt < t.cfg.MaxRetries:
		decision.Action = ActionRetry
		decision.Attempt = attempt + 1
	case t.restarts[code] < t.cfg.MaxRestarts:
		t.restarts[code]++
		decision.Action = ActionRestart
		decision.Restarts = t.restarts[code]
	default:
		t.failures++
		decision.Failures = t.failures
		if t.failures > t.cfg.FailureThreshold {
			t.circuitOpen = true
			t.openedAt = now
			decision.Action = ActionCircuitOpen
		} else {
			decision.Action = ActionGiveUp
		}
	}
	return decision
}

// Failures returns the final failures counted in the current cycle.
func (t *KeepaliveTracker) Failures() int { return t.failures }

// Restarts returns the region's consecutive restart count.
func (t *KeepaliveTracker) Restarts(region string) int {
	return t.restarts[normalizeRegionCode(region)]
}

// CircuitOpen reports whether the breaker is currently open. It stays
// reported open after the cooldown until BeginCycle starts the trial
// cycle or Reset is called.
func (t *KeepaliveTracker) CircuitOpen() bool { return t.circuitOpen }

// ResetRegion clears one region's restart count (for example after manual
// intervention), without touching the cycle failure count or the breaker.
func (t *KeepaliveTracker) ResetRegion(region string) {
	delete(t.restarts, normalizeRegionCode(region))
}

// Reset clears all tracker state, including an open circuit breaker.
func (t *KeepaliveTracker) Reset() {
	t.failures = 0
	t.restarts = map[string]int{}
	t.circuitOpen = false
	t.openedAt = time.Time{}
}

func normalizeRegionCode(region string) string {
	return strings.ToUpper(strings.TrimSpace(region))
}
