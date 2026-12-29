package subscription

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

func openTestStore(t *testing.T) (*Store, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "nested", "subscriptions.json")
	store, err := OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	return store, path
}

func TestStoreCRUDAndEnableDisable(t *testing.T) {
	store, path := openTestStore(t)

	// Missing file = empty store, and Open does not create it.
	if groups, err := store.List(); err != nil || len(groups) != 0 {
		t.Fatalf("initial List = %v, %v", groups, err)
	}
	if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("store file should not exist before first write: %v", err)
	}

	created, err := store.Create(testGroup())
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(created.ID, "sub-") || ValidateID(created.ID) != nil {
		t.Errorf("generated id = %q", created.ID)
	}
	if created.CreatedAt.IsZero() || !created.CreatedAt.Equal(created.UpdatedAt) {
		t.Errorf("timestamps = %v / %v", created.CreatedAt, created.UpdatedAt)
	}
	if created.Nodes[0].Region.NameZH != "日本" || created.Nodes[0].Port != 443 {
		t.Errorf("stored group not normalized: %+v", created.Nodes[0])
	}
	if info, err := os.Stat(path); err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("store file mode = %v, %v; want 0600", info.Mode().Perm(), err)
	}

	// Explicit ID + duplicate rejection.
	explicit := testGroup()
	explicit.ID = "east-asia"
	if _, err := store.Create(explicit); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Create(explicit); !errors.Is(err, ErrAlreadyExists) {
		t.Errorf("duplicate create err = %v", err)
	}

	got, err := store.Get("east-asia")
	if err != nil || got.Name != "东亚" || len(got.Nodes) != 2 {
		t.Fatalf("Get = %+v, %v", got, err)
	}
	// Returned groups are copies.
	got.Nodes[0].Host = "changed.example.com"
	again, _ := store.Get("east-asia")
	if again.Nodes[0].Host == "changed.example.com" {
		t.Error("Get returned aliased nodes")
	}
	if _, err := store.Get("missing-id"); !errors.Is(err, ErrNotFound) {
		t.Errorf("Get missing err = %v", err)
	}
	if _, err := store.Get("bad/id"); !errors.Is(err, ErrInvalidID) {
		t.Errorf("Get invalid err = %v", err)
	}

	// Update preserves CreatedAt and bumps UpdatedAt.
	before := again
	time.Sleep(2 * time.Millisecond)
	before.Name = "东亚精选"
	before.Nodes = before.Nodes[:1]
	updated, err := store.Update(before)
	if err != nil {
		t.Fatal(err)
	}
	if !updated.CreatedAt.Equal(before.CreatedAt) || !updated.UpdatedAt.After(before.UpdatedAt) {
		t.Errorf("update timestamps = %v / %v (was %v / %v)",
			updated.CreatedAt, updated.UpdatedAt, before.CreatedAt, before.UpdatedAt)
	}
	noID := testGroup()
	if _, err := store.Update(noID); !errors.Is(err, ErrInvalidID) {
		t.Errorf("update without id err = %v", err)
	}
	ghost := testGroup()
	ghost.ID = "ghost-group"
	if _, err := store.Update(ghost); !errors.Is(err, ErrNotFound) {
		t.Errorf("update missing err = %v", err)
	}

	// Disable / enable; a redundant SetEnabled leaves UpdatedAt alone.
	disabled, err := store.SetEnabled("east-asia", false)
	if err != nil || disabled.Enabled {
		t.Fatalf("SetEnabled(false) = %+v, %v", disabled, err)
	}
	same, err := store.SetEnabled("east-asia", false)
	if err != nil || !same.UpdatedAt.Equal(disabled.UpdatedAt) {
		t.Errorf("redundant SetEnabled bumped UpdatedAt: %v vs %v", same.UpdatedAt, disabled.UpdatedAt)
	}
	if _, err := Generate(disabled, FormatClash, ""); !errors.Is(err, ErrGroupDisabled) {
		t.Errorf("generate disabled err = %v", err)
	}
	enabled, err := store.SetEnabled("east-asia", true)
	if err != nil || !enabled.Enabled {
		t.Fatalf("SetEnabled(true) = %+v, %v", enabled, err)
	}
	if _, err := store.SetEnabled("ghost-group", true); !errors.Is(err, ErrNotFound) {
		t.Errorf("SetEnabled missing err = %v", err)
	}

	// Persistence: a fresh Store on the same file sees both groups.
	reopened, err := OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	groups, err := reopened.List()
	if err != nil || len(groups) != 2 {
		t.Fatalf("reopened List = %d groups, %v", len(groups), err)
	}

	if err := store.Delete(created.ID); err != nil {
		t.Fatal(err)
	}
	if err := store.Delete(created.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("second Delete err = %v", err)
	}
	if groups, _ := store.List(); len(groups) != 1 {
		t.Errorf("after delete List = %d groups", len(groups))
	}
}

func TestStoreRejectsCorruptFile(t *testing.T) {
	dir := t.TempDir()
	for name, content := range map[string]string{
		"not json":         "{oops",
		"wrong version":    `{"version":99,"groups":[]}`,
		"unknown field":    `{"version":1,"groups":[],"surprise":true}`,
		"duplicate ids":    `{"version":1,"groups":[{"id":"group-a","name":"a","enabled":true,"nodes":[]},{"id":"group-a","name":"b","enabled":true,"nodes":[]}]}`,
		"group without id": `{"version":1,"groups":[{"name":"a","enabled":true,"nodes":[]}]}`,
		"trailing data":    `{"version":1,"groups":[]} {"version":1}`,
	} {
		path := filepath.Join(dir, strings.ReplaceAll(name, " ", "-")+".json")
		if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
		if _, err := OpenStore(path); err == nil {
			t.Errorf("%s: OpenStore succeeded, want error", name)
		}
		// The corrupt file must be left exactly as it was.
		data, _ := os.ReadFile(path)
		if string(data) != content {
			t.Errorf("%s: corrupt file was modified", name)
		}
	}
	if _, err := OpenStore(""); err == nil {
		t.Error("OpenStore with empty path succeeded")
	}
}

func TestStoreConcurrentCreates(t *testing.T) {
	store, _ := openTestStore(t)
	const n = 24
	var wg sync.WaitGroup
	errs := make(chan error, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := store.Create(testGroup())
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	groups, err := store.List()
	if err != nil || len(groups) != n {
		t.Fatalf("List = %d groups, %v; want %d", len(groups), err, n)
	}
	ids := map[string]bool{}
	for _, g := range groups {
		if ids[g.ID] {
			t.Fatalf("duplicate generated id %q", g.ID)
		}
		ids[g.ID] = true
	}
}
