package documents

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// MaxFileSize is the largest document Prevu will load into the viewer.
const MaxFileSize int64 = 5 << 20

// Picker shows the native file and folder dialogs. main.go provides the Wails
// implementation; tests provide a stub.
type Picker interface {
	PickFile() (string, error)
	PickFolder() (string, error)
}

// Document is a Markdown file loaded for preview.
type Document struct {
	Path       string    `json:"path"`
	Name       string    `json:"name"`
	Folder     string    `json:"folder"`
	FolderName string    `json:"folderName"`
	Content    string    `json:"content"`
	Modified   time.Time `json:"modified"`
	Size       int64     `json:"size"`
}

// Entry is one item in a folder listing.
type Entry struct {
	Name  string `json:"name"`
	Path  string `json:"path"`
	IsDir bool   `json:"isDir"`
}

// Recent is a recently opened file.
type Recent struct {
	Path   string `json:"path"`
	Name   string `json:"name"`
	Folder string `json:"folder"`
}

// FileOpened is the payload of the "file-opened" event emitted when a file is
// dropped on the window. Exactly one of Path or Error is set.
type FileOpened struct {
	Path  string     `json:"path,omitempty"`
	Error *ErrorInfo `json:"error,omitempty"`
}

// Service is the document API exposed to the frontend. Only its seven exported
// methods are bound by Wails (`ServiceShutdown` is an internal Wails lifecycle
// hook). Drop handling lives in AcceptDrop and event wiring in
// AttachFileChangedEmitter so the WebView can never allow a path by itself.
type Service struct {
	picker        Picker
	access        *Access
	store         *stateStore
	mu            sync.Mutex
	recents       []recentFile
	watchMu       sync.Mutex
	watcher       *documentWatcher
	watchDebounce time.Duration
	emit          func(FileChanged)
}

// NewService loads the persisted allow-list and recent files. statePath may be
// empty for tests that do not want persistence.
func NewService(picker Picker, statePath string) *Service {
	store := newStateStore(statePath)
	state := store.Load()

	access := newAccess(nil)
	for _, folder := range state.AllowedFolders {
		if _, _, err := resolvePath(folder); err == nil {
			_, _ = access.AllowFolder(folder)
		}
	}

	return &Service{
		picker:        picker,
		access:        access,
		store:         store,
		recents:       normaliseRecents(state.RecentFiles),
		watchDebounce: defaultWatchDebounce,
	}
}

// PickFile shows a native dialog for one Markdown file, allows its folder and
// returns its canonical path. It returns an empty string when cancelled.
func (s *Service) PickFile() (string, error) {
	if s.picker == nil {
		return "", newError(CodeIO, "File dialogs are not available.")
	}
	selected, err := s.picker.PickFile()
	if err != nil {
		return "", wrapError(CodeIO, "Could not open the file dialog.", err)
	}
	if selected == "" {
		return "", nil
	}

	real, info, err := resolvePath(selected)
	if err != nil {
		return "", err
	}
	if !info.Mode().IsRegular() || !isMarkdown(real) {
		return "", newError(CodeDenied, "Only Markdown files (.md, .markdown) can be opened.")
	}
	if err := s.allowFolder(filepath.Dir(real)); err != nil {
		return "", err
	}
	return real, nil
}

// PickFolder shows a native folder dialog, allows that folder and returns its
// canonical path. It returns an empty string when cancelled.
func (s *Service) PickFolder() (string, error) {
	if s.picker == nil {
		return "", newError(CodeIO, "File dialogs are not available.")
	}
	selected, err := s.picker.PickFolder()
	if err != nil {
		return "", wrapError(CodeIO, "Could not open the folder dialog.", err)
	}
	if selected == "" {
		return "", nil
	}

	real, info, err := resolvePath(selected)
	if err != nil {
		return "", err
	}
	if !info.IsDir() {
		return "", newError(CodeDenied, "The selected path is not a folder.")
	}
	if err := s.allowFolder(real); err != nil {
		return "", err
	}
	return real, nil
}

// ReadDocument reads a Markdown file inside an allowed folder as UTF-8 and
// records it in the recent files list.
func (s *Service) ReadDocument(path string) (Document, error) {
	var zero Document

	real, err := s.access.CheckFile(path)
	if err != nil {
		return zero, err
	}
	if !isMarkdown(real) {
		return zero, newError(CodeDenied, "Only Markdown files (.md, .markdown) can be opened.")
	}

	info, err := os.Stat(real)
	if err != nil {
		return zero, inspectError(err)
	}
	if info.Size() > MaxFileSize {
		return zero, tooLargeError()
	}

	file, err := os.Open(real)
	if err != nil {
		return zero, readError(err)
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, MaxFileSize+1))
	if err != nil {
		return zero, readError(err)
	}
	if int64(len(data)) > MaxFileSize {
		return zero, tooLargeError()
	}
	data = bytes.TrimPrefix(data, []byte{0xEF, 0xBB, 0xBF})
	if !utf8.Valid(data) {
		return zero, newError(CodeNotUTF8, "This file is not valid UTF-8 text.")
	}

	folder := filepath.Dir(real)
	doc := Document{
		Path:       real,
		Name:       filepath.Base(real),
		Folder:     folder,
		FolderName: displayName(folder),
		Content:    string(data),
		Modified:   info.ModTime().UTC(),
		Size:       int64(len(data)),
	}
	s.recordRecent(real)
	return doc, nil
}

// ListDir returns one level of a folder inside the allowed folders: folders
// and Markdown files only, folders first. Hidden entries are skipped.
func (s *Service) ListDir(path string) ([]Entry, error) {
	real, err := s.access.CheckDir(path)
	if err != nil {
		return nil, err
	}

	items, err := os.ReadDir(real)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil, wrapError(CodeNotFound, "The folder does not exist.", err)
		}
		if errors.Is(err, fs.ErrPermission) {
			return nil, wrapError(CodeDenied, "Prevu is not allowed to read this folder.", err)
		}
		return nil, wrapError(CodeIO, "Could not read the folder.", err)
	}

	entries := make([]Entry, 0, len(items))
	for _, item := range items {
		name := item.Name()
		if strings.HasPrefix(name, ".") {
			continue
		}

		child := filepath.Join(real, name)
		isDir := item.IsDir()
		if item.Type()&os.ModeSymlink != 0 {
			// Only show a symlink when its target stays inside an allowed folder.
			target, info, err := resolvePath(child)
			if err != nil || !s.access.Allows(target) {
				continue
			}
			child = target
			isDir = info.IsDir()
			if !isDir && !info.Mode().IsRegular() {
				continue
			}
		} else if !isDir && !item.Type().IsRegular() {
			continue
		}
		if !isDir && !isMarkdown(child) {
			continue
		}

		entries = append(entries, Entry{Name: name, Path: child, IsDir: isDir})
	}

	sort.SliceStable(entries, func(i, j int) bool {
		if entries[i].IsDir != entries[j].IsDir {
			return entries[i].IsDir
		}
		lowerI := strings.ToLower(entries[i].Name)
		lowerJ := strings.ToLower(entries[j].Name)
		if lowerI != lowerJ {
			return lowerI < lowerJ
		}
		return entries[i].Name < entries[j].Name
	})
	return entries, nil
}

// RecentFiles returns the recent files that still exist and are still allowed,
// most recent first. Entries that disappeared are pruned from the state file.
func (s *Service) RecentFiles() []Recent {
	s.mu.Lock()
	defer s.mu.Unlock()

	kept := make([]recentFile, 0, len(s.recents))
	result := make([]Recent, 0, len(s.recents))
	changed := false
	for _, item := range s.recents {
		if !isMarkdown(item.Path) {
			changed = true
			continue
		}
		real, info, err := resolvePath(item.Path)
		if err != nil || !s.access.Allows(real) || !info.Mode().IsRegular() {
			changed = true
			continue
		}
		if real != item.Path {
			changed = true
		}
		kept = append(kept, recentFile{Path: real, OpenedAt: item.OpenedAt})
		result = append(result, Recent{
			Path:   real,
			Name:   filepath.Base(real),
			Folder: filepath.Dir(real),
		})
		if len(kept) == maxRecent {
			changed = true
			break
		}
	}

	if changed {
		s.recents = kept
		s.persistLocked()
	}
	return result
}

// Watch starts watching the parent folder of path for modifications or removal.
// Only one document is watched at a time; calling Watch replaces any previous
// watcher.
func (s *Service) Watch(path string) error {
	real, err := s.access.CheckFile(path)
	if err != nil {
		return err
	}
	if !isMarkdown(real) {
		return newError(CodeDenied, "Only Markdown files (.md, .markdown) can be opened.")
	}

	s.watchMu.Lock()
	old := s.watcher
	s.watcher = nil
	emit := s.emit
	debounce := s.watchDebounce
	s.watchMu.Unlock()

	if old != nil {
		old.Stop()
	}

	next, err := startDocumentWatcher(real, debounce, s.access, emit)
	if err != nil {
		return err
	}

	s.watchMu.Lock()
	prev := s.watcher
	s.watcher = next
	s.watchMu.Unlock()
	if prev != nil {
		prev.Stop()
	}
	return nil
}

// Unwatch stops watching the current document, if any.
func (s *Service) Unwatch() {
	s.watchMu.Lock()
	old := s.watcher
	s.watcher = nil
	s.watchMu.Unlock()

	if old != nil {
		old.Stop()
	}
}

// ServiceShutdown implements application.ServiceShutdown so Wails stops any
// active file watcher goroutine and timer when the application exits.
func (s *Service) ServiceShutdown() error {
	s.Unwatch()
	return nil
}

func (s *Service) setEmitter(emit func(FileChanged)) {
	s.watchMu.Lock()
	s.emit = emit
	s.watchMu.Unlock()
}

func (s *Service) allowFolder(folder string) error {
	if _, err := s.access.AllowFolder(folder); err != nil {
		return err
	}
	s.mu.Lock()
	s.persistLocked()
	s.mu.Unlock()
	return nil
}

func (s *Service) recordRecent(real string) {
	s.mu.Lock()
	defer s.mu.Unlock()

	next := make([]recentFile, 0, len(s.recents)+1)
	next = append(next, recentFile{Path: real, OpenedAt: time.Now().UTC()})
	for _, item := range s.recents {
		if samePath(item.Path, real) {
			continue
		}
		next = append(next, item)
	}
	if len(next) > maxRecent {
		next = next[:maxRecent]
	}
	s.recents = next
	s.persistLocked()
}

// persistLocked saves the allow-list and recents. A failed save must never
// stop the user from reading a document, so it is only logged. The caller
// holds s.mu.
func (s *Service) persistLocked() {
	folders := s.access.Folders()
	sort.Strings(folders)
	err := s.store.Save(persistedState{
		Version:        stateVersion,
		AllowedFolders: folders,
		RecentFiles:    s.recents,
	})
	if err != nil {
		log.Printf("documents: save state: %v", err)
	}
}

func normaliseRecents(files []recentFile) []recentFile {
	result := make([]recentFile, 0, maxRecent)
	for _, item := range files {
		if item.Path == "" {
			continue
		}
		duplicate := false
		for _, kept := range result {
			if samePath(kept.Path, item.Path) {
				duplicate = true
				break
			}
		}
		if duplicate {
			continue
		}
		result = append(result, item)
		if len(result) == maxRecent {
			break
		}
	}
	return result
}

func tooLargeError() *Error {
	return newError(CodeTooLarge, fmt.Sprintf("This file is larger than %d MB.", MaxFileSize>>20))
}

func inspectError(err error) *Error {
	if errors.Is(err, fs.ErrNotExist) {
		return wrapError(CodeNotFound, "The file does not exist.", err)
	}
	return wrapError(CodeIO, "Could not inspect the file.", err)
}

func readError(err error) *Error {
	if errors.Is(err, fs.ErrNotExist) {
		return wrapError(CodeNotFound, "The file does not exist.", err)
	}
	if errors.Is(err, fs.ErrPermission) {
		return wrapError(CodeDenied, "Prevu is not allowed to read this file.", err)
	}
	return wrapError(CodeIO, "Could not read the file.", err)
}

func displayName(folder string) string {
	name := filepath.Base(folder)
	if name == "." || name == "" || name == string(filepath.Separator) {
		return folder
	}
	return name
}
