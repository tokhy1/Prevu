package documents

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

const (
	stateVersion = 1
	maxRecent    = 10
)

type recentFile struct {
	Path     string    `json:"path"`
	OpenedAt time.Time `json:"openedAt"`
}

type persistedState struct {
	Version        int          `json:"version"`
	AllowedFolders []string     `json:"allowedFolders"`
	RecentFiles    []recentFile `json:"recentFiles"`
}

// DefaultStatePath returns the path of Prevu's small state file in the user's
// config folder. It holds allowed folders and recent files, never documents.
func DefaultStatePath() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("resolve user config directory: %w", err)
	}
	return filepath.Join(dir, "Prevu", "documents.json"), nil
}

// stateStore reads and writes the state file. A missing or broken file is
// treated as an empty state; it must never stop the app from opening.
type stateStore struct {
	mu   sync.Mutex
	path string
}

func newStateStore(path string) *stateStore {
	return &stateStore{path: path}
}

func (s *stateStore) Load() persistedState {
	empty := persistedState{
		Version:        stateVersion,
		AllowedFolders: []string{},
		RecentFiles:    []recentFile{},
	}
	if s.path == "" {
		return empty
	}
	data, err := os.ReadFile(s.path)
	if err != nil {
		return empty
	}
	var state persistedState
	if err := json.Unmarshal(data, &state); err != nil {
		return empty
	}
	if state.AllowedFolders == nil {
		state.AllowedFolders = []string{}
	}
	if state.RecentFiles == nil {
		state.RecentFiles = []recentFile{}
	}
	return state
}

func (s *stateStore) Save(state persistedState) error {
	if s.path == "" {
		return nil
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	state.Version = stateVersion
	data, err := json.MarshalIndent(state, "", "  ")
	if err != nil {
		return fmt.Errorf("encode documents state: %w", err)
	}
	data = append(data, '\n')

	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("create documents state directory: %w", err)
	}

	tmp, err := os.CreateTemp(dir, "documents-*.tmp")
	if err != nil {
		return fmt.Errorf("create temporary documents state: %w", err)
	}
	tmpName := tmp.Name()
	cleanup := func() {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
	}
	if err := tmp.Chmod(0o600); err != nil {
		cleanup()
		return fmt.Errorf("set documents state permissions: %w", err)
	}
	if _, err := tmp.Write(data); err != nil {
		cleanup()
		return fmt.Errorf("write documents state: %w", err)
	}
	if err := tmp.Sync(); err != nil {
		cleanup()
		return fmt.Errorf("sync documents state: %w", err)
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpName)
		return fmt.Errorf("close documents state: %w", err)
	}
	if err := os.Rename(tmpName, s.path); err != nil {
		_ = os.Remove(tmpName)
		return fmt.Errorf("replace documents state: %w", err)
	}
	return nil
}
