package documents

import (
	"path/filepath"
	"sync"
	"time"

	"github.com/fsnotify/fsnotify"
)

const (
	// FileChangedEvent is the event name emitted when the watched document
	// changes or disappears on disk.
	FileChangedEvent = "file-changed"

	// WatchKindModified indicates the watched file was updated or recreated.
	WatchKindModified = "modified"

	// WatchKindRemoved indicates the watched file was deleted, moved, or is
	// no longer allowed.
	WatchKindRemoved = "removed"

	defaultWatchDebounce = 200 * time.Millisecond
)

// FileChanged is the payload of the "file-changed" event.
type FileChanged struct {
	Path string `json:"path"`
	Kind string `json:"kind"`
}

// AttachFileChangedEmitter registers a callback invoked when the watched
// document changes or disappears. It is a package function rather than a
// method on Service so Wails never binds it to the WebView.
func AttachFileChangedEmitter(s *Service, emit func(FileChanged)) {
	if s == nil {
		return
	}
	s.setEmitter(emit)
}

type documentWatcher struct {
	target   string
	dir      string
	fsWatch  *fsnotify.Watcher
	debounce time.Duration
	access   *Access
	emit     func(FileChanged)

	stopOnce sync.Once
	stopCh   chan struct{}
	doneCh   chan struct{}
}

func startDocumentWatcher(
	target string,
	debounce time.Duration,
	access *Access,
	emit func(FileChanged),
) (*documentWatcher, error) {
	if debounce <= 0 {
		debounce = defaultWatchDebounce
	}
	fsWatch, err := fsnotify.NewWatcher()
	if err != nil {
		return nil, wrapError(CodeIO, "Could not start the file watcher.", err)
	}

	dir := filepath.Dir(target)
	if err := fsWatch.Add(dir); err != nil {
		_ = fsWatch.Close()
		return nil, wrapError(CodeIO, "Could not watch the document folder.", err)
	}

	w := &documentWatcher{
		target:   target,
		dir:      dir,
		fsWatch:  fsWatch,
		debounce: debounce,
		access:   access,
		emit:     emit,
		stopCh:   make(chan struct{}),
		doneCh:   make(chan struct{}),
	}
	go w.loop()
	return w, nil
}

func (w *documentWatcher) Stop() {
	w.stopOnce.Do(func() {
		close(w.stopCh)
		_ = w.fsWatch.Close()
	})
	<-w.doneCh
}

func (w *documentWatcher) loop() {
	defer close(w.doneCh)

	var timer *time.Timer
	var timerCh <-chan time.Time
	lastKind := ""

	stopTimer := func() {
		if timer == nil {
			return
		}
		if !timer.Stop() {
			select {
			case <-timer.C:
			default:
			}
		}
		timerCh = nil
	}
	defer stopTimer()

	resetTimer := func() {
		if timer == nil {
			timer = time.NewTimer(w.debounce)
			timerCh = timer.C
			return
		}
		stopTimer()
		timer.Reset(w.debounce)
		timerCh = timer.C
	}

	for {
		select {
		case <-w.stopCh:
			return

		case event, ok := <-w.fsWatch.Events:
			if !ok {
				return
			}
			if !w.isRelevantEvent(event) {
				continue
			}
			resetTimer()

		case _, ok := <-w.fsWatch.Errors:
			if !ok {
				return
			}

		case <-timerCh:
			timerCh = nil
			kind := w.inspectTarget()
			if kind == "" {
				continue
			}
			if kind == WatchKindRemoved && lastKind == WatchKindRemoved {
				continue
			}
			lastKind = kind
			if w.emit != nil {
				w.emit(FileChanged{Path: w.target, Kind: kind})
			}
		}
	}
}

func (w *documentWatcher) isRelevantEvent(event fsnotify.Event) bool {
	if event.Op&(fsnotify.Write|fsnotify.Create|fsnotify.Remove|fsnotify.Rename) == 0 {
		return false
	}
	cleanName := filepath.Clean(event.Name)
	if samePath(cleanName, w.target) {
		return true
	}
	if samePath(cleanName, w.dir) && event.Op&(fsnotify.Remove|fsnotify.Rename) != 0 {
		return true
	}
	return false
}

func (w *documentWatcher) inspectTarget() string {
	if _, err := w.access.CheckFile(w.target); err != nil {
		code := CodeOf(err)
		if code == CodeNotFound || code == CodeDenied {
			return WatchKindRemoved
		}
		return ""
	}
	return WatchKindModified
}
