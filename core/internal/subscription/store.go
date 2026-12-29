package subscription

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// storeFile is the on-disk JSON shape. Version guards future migrations:
// an unknown version is an error rather than a silent misread.
type storeFile struct {
	Version int     `json:"version"`
	Groups  []Group `json:"groups"`
}

const storeVersion = 1

// Store persists subscription groups in one local JSON file.
//
// Every operation reloads the file under a mutex, so several Store values
// in one process stay consistent and external edits are picked up; writes
// go to a temp file in the same directory and are renamed over the target,
// so a crash cannot leave a half-written file. The file is created with
// mode 0600 (it contains node UUIDs) and its directory with 0700 when the
// store has to create it. There is no cross-process lock: one process
// should own a given file.
type Store struct {
	path  string
	mu    sync.Mutex
	now   func() time.Time
	newID func() (string, error)
}

// OpenStore opens (but does not yet create) the store at path. An existing
// file is parsed and validated now so corruption surfaces at startup; a
// missing file simply means an empty store until the first write.
func OpenStore(path string) (*Store, error) {
	if strings.TrimSpace(path) == "" {
		return nil, errors.New("subscription: store path is required")
	}
	s := &Store{path: path, now: time.Now, newID: generateID}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, err := s.loadLocked(); err != nil {
		return nil, err
	}
	return s, nil
}

// Path returns the store's file path.
func (s *Store) Path() string { return s.path }

// Create validates and stores a new group. An empty ID is generated
// ("sub-" plus 18 hex characters); a supplied ID must pass ValidateID and
// be unused. CreatedAt/UpdatedAt are set by the store. The stored group
// (normalized) is returned.
func (s *Store) Create(g Group) (Group, error) {
	normalized, err := g.Normalize()
	if err != nil {
		return Group{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	file, err := s.loadLocked()
	if err != nil {
		return Group{}, err
	}
	if normalized.ID == "" {
		id, err := s.uniqueIDLocked(file)
		if err != nil {
			return Group{}, err
		}
		normalized.ID = id
	} else if indexOf(file.Groups, normalized.ID) >= 0 {
		return Group{}, fmt.Errorf("%w: %q", ErrAlreadyExists, normalized.ID)
	}
	now := s.now().UTC()
	normalized.CreatedAt = now
	normalized.UpdatedAt = now
	file.Groups = append(file.Groups, normalized)
	if err := s.saveLocked(file); err != nil {
		return Group{}, err
	}
	return normalized.Clone(), nil
}

// Get returns the group with the given ID, or ErrNotFound.
func (s *Store) Get(id string) (Group, error) {
	if err := ValidateID(id); err != nil {
		return Group{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	file, err := s.loadLocked()
	if err != nil {
		return Group{}, err
	}
	if i := indexOf(file.Groups, id); i >= 0 {
		return file.Groups[i].Clone(), nil
	}
	return Group{}, fmt.Errorf("%w: %q", ErrNotFound, id)
}

// List returns all groups in insertion order.
func (s *Store) List() ([]Group, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	file, err := s.loadLocked()
	if err != nil {
		return nil, err
	}
	out := make([]Group, len(file.Groups))
	for i, g := range file.Groups {
		out[i] = g.Clone()
	}
	return out, nil
}

// Update replaces the stored group with the same ID (which is required and
// must exist). CreatedAt is preserved from the stored group; UpdatedAt is
// bumped. The stored group (normalized) is returned.
func (s *Store) Update(g Group) (Group, error) {
	normalized, err := g.Normalize()
	if err != nil {
		return Group{}, err
	}
	if normalized.ID == "" {
		return Group{}, fmt.Errorf("%w: update requires an id", ErrInvalidID)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	file, err := s.loadLocked()
	if err != nil {
		return Group{}, err
	}
	i := indexOf(file.Groups, normalized.ID)
	if i < 0 {
		return Group{}, fmt.Errorf("%w: %q", ErrNotFound, normalized.ID)
	}
	normalized.CreatedAt = file.Groups[i].CreatedAt
	normalized.UpdatedAt = s.now().UTC()
	file.Groups[i] = normalized
	if err := s.saveLocked(file); err != nil {
		return Group{}, err
	}
	return normalized.Clone(), nil
}

// Delete removes the group with the given ID, or returns ErrNotFound.
func (s *Store) Delete(id string) error {
	if err := ValidateID(id); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	file, err := s.loadLocked()
	if err != nil {
		return err
	}
	i := indexOf(file.Groups, id)
	if i < 0 {
		return fmt.Errorf("%w: %q", ErrNotFound, id)
	}
	file.Groups = append(file.Groups[:i], file.Groups[i+1:]...)
	return s.saveLocked(file)
}

// SetEnabled flips a group's enabled flag. Setting the value it already
// has is a no-op that leaves UpdatedAt untouched.
func (s *Store) SetEnabled(id string, enabled bool) (Group, error) {
	if err := ValidateID(id); err != nil {
		return Group{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	file, err := s.loadLocked()
	if err != nil {
		return Group{}, err
	}
	i := indexOf(file.Groups, id)
	if i < 0 {
		return Group{}, fmt.Errorf("%w: %q", ErrNotFound, id)
	}
	if file.Groups[i].Enabled == enabled {
		return file.Groups[i].Clone(), nil
	}
	file.Groups[i].Enabled = enabled
	file.Groups[i].UpdatedAt = s.now().UTC()
	if err := s.saveLocked(file); err != nil {
		return Group{}, err
	}
	return file.Groups[i].Clone(), nil
}

func indexOf(groups []Group, id string) int {
	for i, g := range groups {
		if g.ID == id {
			return i
		}
	}
	return -1
}

func (s *Store) uniqueIDLocked(file storeFile) (string, error) {
	for attempt := 0; attempt < 16; attempt++ {
		id, err := s.newID()
		if err != nil {
			return "", fmt.Errorf("subscription: generate group id: %w", err)
		}
		if err := ValidateID(id); err != nil {
			return "", err
		}
		if indexOf(file.Groups, id) < 0 {
			return id, nil
		}
	}
	return "", errors.New("subscription: could not generate a unique group id")
}

func generateID() (string, error) {
	var buf [9]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return "", err
	}
	return "sub-" + hex.EncodeToString(buf[:]), nil
}

// loadLocked reads and validates the file. A missing file is an empty
// store; anything else wrong (bad JSON, unknown fields/version, invalid or
// duplicate groups) is an error and the file is left untouched.
func (s *Store) loadLocked() (storeFile, error) {
	data, err := os.ReadFile(s.path)
	if errors.Is(err, fs.ErrNotExist) {
		return storeFile{Version: storeVersion, Groups: []Group{}}, nil
	}
	if err != nil {
		return storeFile{}, fmt.Errorf("subscription: read store: %w", err)
	}
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	var file storeFile
	if err := dec.Decode(&file); err != nil {
		return storeFile{}, fmt.Errorf("subscription: parse store %s: %w", s.path, err)
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return storeFile{}, fmt.Errorf("subscription: parse store %s: trailing data after JSON document", s.path)
	}
	if file.Version != storeVersion {
		return storeFile{}, fmt.Errorf("subscription: store %s has version %d, this build understands %d", s.path, file.Version, storeVersion)
	}
	if file.Groups == nil {
		file.Groups = []Group{}
	}
	seen := map[string]bool{}
	for i, g := range file.Groups {
		normalized, err := g.Normalize()
		if err != nil {
			return storeFile{}, fmt.Errorf("subscription: store %s groups[%d]: %w", s.path, i, err)
		}
		if normalized.ID == "" {
			return storeFile{}, fmt.Errorf("subscription: store %s groups[%d] has no id", s.path, i)
		}
		if seen[normalized.ID] {
			return storeFile{}, fmt.Errorf("subscription: store %s has duplicate group id %q", s.path, normalized.ID)
		}
		seen[normalized.ID] = true
		normalized.CreatedAt = g.CreatedAt
		normalized.UpdatedAt = g.UpdatedAt
		file.Groups[i] = normalized
	}
	return file, nil
}

func (s *Store) saveLocked(file storeFile) error {
	if file.Groups == nil {
		file.Groups = []Group{}
	}
	data, err := json.MarshalIndent(file, "", "  ")
	if err != nil {
		return fmt.Errorf("subscription: encode store: %w", err)
	}
	data = append(data, '\n')
	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("subscription: create store directory: %w", err)
	}
	tmp, err := os.CreateTemp(dir, ".subscriptions-*.tmp")
	if err != nil {
		return fmt.Errorf("subscription: create temp store file: %w", err)
	}
	tmpName := tmp.Name()
	defer os.Remove(tmpName) // no-op once renamed
	if err := tmp.Chmod(0o600); err != nil {
		tmp.Close()
		return fmt.Errorf("subscription: chmod temp store file: %w", err)
	}
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return fmt.Errorf("subscription: write store: %w", err)
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return fmt.Errorf("subscription: sync store: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("subscription: close store: %w", err)
	}
	if err := os.Rename(tmpName, s.path); err != nil {
		return fmt.Errorf("subscription: replace store file: %w", err)
	}
	if d, err := os.Open(dir); err == nil {
		_ = d.Sync()
		_ = d.Close()
	}
	return nil
}
