package documents

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func mkdir(t *testing.T, path string) string {
	t.Helper()
	if err := os.MkdirAll(path, 0o755); err != nil {
		t.Fatalf("mkdir %s: %v", path, err)
	}
	return path
}

func writeFile(t *testing.T, path string, data []byte) string {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatalf("mkdir for %s: %v", path, err)
	}
	if err := os.WriteFile(path, data, 0o644); err != nil {
		t.Fatalf("write %s: %v", path, err)
	}
	return path
}

func writeText(t *testing.T, path, content string) string {
	t.Helper()
	return writeFile(t, path, []byte(content))
}

func canonical(t *testing.T, path string) string {
	t.Helper()
	abs, err := filepath.Abs(path)
	if err != nil {
		t.Fatalf("abs %s: %v", path, err)
	}
	real, err := filepath.EvalSymlinks(abs)
	if err != nil {
		t.Fatalf("eval symlinks %s: %v", path, err)
	}
	return filepath.Clean(real)
}

func wantCode(t *testing.T, err error, want Code) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected error with code %s, got nil", want)
	}
	if got := CodeOf(err); got != want {
		t.Fatalf("error code = %s, want %s (error: %v)", got, want, err)
	}
}

func TestAccessAllowsOnlyInsideAllowedFolders(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	sibling := mkdir(t, filepath.Join(root, "docs2"))
	sub := mkdir(t, filepath.Join(allowed, "sub"))

	doc := writeText(t, filepath.Join(allowed, "a.md"), "# A")
	subDoc := writeText(t, filepath.Join(sub, "b.md"), "# B")
	siblingDoc := writeText(t, filepath.Join(sibling, "secret.md"), "# Secret")
	outsideDoc := writeText(t, filepath.Join(root, "top.md"), "# Top")

	access := newAccess(nil)
	got, err := access.AllowFolder(allowed)
	if err != nil {
		t.Fatalf("AllowFolder: %v", err)
	}
	if got != canonical(t, allowed) {
		t.Fatalf("AllowFolder returned %q, want %q", got, canonical(t, allowed))
	}

	if _, err := access.CheckFile(doc); err != nil {
		t.Fatalf("CheckFile inside root: %v", err)
	}
	if _, err := access.CheckFile(subDoc); err != nil {
		t.Fatalf("CheckFile in subfolder: %v", err)
	}
	if _, err := access.CheckFile(filepath.Join(allowed, "..", "top.md")); err == nil {
		t.Fatal("traversal out of the allowed folder was accepted")
	} else {
		wantCode(t, err, CodeDenied)
	}
	for _, blocked := range []string{siblingDoc, outsideDoc} {
		_, err := access.CheckFile(blocked)
		wantCode(t, err, CodeDenied)
	}
	if _, err := access.CheckDir(sub); err != nil {
		t.Fatalf("CheckDir inside root: %v", err)
	}
	_, err = access.CheckDir(sibling)
	wantCode(t, err, CodeDenied)

	_, err = access.CheckFile(allowed)
	wantCode(t, err, CodeDenied)

	_, err = access.CheckDir(doc)
	wantCode(t, err, CodeNotFound)

	_, err = access.CheckFile(filepath.Join(allowed, "missing.md"))
	wantCode(t, err, CodeNotFound)

	_, err = access.CheckFile("")
	wantCode(t, err, CodeNotFound)

	_, err = access.CheckFile(filepath.Join(root, "missing.md"))
	wantCode(t, err, CodeNotFound)
}

func TestAccessAllowsPathsWithDotSegmentsInsideRoot(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	mkdir(t, filepath.Join(allowed, "sub"))
	doc := writeText(t, filepath.Join(allowed, "sub", "a.md"), "# A")

	access := newAccess(nil)
	if _, err := access.AllowFolder(allowed); err != nil {
		t.Fatalf("AllowFolder: %v", err)
	}

	inside := filepath.Join(allowed, "sub", "..", "sub", ".", "a.md")
	got, err := access.CheckFile(inside)
	if err != nil {
		t.Fatalf("CheckFile with dot segments: %v", err)
	}
	if got != canonical(t, doc) {
		t.Fatalf("CheckFile returned %q, want %q", got, canonical(t, doc))
	}
}

func TestAccessRejectsSymlinkEscapes(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	outside := mkdir(t, filepath.Join(root, "outside"))
	outsideDoc := writeText(t, filepath.Join(outside, "secret.md"), "# Secret")

	linkFile := filepath.Join(allowed, "link.md")
	if err := os.Symlink(outsideDoc, linkFile); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}
	linkDir := filepath.Join(allowed, "linkdir")
	if err := os.Symlink(outside, linkDir); err != nil {
		t.Skipf("symlink to directory is not available: %v", err)
	}
	insideTarget := writeText(t, filepath.Join(allowed, "inside.md"), "# Inside")
	linkInside := filepath.Join(allowed, "alias.md")
	if err := os.Symlink(insideTarget, linkInside); err != nil {
		t.Skipf("symlink inside folder is not available: %v", err)
	}

	access := newAccess(nil)
	if _, err := access.AllowFolder(allowed); err != nil {
		t.Fatalf("AllowFolder: %v", err)
	}

	_, err := access.CheckFile(linkFile)
	wantCode(t, err, CodeDenied)
	_, err = access.CheckDir(linkDir)
	wantCode(t, err, CodeDenied)

	if _, err := access.CheckFile(linkInside); err != nil {
		t.Fatalf("symlink staying inside the allowed folder was rejected: %v", err)
	}
}

func TestAccessCanonicalisesAllowedFolder(t *testing.T) {
	root := t.TempDir()
	real := mkdir(t, filepath.Join(root, "real"))
	doc := writeText(t, filepath.Join(real, "a.md"), "# A")
	link := filepath.Join(root, "link")
	if err := os.Symlink(real, link); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}

	access := newAccess(nil)
	first, err := access.AllowFolder(link)
	if err != nil {
		t.Fatalf("AllowFolder(link): %v", err)
	}
	if first != canonical(t, real) {
		t.Fatalf("AllowFolder returned %q, want %q", first, canonical(t, real))
	}
	second, err := access.AllowFolder(real)
	if err != nil {
		t.Fatalf("AllowFolder(real): %v", err)
	}
	if second != first {
		t.Fatalf("AllowFolder returned %q, want existing %q", second, first)
	}
	if len(access.Folders()) != 1 {
		t.Fatalf("folders = %v, want one entry", access.Folders())
	}
	if _, err := access.CheckFile(doc); err != nil {
		t.Fatalf("CheckFile through canonical folder: %v", err)
	}
}

func TestAccessRejectsInvalidFolders(t *testing.T) {
	root := t.TempDir()
	file := writeText(t, filepath.Join(root, "a.md"), "# A")

	access := newAccess(nil)
	_, err := access.AllowFolder(filepath.Join(root, "missing"))
	wantCode(t, err, CodeNotFound)
	_, err = access.AllowFolder(file)
	wantCode(t, err, CodeDenied)
}

func TestAccessIsCaseInsensitiveOnWindows(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("Windows paths are case-insensitive")
	}
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "Docs"))
	doc := writeText(t, filepath.Join(allowed, "ReadMe.md"), "# A")

	access := newAccess(nil)
	if _, err := access.AllowFolder(allowed); err != nil {
		t.Fatalf("AllowFolder: %v", err)
	}
	upper := filepath.Join(root, strings.ToUpper("Docs"), strings.ToUpper("ReadMe.md"))
	if _, err := access.CheckFile(upper); err != nil {
		t.Fatalf("CheckFile with different case: %v", err)
	}
	_ = doc
}
