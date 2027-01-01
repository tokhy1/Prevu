package documents

import (
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

func newWatchedService(t *testing.T, allowedDir string) (*Service, <-chan FileChanged) {
	t.Helper()
	events := make(chan FileChanged, 16)
	service := NewService(&stubPicker{folder: allowedDir}, "")
	service.watchDebounce = 60 * time.Millisecond
	AttachFileChangedEmitter(service, func(changed FileChanged) {
		events <- changed
	})
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	t.Cleanup(func() {
		_ = service.ServiceShutdown()
	})
	return service, events
}

func waitEvent(t *testing.T, ch <-chan FileChanged, wantPath, wantKind string) FileChanged {
	t.Helper()
	deadline := time.After(3 * time.Second)
	for {
		select {
		case got := <-ch:
			if samePath(got.Path, wantPath) && got.Kind == wantKind {
				return got
			}
		case <-deadline:
			t.Fatalf("timed out waiting for event (%s, %s)", wantKind, wantPath)
			return FileChanged{}
		}
	}
}

func expectNoEvent(t *testing.T, ch <-chan FileChanged, duration time.Duration) {
	t.Helper()
	select {
	case got := <-ch:
		t.Fatalf("unexpected file-changed event: %+v", got)
	case <-time.After(duration):
	}
}

func TestWatchEnforcesAccessCheckAndMarkdownOnly(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	outside := mkdir(t, filepath.Join(root, "outside"))
	outsideDoc := writeText(t, filepath.Join(outside, "secret.md"), "# Secret")
	txtFile := writeText(t, filepath.Join(allowed, "notes.txt"), "plain")

	service, _ := newWatchedService(t, allowed)

	wantCode(t, service.Watch(outsideDoc), CodeDenied)
	wantCode(t, service.Watch(filepath.Join(allowed, "..", "outside", "secret.md")), CodeDenied)
	wantCode(t, service.Watch(txtFile), CodeDenied)
	wantCode(t, service.Watch(filepath.Join(allowed, "missing.md")), CodeNotFound)
}

func TestWatchDetectsInPlaceWriteAndIgnoresSiblingFiles(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	target := writeText(t, filepath.Join(allowed, "note.md"), "# First")
	sibling := writeText(t, filepath.Join(allowed, "other.md"), "# Other")

	service, events := newWatchedService(t, allowed)
	if err := service.Watch(target); err != nil {
		t.Fatalf("Watch: %v", err)
	}

	// Modifying an unrelated sibling file in the same folder must not emit.
	writeText(t, sibling, "# Other updated")
	expectNoEvent(t, events, 200*time.Millisecond)

	// Multiple rapid writes coalesce into a single debounced modified event.
	writeText(t, target, "# Second")
	writeText(t, target, "# Third")
	waitEvent(t, events, canonical(t, target), WatchKindModified)
	expectNoEvent(t, events, 180*time.Millisecond)
}

func TestWatchDetectsReplaceStyleAtomicSave(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	target := writeText(t, filepath.Join(allowed, "note.md"), "# Original")

	service, events := newWatchedService(t, allowed)
	if err := service.Watch(target); err != nil {
		t.Fatalf("Watch: %v", err)
	}

	// Simulate an editor atomic save: write temp file, remove/backup old, rename temp.
	tmp := writeText(t, filepath.Join(allowed, ".note.md.tmp"), "# Replaced")
	if runtime.GOOS == "windows" {
		if err := os.Remove(target); err != nil {
			t.Fatalf("remove target before replace: %v", err)
		}
	}
	if err := os.Rename(tmp, target); err != nil {
		t.Fatalf("rename temp to target: %v", err)
	}

	waitEvent(t, events, canonical(t, target), WatchKindModified)
	expectNoEvent(t, events, 180*time.Millisecond)

	doc, err := service.ReadDocument(target)
	if err != nil {
		t.Fatalf("ReadDocument after replace: %v", err)
	}
	if doc.Content != "# Replaced" {
		t.Fatalf("Content = %q, want # Replaced", doc.Content)
	}
}

func TestWatchDetectsDeleteRenameAndRecreation(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	target := writeText(t, filepath.Join(allowed, "note.md"), "# Hello")
	wantTarget := canonical(t, target)

	service, events := newWatchedService(t, allowed)
	if err := service.Watch(target); err != nil {
		t.Fatalf("Watch: %v", err)
	}

	// Renaming the watched file away reports "removed".
	moved := filepath.Join(allowed, "moved.md")
	if err := os.Rename(target, moved); err != nil {
		t.Fatalf("Rename: %v", err)
	}
	waitEvent(t, events, wantTarget, WatchKindRemoved)

	// Recreating the file at the original path emits "modified".
	writeText(t, target, "# Recreated")
	waitEvent(t, events, wantTarget, WatchKindModified)

	// Deleting the file reports "removed".
	if err := os.Remove(target); err != nil {
		t.Fatalf("Remove: %v", err)
	}
	waitEvent(t, events, wantTarget, WatchKindRemoved)
}

func TestWatchSwitchesFilesAndUnwatchStopsEvents(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	first := writeText(t, filepath.Join(allowed, "first.md"), "# First")
	second := writeText(t, filepath.Join(allowed, "second.md"), "# Second")

	service, events := newWatchedService(t, allowed)
	if err := service.Watch(first); err != nil {
		t.Fatalf("Watch(first): %v", err)
	}

	// Switching watch replaces the previous watcher.
	if err := service.Watch(second); err != nil {
		t.Fatalf("Watch(second): %v", err)
	}
	writeText(t, first, "# First changed")
	expectNoEvent(t, events, 200*time.Millisecond)

	writeText(t, second, "# Second changed")
	waitEvent(t, events, canonical(t, second), WatchKindModified)

	service.Unwatch()
	writeText(t, second, "# Second after unwatch")
	expectNoEvent(t, events, 200*time.Millisecond)
}
