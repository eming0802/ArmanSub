package service

import (
	"errors"
	"sync"
	"testing"

	"github.com/armanlife/arman-vpn-client/core/internal/config"
)

// The revision claim is a CAS: of two claims from the same expected
// revision only one wins, and a rollback only undoes its own claim.
func TestClaimSettingsRevisionCAS(t *testing.T) {
	d := newTestDaemon(t)
	base := d.settingsRevision()
	var wg sync.WaitGroup
	results := make(chan error, 2)
	for range 2 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _, err := d.claimSettingsRevision(&base)
			results <- err
		}()
	}
	wg.Wait()
	close(results)
	wins := 0
	for err := range results {
		if err == nil {
			wins++
		} else if !errors.Is(err, errSettingsConflict) {
			t.Fatalf("claim error = %v, want conflict", err)
		}
	}
	if wins != 1 {
		t.Fatalf("claims from revision %d: %d wins, want 1", base, wins)
	}
	if got := d.settingsRevision(); got != base+1 {
		t.Fatalf("revision = %d, want %d", got, base+1)
	}
	// A stale rollback does not rewind a newer claim.
	d.rollbackSettingsRevision(base-1, base)
	if got := d.settingsRevision(); got != base+1 {
		t.Fatalf("stale rollback moved revision to %d", got)
	}
	d.rollbackSettingsRevision(base, base+1)
	if got := d.settingsRevision(); got != base {
		t.Fatalf("rollback revision = %d, want %d", got, base)
	}
}

// A save that fails validation rolls its revision claim back.
func TestFailedSettingsSaveRollsBackRevision(t *testing.T) {
	d := newTestDaemon(t)
	rev := d.settingsRevision()
	next := d.config()
	next.Proxy.Transport = "h4"
	if _, err := d.updateSettingsRev(next, nil, &rev); err == nil {
		t.Fatal("invalid transport must fail")
	}
	if got := d.settingsRevision(); got != rev {
		t.Fatalf("revision after failed save = %d, want %d", got, rev)
	}
}

// Account writes go through the unified settings path: they bump the
// revision (a stale dashboard snapshot then conflicts) and normalize
// removed features away.
func TestAccountWriteBumpsRevisionAndNormalizes(t *testing.T) {
	d := newTestDaemon(t)
	id := addTestAccount(t, d, "a")
	d.mu.Lock()
	d.cfg.Network.APIRelay = "https://relay.example/"
	d.cfg.Network.APIRelayEnabled = true
	d.mu.Unlock()
	rev := d.settingsRevision()
	if err := d.setAccountEnabled(id, false); err != nil {
		t.Fatal(err)
	}
	if got := d.settingsRevision(); got != rev+1 {
		t.Fatalf("revision after account write = %d, want %d", got, rev+1)
	}
	saved, _, err := config.Load(d.paths.Config)
	if err != nil {
		t.Fatal(err)
	}
	if len(saved.Accounts.Order) != 1 || saved.Accounts.Order[0].Enabled {
		t.Fatalf("account not disabled in saved config: %+v", saved.Accounts.Order)
	}
	if saved.Network.APIRelay != "" || saved.Network.APIRelayEnabled {
		t.Fatalf("relay not normalized away: %+v", saved.Network)
	}
	if saved.SettingsRevision != rev+1 {
		t.Fatalf("saved revision = %d, want %d", saved.SettingsRevision, rev+1)
	}
	// The pre-write snapshot is stale now.
	stale := d.config()
	if _, err := d.updateSettingsRev(stale, nil, &rev); !errors.Is(err, errSettingsConflict) {
		t.Fatalf("stale PUT after account write: %v, want conflict", err)
	}
}
