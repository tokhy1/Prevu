package documents

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
)

// Access holds the folders the user has granted access to. Every path that
// takes a path from the frontend must pass through it.
type Access struct {
	mu      sync.RWMutex
	folders map[string]struct{}
}

func newAccess(folders []string) *Access {
	a := &Access{folders: make(map[string]struct{}, len(folders))}
	for _, folder := range folders {
		a.folders[folder] = struct{}{}
	}
	return a
}

// AllowFolder adds an existing folder to the allow-list and returns its
// canonical path.
func (a *Access) AllowFolder(folder string) (string, error) {
	real, info, err := resolvePath(folder)
	if err != nil {
		return "", err
	}
	if !info.IsDir() {
		return "", newError(CodeDenied, "The selected path is not a folder.")
	}

	a.mu.Lock()
	defer a.mu.Unlock()
	for existing := range a.folders {
		if samePath(existing, real) {
			return existing, nil
		}
	}
	a.folders[real] = struct{}{}
	return real, nil
}

// Folders returns a copy of the allowed folder list.
func (a *Access) Folders() []string {
	a.mu.RLock()
	defer a.mu.RUnlock()

	folders := make([]string, 0, len(a.folders))
	for folder := range a.folders {
		folders = append(folders, folder)
	}
	return folders
}

// Allows reports whether the canonical path real is inside an allowed folder.
func (a *Access) Allows(real string) bool {
	a.mu.RLock()
	defer a.mu.RUnlock()

	for folder := range a.folders {
		if isWithin(folder, real) {
			return true
		}
	}
	return false
}

// CheckFile resolves path, verifies it is inside an allowed folder and that it
// is a regular file, and returns its canonical path.
func (a *Access) CheckFile(path string) (string, error) {
	real, info, err := resolvePath(path)
	if err != nil {
		return "", err
	}
	if !a.Allows(real) {
		return "", newError(CodeDenied, "Prevu is not allowed to read this location.")
	}
	if !info.Mode().IsRegular() {
		return "", newError(CodeDenied, "Only regular files can be opened.")
	}
	return real, nil
}

// CheckDir resolves path, verifies it is inside an allowed folder and that it
// is a folder, and returns its canonical path.
func (a *Access) CheckDir(path string) (string, error) {
	real, info, err := resolvePath(path)
	if err != nil {
		return "", err
	}
	if !a.Allows(real) {
		return "", newError(CodeDenied, "Prevu is not allowed to read this location.")
	}
	if !info.IsDir() {
		return "", newError(CodeNotFound, "The folder does not exist.")
	}
	return real, nil
}

// resolvePath makes path absolute and resolves all symlinks. It is the only
// place paths are canonicalized, so access checks always compare real paths.
func resolvePath(path string) (string, fs.FileInfo, error) {
	if strings.TrimSpace(path) == "" {
		return "", nil, newError(CodeNotFound, "Path is empty.")
	}
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", nil, wrapError(CodeIO, "Could not resolve the path.", err)
	}
	real, err := filepath.EvalSymlinks(abs)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return "", nil, wrapError(CodeNotFound, "The file or folder does not exist.", err)
		}
		return "", nil, wrapError(CodeIO, "Could not resolve the path.", err)
	}
	real = filepath.Clean(real)

	info, err := os.Stat(real)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return "", nil, wrapError(CodeNotFound, "The file or folder does not exist.", err)
		}
		return "", nil, wrapError(CodeIO, "Could not inspect the path.", err)
	}
	return real, info, nil
}

// isWithin reports whether target is root or inside it. filepath.Rel handles
// volume names and separators, so sibling prefixes like /root2 do not match.
func isWithin(root, target string) bool {
	rel, err := filepath.Rel(root, target)
	if err != nil {
		return false
	}
	if rel == "." {
		return true
	}
	if rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return false
	}
	return !filepath.IsAbs(rel)
}

func samePath(a, b string) bool {
	cleanA := filepath.Clean(a)
	cleanB := filepath.Clean(b)
	if runtime.GOOS == "windows" {
		return strings.EqualFold(cleanA, cleanB)
	}
	return cleanA == cleanB
}

func isMarkdown(path string) bool {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".md", ".markdown":
		return true
	default:
		return false
	}
}
