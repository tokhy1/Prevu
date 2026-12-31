package documents

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestDefaultStatePathUsesUserConfigFolder(t *testing.T) {
	path, err := DefaultStatePath()
	if err != nil {
		t.Fatalf("DefaultStatePath: %v", err)
	}
	if filepath.Base(path) != "documents.json" {
		t.Fatalf("state file = %q, want documents.json", path)
	}
	if got := filepath.Base(filepath.Dir(path)); got != "Prevu" {
		t.Fatalf("state folder = %q, want Prevu", got)
	}
}

func TestStoreSaveAndLoadRoundTrip(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "Prevu", "documents.json")
	store := newStateStore(path)

	opened := time.Date(2027, 1, 2, 3, 4, 5, 0, time.UTC)
	want := persistedState{
		Version:        stateVersion,
		AllowedFolders: []string{filepath.Join(dir, "docs"), filepath.Join(dir, "مرحبا")},
		RecentFiles: []recentFile{
			{Path: filepath.Join(dir, "docs", "a.md"), OpenedAt: opened},
			{Path: filepath.Join(dir, "docs", "ب.md"), OpenedAt: opened.Add(-time.Hour)},
		},
	}
	if err := store.Save(want); err != nil {
		t.Fatalf("Save: %v", err)
	}

	got := store.Load()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("Load = %+v, want %+v", got, want)
	}

	// Saving must be atomic: no temporary files are left next to the state.
	entries, err := os.ReadDir(filepath.Dir(path))
	if err != nil {
		t.Fatalf("ReadDir: %v", err)
	}
	if len(entries) != 1 || entries[0].Name() != "documents.json" {
		t.Fatalf("state directory contains %v, want only documents.json", entries)
	}

	if runtime.GOOS != "windows" {
		info, err := os.Stat(path)
		if err != nil {
			t.Fatalf("Stat: %v", err)
		}
		if perm := info.Mode().Perm(); perm != 0o600 {
			t.Fatalf("state file permissions = %o, want 600", perm)
		}
	}
}

func TestStoreSaveReplacesExistingState(t *testing.T) {
	path := filepath.Join(t.TempDir(), "documents.json")
	store := newStateStore(path)

	first := persistedState{AllowedFolders: []string{"/one"}}
	if err := store.Save(first); err != nil {
		t.Fatalf("first Save: %v", err)
	}
	second := persistedState{AllowedFolders: []string{"/two"}}
	if err := store.Save(second); err != nil {
		t.Fatalf("second Save: %v", err)
	}

	got := store.Load()
	if !reflect.DeepEqual(got.AllowedFolders, second.AllowedFolders) {
		t.Fatalf("AllowedFolders = %v, want %v", got.AllowedFolders, second.AllowedFolders)
	}
}

func TestStoreLoadToleratesMissingOrCorruptState(t *testing.T) {
	dir := t.TempDir()

	missing := newStateStore(filepath.Join(dir, "missing.json")).Load()
	if missing.AllowedFolders == nil || len(missing.AllowedFolders) != 0 {
		t.Fatalf("missing AllowedFolders = %#v, want empty non-nil slice", missing.AllowedFolders)
	}
	if missing.RecentFiles == nil || len(missing.RecentFiles) != 0 {
		t.Fatalf("missing RecentFiles = %#v, want empty non-nil slice", missing.RecentFiles)
	}

	corruptPath := filepath.Join(dir, "corrupt.json")
	if err := os.WriteFile(corruptPath, []byte("{not json"), 0o600); err != nil {
		t.Fatalf("write corrupt state: %v", err)
	}
	corrupt := newStateStore(corruptPath).Load()
	if len(corrupt.AllowedFolders) != 0 || len(corrupt.RecentFiles) != 0 {
		t.Fatalf("corrupt Load = %+v, want empty state", corrupt)
	}

	nullsPath := filepath.Join(dir, "nulls.json")
	if err := os.WriteFile(nullsPath, []byte(`{"version":1,"allowedFolders":null,"recentFiles":null}`), 0o600); err != nil {
		t.Fatalf("write null state: %v", err)
	}
	nulls := newStateStore(nullsPath).Load()
	if nulls.AllowedFolders == nil || nulls.RecentFiles == nil {
		t.Fatalf("null Load = %#v, want empty non-nil slices", nulls)
	}
}

func TestStoreEmptyPathIsInMemory(t *testing.T) {
	store := newStateStore("")
	if err := store.Save(persistedState{AllowedFolders: []string{"/x"}}); err != nil {
		t.Fatalf("Save with empty path: %v", err)
	}
	if got := store.Load(); len(got.AllowedFolders) != 0 {
		t.Fatalf("Load with empty path = %+v, want empty state", got)
	}
}

func TestStoreWritesReadableJSON(t *testing.T) {
	path := filepath.Join(t.TempDir(), "Prevu", "documents.json")
	store := newStateStore(path)
	if err := store.Save(persistedState{
		AllowedFolders: []string{"/docs"},
		RecentFiles:    []recentFile{{Path: "/docs/a.md"}},
	}); err != nil {
		t.Fatalf("Save: %v", err)
	}

	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("ReadFile: %v", err)
	}
	var raw map[string]any
	if err := json.Unmarshal(data, &raw); err != nil {
		t.Fatalf("state is not valid JSON: %v", err)
	}
	if raw["version"] != float64(stateVersion) {
		t.Fatalf("version = %v, want %d", raw["version"], stateVersion)
	}
	if !strings.HasSuffix(string(data), "\n") {
		t.Fatal("state file should end with a newline")
	}
}
