package documents

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strings"
	"testing"
)

type stubPicker struct {
	file      string
	folder    string
	fileErr   error
	folderErr error
}

func (p *stubPicker) PickFile() (string, error)   { return p.file, p.fileErr }
func (p *stubPicker) PickFolder() (string, error) { return p.folder, p.folderErr }

func TestServiceExposesExpectedMethods(t *testing.T) {
	serviceType := reflect.TypeOf(&Service{})
	names := make([]string, 0, serviceType.NumMethod())
	for i := 0; i < serviceType.NumMethod(); i++ {
		names = append(names, serviceType.Method(i).Name)
	}
	sort.Strings(names)
	// ServiceShutdown is an internal Wails lifecycle hook excluded from bindings.
	want := []string{
		"ListDir",
		"PickFile",
		"PickFolder",
		"ReadDocument",
		"RecentFiles",
		"ServiceShutdown",
		"Unwatch",
		"Watch",
	}
	if !reflect.DeepEqual(names, want) {
		t.Fatalf("exported methods = %v, want %v", names, want)
	}
}

func TestPickFileAllowsFolderAndReturnsCanonicalPath(t *testing.T) {
	root := t.TempDir()
	docs := mkdir(t, filepath.Join(root, "docs"))
	doc := writeText(t, filepath.Join(docs, "guide.md"), "# Guide")
	statePath := filepath.Join(root, "state", "documents.json")
	picker := &stubPicker{file: doc}
	service := NewService(picker, statePath)

	got, err := service.PickFile()
	if err != nil {
		t.Fatalf("PickFile: %v", err)
	}
	if got != canonical(t, doc) {
		t.Fatalf("PickFile = %q, want %q", got, canonical(t, doc))
	}

	// Picking a file allows its containing folder, so siblings can be listed.
	entries, err := service.ListDir(docs)
	if err != nil {
		t.Fatalf("ListDir after PickFile: %v", err)
	}
	if len(entries) != 1 || entries[0].Name != "guide.md" {
		t.Fatalf("ListDir = %+v, want guide.md", entries)
	}

	// The grant and the recent file survive a restart.
	restarted := NewService(nil, statePath)
	if _, err := restarted.ReadDocument(doc); err != nil {
		t.Fatalf("ReadDocument after restart: %v", err)
	}
	recents := restarted.RecentFiles()
	if len(recents) != 1 || recents[0].Path != canonical(t, doc) || recents[0].Name != "guide.md" {
		t.Fatalf("RecentFiles after restart = %+v", recents)
	}
}

func TestPickFileCancel(t *testing.T) {
	service := NewService(&stubPicker{}, filepath.Join(t.TempDir(), "documents.json"))
	got, err := service.PickFile()
	if err != nil {
		t.Fatalf("PickFile cancel returned error: %v", err)
	}
	if got != "" {
		t.Fatalf("PickFile cancel = %q, want empty string", got)
	}
	if recents := service.RecentFiles(); len(recents) != 0 {
		t.Fatalf("RecentFiles after cancel = %+v, want empty", recents)
	}
}

func TestPickFileErrors(t *testing.T) {
	root := t.TempDir()
	docs := mkdir(t, filepath.Join(root, "docs"))
	txt := writeText(t, filepath.Join(docs, "notes.txt"), "not markdown")
	sibling := writeText(t, filepath.Join(docs, "sibling.md"), "# Sibling")

	t.Run("picker failure is IO", func(t *testing.T) {
		service := NewService(&stubPicker{fileErr: errors.New("dialog closed")}, "")
		_, err := service.PickFile()
		wantCode(t, err, CodeIO)
	})

	t.Run("no picker is IO", func(t *testing.T) {
		service := NewService(nil, "")
		_, err := service.PickFile()
		wantCode(t, err, CodeIO)
		_, err = service.PickFolder()
		wantCode(t, err, CodeIO)
	})

	t.Run("non markdown file is denied and grants nothing", func(t *testing.T) {
		service := NewService(&stubPicker{file: txt}, "")
		_, err := service.PickFile()
		wantCode(t, err, CodeDenied)
		_, err = service.ReadDocument(sibling)
		wantCode(t, err, CodeDenied)
		_, err = service.ListDir(docs)
		wantCode(t, err, CodeDenied)
	})

	t.Run("folder selected as file is denied", func(t *testing.T) {
		service := NewService(&stubPicker{file: docs}, "")
		_, err := service.PickFile()
		wantCode(t, err, CodeDenied)
		_, err = service.ListDir(docs)
		wantCode(t, err, CodeDenied)
	})

	t.Run("missing selection is NOT_FOUND", func(t *testing.T) {
		service := NewService(&stubPicker{file: filepath.Join(docs, "missing.md")}, "")
		_, err := service.PickFile()
		wantCode(t, err, CodeNotFound)
	})
}

func TestPickFolderAllowsTree(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "notes"))
	sub := mkdir(t, filepath.Join(folder, "sub"))
	nested := writeText(t, filepath.Join(sub, "nested.md"), "# Nested")
	statePath := filepath.Join(root, "state", "documents.json")
	picker := &stubPicker{folder: folder}
	service := NewService(picker, statePath)

	got, err := service.PickFolder()
	if err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	if got != canonical(t, folder) {
		t.Fatalf("PickFolder = %q, want %q", got, canonical(t, folder))
	}
	if _, err := service.ReadDocument(nested); err != nil {
		t.Fatalf("ReadDocument nested after PickFolder: %v", err)
	}

	restarted := NewService(nil, statePath)
	entries, err := restarted.ListDir(folder)
	if err != nil {
		t.Fatalf("ListDir after restart: %v", err)
	}
	if len(entries) != 1 || entries[0].Name != "sub" || !entries[0].IsDir {
		t.Fatalf("ListDir after restart = %+v, want sub folder", entries)
	}
}

func TestPickFolderErrorsAndCancel(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "notes"))
	doc := writeText(t, filepath.Join(folder, "a.md"), "# A")

	service := NewService(&stubPicker{}, "")
	got, err := service.PickFolder()
	if err != nil || got != "" {
		t.Fatalf("PickFolder cancel = (%q, %v), want empty and nil", got, err)
	}

	service = NewService(&stubPicker{folderErr: errors.New("no dialog")}, "")
	_, err = service.PickFolder()
	wantCode(t, err, CodeIO)

	service = NewService(&stubPicker{folder: doc}, "")
	_, err = service.PickFolder()
	wantCode(t, err, CodeDenied)
	_, err = service.ReadDocument(doc)
	wantCode(t, err, CodeDenied)

	service = NewService(&stubPicker{folder: filepath.Join(root, "missing")}, "")
	_, err = service.PickFolder()
	wantCode(t, err, CodeNotFound)
}

func TestReadDocumentUnicodeNamesAndContent(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "مستندات"))
	name := "مرحبا بالعالم.md"
	content := "# مرحبا بالعالم\n\nنص عربي مع إيموجي 😀 وصيني 文档.\n"
	path := writeText(t, filepath.Join(folder, name), content)
	otherFolder := mkdir(t, filepath.Join(folder, "مجلد فرعي"))
	other := writeText(t, filepath.Join(otherFolder, "文档 🚀.md"), "محتوى آخر")

	service := NewService(&stubPicker{folder: folder}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}

	doc, err := service.ReadDocument(path)
	if err != nil {
		t.Fatalf("ReadDocument: %v", err)
	}
	if doc.Content != content {
		t.Fatalf("Content = %q, want %q", doc.Content, content)
	}
	if doc.Path != canonical(t, path) {
		t.Fatalf("Path = %q, want %q", doc.Path, canonical(t, path))
	}
	if doc.Name != filepath.Base(canonical(t, path)) {
		t.Fatalf("Name = %q, want %q", doc.Name, filepath.Base(canonical(t, path)))
	}
	if doc.Folder != canonical(t, folder) {
		t.Fatalf("Folder = %q, want %q", doc.Folder, canonical(t, folder))
	}
	if doc.FolderName != filepath.Base(canonical(t, folder)) {
		t.Fatalf("FolderName = %q, want %q", doc.FolderName, filepath.Base(canonical(t, folder)))
	}
	if doc.Size != int64(len(content)) {
		t.Fatalf("Size = %d, want %d", doc.Size, len(content))
	}
	if doc.Modified.IsZero() {
		t.Fatal("Modified is zero")
	}

	second, err := service.ReadDocument(other)
	if err != nil {
		t.Fatalf("ReadDocument second: %v", err)
	}
	if second.Content != "محتوى آخر" {
		t.Fatalf("second Content = %q", second.Content)
	}
	if second.FolderName != filepath.Base(canonical(t, otherFolder)) {
		t.Fatalf("second FolderName = %q", second.FolderName)
	}
}

func TestReadDocumentStripsUTF8BOM(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "docs"))
	content := "# مرحبا\n"
	path := writeFile(t, filepath.Join(folder, "bom.md"), append([]byte{0xEF, 0xBB, 0xBF}, []byte(content)...))

	service := NewService(&stubPicker{folder: folder}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	doc, err := service.ReadDocument(path)
	if err != nil {
		t.Fatalf("ReadDocument: %v", err)
	}
	if doc.Content != content {
		t.Fatalf("Content = %q, want %q", doc.Content, content)
	}
	if doc.Size != int64(len(content)) {
		t.Fatalf("Size = %d, want %d", doc.Size, len(content))
	}
}

func TestReadDocumentAcceptsMarkdownExtensions(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "docs"))
	md := writeText(t, filepath.Join(folder, "a.md"), "# A")
	markdown := writeText(t, filepath.Join(folder, "b.markdown"), "# B")
	upper := writeText(t, filepath.Join(folder, "C.MD"), "# C")
	txt := writeText(t, filepath.Join(folder, "notes.txt"), "plain")
	noExt := writeText(t, filepath.Join(folder, "README"), "# Readme")
	html := writeText(t, filepath.Join(folder, "page.html"), "<h1>Page</h1>")

	service := NewService(&stubPicker{folder: folder}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	for _, path := range []string{md, markdown, upper} {
		if _, err := service.ReadDocument(path); err != nil {
			t.Fatalf("ReadDocument(%s): %v", filepath.Base(path), err)
		}
	}
	for _, path := range []string{txt, noExt, html} {
		_, err := service.ReadDocument(path)
		wantCode(t, err, CodeDenied)
	}
}

func TestReadDocumentSizeLimit(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "docs"))
	ok := writeFile(t, filepath.Join(folder, "exact.md"), bytes.Repeat([]byte("a"), int(MaxFileSize)))
	tooBig := writeFile(t, filepath.Join(folder, "big.md"), bytes.Repeat([]byte("a"), int(MaxFileSize)+1))

	service := NewService(&stubPicker{folder: folder}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}

	doc, err := service.ReadDocument(ok)
	if err != nil {
		t.Fatalf("ReadDocument at limit: %v", err)
	}
	if doc.Size != MaxFileSize || int64(len(doc.Content)) != MaxFileSize {
		t.Fatalf("Size = %d, content length = %d, want %d", doc.Size, len(doc.Content), MaxFileSize)
	}

	_, err = service.ReadDocument(tooBig)
	wantCode(t, err, CodeTooLarge)

	recents := service.RecentFiles()
	if len(recents) != 1 || recents[0].Name != "exact.md" {
		t.Fatalf("RecentFiles = %+v, want only exact.md", recents)
	}
}

func TestReadDocumentRejectsInvalidUTF8(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "docs"))
	invalid := writeFile(t, filepath.Join(folder, "bad.md"), []byte{'#', ' ', 0xff, 0xfe, '\n'})
	valid := writeText(t, filepath.Join(folder, "good.md"), "# Good")

	service := NewService(&stubPicker{folder: folder}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}

	_, err := service.ReadDocument(invalid)
	wantCode(t, err, CodeNotUTF8)

	// A failed read does not make the file recent or break other files.
	if recents := service.RecentFiles(); len(recents) != 0 {
		t.Fatalf("RecentFiles after failed read = %+v, want empty", recents)
	}
	if _, err := service.ReadDocument(valid); err != nil {
		t.Fatalf("ReadDocument valid: %v", err)
	}
}

func TestReadDocumentAccessChecks(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	sub := mkdir(t, filepath.Join(allowed, "sub"))
	outside := mkdir(t, filepath.Join(root, "outside"))
	sibling := mkdir(t, filepath.Join(root, "docs2"))

	inside := writeText(t, filepath.Join(allowed, "inside.md"), "# Inside")
	subDoc := writeText(t, filepath.Join(sub, "sub.md"), "# Sub")
	outsideDoc := writeText(t, filepath.Join(outside, "secret.md"), "# Secret")
	siblingDoc := writeText(t, filepath.Join(sibling, "secret.md"), "# Secret")
	txtOutside := writeText(t, filepath.Join(outside, "notes.txt"), "plain")

	service := NewService(&stubPicker{folder: allowed}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}

	if _, err := service.ReadDocument(inside); err != nil {
		t.Fatalf("ReadDocument inside: %v", err)
	}
	if _, err := service.ReadDocument(subDoc); err != nil {
		t.Fatalf("ReadDocument in subfolder: %v", err)
	}

	blocked := []string{
		filepath.Join(allowed, "..", "outside", "secret.md"),
		filepath.Join(sub, "..", "..", "outside", "secret.md"),
		outsideDoc,
		siblingDoc,
		txtOutside,
	}
	for _, path := range blocked {
		_, err := service.ReadDocument(path)
		wantCode(t, err, CodeDenied)
	}

	// Even if the caller cannot access it, a missing Markdown path inside the
	// allowed folder reports NOT_FOUND.
	_, err := service.ReadDocument(filepath.Join(allowed, "missing.md"))
	wantCode(t, err, CodeNotFound)

	_, err = service.ReadDocument(allowed)
	wantCode(t, err, CodeDenied)

	_, err = service.ReadDocument("")
	wantCode(t, err, CodeNotFound)

	// Nothing blocked became recent.
	recents := service.RecentFiles()
	if len(recents) != 2 || recents[0].Name != "sub.md" || recents[1].Name != "inside.md" {
		t.Fatalf("RecentFiles = %+v, want sub.md then inside.md", recents)
	}
}

func TestReadDocumentRejectsSymlinkEscapes(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	outside := mkdir(t, filepath.Join(root, "outside"))
	outsideDoc := writeText(t, filepath.Join(outside, "secret.md"), "# Secret")
	link := filepath.Join(allowed, "secret-link.md")
	if err := os.Symlink(outsideDoc, link); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}

	service := NewService(&stubPicker{folder: allowed}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	_, err := service.ReadDocument(link)
	wantCode(t, err, CodeDenied)
}

func TestListDirSortsFiltersAndSkipsHidden(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "docs"))
	hideDir := mkdir(t, filepath.Join(folder, ".git"))
	mkdir(t, filepath.Join(folder, "beta"))
	mkdir(t, filepath.Join(folder, "Alpha"))
	mkdir(t, filepath.Join(folder, "docs2"))
	writeText(t, filepath.Join(hideDir, "config"), "x")
	writeText(t, filepath.Join(folder, "z.md"), "# Z")
	writeText(t, filepath.Join(folder, "B.md"), "# B")
	writeText(t, filepath.Join(folder, "a.markdown"), "# A")
	writeText(t, filepath.Join(folder, "notes.txt"), "plain")
	writeText(t, filepath.Join(folder, ".hidden.md"), "# Hidden")
	writeText(t, filepath.Join(folder, "image.png"), "png")
	writeText(t, filepath.Join(folder, "README"), "# Readme")
	outside := writeText(t, filepath.Join(root, "outside.md"), "# Outside")

	service := NewService(&stubPicker{folder: folder}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}

	entries, err := service.ListDir(folder)
	if err != nil {
		t.Fatalf("ListDir: %v", err)
	}
	wantNames := []string{"Alpha", "beta", "docs2", "a.markdown", "B.md", "z.md"}
	gotNames := make([]string, 0, len(entries))
	for _, entry := range entries {
		gotNames = append(gotNames, entry.Name)
	}
	if !reflect.DeepEqual(gotNames, wantNames) {
		t.Fatalf("ListDir names = %v, want %v", gotNames, wantNames)
	}
	for _, entry := range entries {
		wantDir := entry.Name == "Alpha" || entry.Name == "beta" || entry.Name == "docs2"
		if entry.IsDir != wantDir {
			t.Fatalf("entry %q IsDir = %v, want %v", entry.Name, entry.IsDir, wantDir)
		}
		wantPath := filepath.Join(canonical(t, folder), entry.Name)
		if entry.Path != wantPath {
			t.Fatalf("entry %q Path = %q, want %q", entry.Name, entry.Path, wantPath)
		}
	}

	_, err = service.ListDir(outside)
	wantCode(t, err, CodeDenied)

	_, err = service.ListDir(filepath.Join(folder, "a.markdown"))
	wantCode(t, err, CodeNotFound)
}

func TestListDirEmptyFolderIsEmptyJSONArray(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "empty"))
	service := NewService(&stubPicker{folder: folder}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}

	entries, err := service.ListDir(folder)
	if err != nil {
		t.Fatalf("ListDir: %v", err)
	}
	if entries == nil || len(entries) != 0 {
		t.Fatalf("ListDir = %#v, want empty non-nil slice", entries)
	}
	data, err := json.Marshal(entries)
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	if string(data) != "[]" {
		t.Fatalf("marshaled entries = %s, want []", data)
	}
}

func TestListDirHandlesSymlinks(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	outside := mkdir(t, filepath.Join(root, "outside"))
	sub := mkdir(t, filepath.Join(allowed, "sub"))
	writeText(t, filepath.Join(outside, "secret.md"), "# Secret")
	inside := writeText(t, filepath.Join(allowed, "inside.md"), "# Inside")

	if err := os.Symlink(outside, filepath.Join(allowed, "evil-dir")); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}
	if err := os.Symlink(filepath.Join(outside, "secret.md"), filepath.Join(allowed, "evil.md")); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}
	if err := os.Symlink(filepath.Join(allowed, "missing.md"), filepath.Join(allowed, "broken.md")); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}
	if err := os.Symlink(inside, filepath.Join(allowed, "alias.md")); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}
	if err := os.Symlink(sub, filepath.Join(allowed, "sublink")); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}

	service := NewService(&stubPicker{folder: allowed}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}

	entries, err := service.ListDir(allowed)
	if err != nil {
		t.Fatalf("ListDir: %v", err)
	}
	byName := make(map[string]Entry, len(entries))
	for _, entry := range entries {
		byName[entry.Name] = entry
	}
	for _, blocked := range []string{"evil-dir", "evil.md", "broken.md"} {
		if _, ok := byName[blocked]; ok {
			t.Fatalf("ListDir exposed escaping or broken symlink %q", blocked)
		}
	}
	alias, ok := byName["alias.md"]
	if !ok || alias.IsDir || alias.Path != canonical(t, inside) {
		t.Fatalf("alias.md = %+v (present %v), want file pointing at %q", alias, ok, canonical(t, inside))
	}
	sublink, ok := byName["sublink"]
	if !ok || !sublink.IsDir || sublink.Path != canonical(t, sub) {
		t.Fatalf("sublink = %+v (present %v), want folder pointing at %q", sublink, ok, canonical(t, sub))
	}

	// The paths returned in the listing stay usable.
	if _, err := service.ReadDocument(alias.Path); err != nil {
		t.Fatalf("ReadDocument alias target: %v", err)
	}
	if _, err := service.ListDir(sublink.Path); err != nil {
		t.Fatalf("ListDir sublink target: %v", err)
	}
}

func TestRecentFilesOrderDedupeAndPrune(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "docs"))
	a := writeText(t, filepath.Join(folder, "a.md"), "# A")
	b := writeText(t, filepath.Join(folder, "b.md"), "# B")
	c := writeText(t, filepath.Join(folder, "c.md"), "# C")
	statePath := filepath.Join(root, "state", "documents.json")

	service := NewService(&stubPicker{folder: folder}, statePath)
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	for _, path := range []string{a, b, c, a} {
		if _, err := service.ReadDocument(path); err != nil {
			t.Fatalf("ReadDocument(%s): %v", filepath.Base(path), err)
		}
	}

	recents := service.RecentFiles()
	wantNames := []string{"a.md", "c.md", "b.md"}
	gotNames := make([]string, 0, len(recents))
	for _, recent := range recents {
		gotNames = append(gotNames, recent.Name)
		if recent.Folder != canonical(t, folder) {
			t.Fatalf("recent %q Folder = %q, want %q", recent.Name, recent.Folder, canonical(t, folder))
		}
	}
	if !reflect.DeepEqual(gotNames, wantNames) {
		t.Fatalf("RecentFiles names = %v, want %v", gotNames, wantNames)
	}

	// A removed file disappears from the list and from the state file.
	if err := os.Remove(b); err != nil {
		t.Fatalf("remove b: %v", err)
	}
	recents = service.RecentFiles()
	if got := recentNames(recents); !reflect.DeepEqual(got, []string{"a.md", "c.md"}) {
		t.Fatalf("RecentFiles after removal = %v, want [a.md c.md]", got)
	}
	saved := newStateStore(statePath).Load()
	if got := savedRecentNames(t, saved); !reflect.DeepEqual(got, []string{"a.md", "c.md"}) {
		t.Fatalf("persisted recents = %v, want [a.md c.md]", got)
	}

	// A restarted service sees the same state and can still read the folder.
	restarted := NewService(nil, statePath)
	if got := recentNames(restarted.RecentFiles()); !reflect.DeepEqual(got, []string{"a.md", "c.md"}) {
		t.Fatalf("RecentFiles after restart = %v, want [a.md c.md]", got)
	}
	if _, err := restarted.ReadDocument(c); err != nil {
		t.Fatalf("ReadDocument after restart: %v", err)
	}
}

func TestRecentFilesCapsAtTen(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "docs"))
	statePath := filepath.Join(root, "state", "documents.json")

	service := NewService(&stubPicker{folder: folder}, statePath)
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	var paths []string
	for i := 0; i < 12; i++ {
		name := "f" + string(rune('a'+i)) + ".md"
		path := writeText(t, filepath.Join(folder, name), "# "+name)
		paths = append(paths, path)
		if _, err := service.ReadDocument(path); err != nil {
			t.Fatalf("ReadDocument(%s): %v", name, err)
		}
	}

	recents := service.RecentFiles()
	if len(recents) != maxRecent {
		t.Fatalf("RecentFiles returned %d entries, want %d", len(recents), maxRecent)
	}
	if recents[0].Name != "fl.md" || recents[len(recents)-1].Name != "fc.md" {
		t.Fatalf("RecentFiles = %v, want fl.md .. fc.md", recentNames(recents))
	}
	if saved := newStateStore(statePath).Load(); len(saved.RecentFiles) != maxRecent {
		t.Fatalf("persisted recents = %d entries, want %d", len(saved.RecentFiles), maxRecent)
	}
	_ = paths

	restarted := NewService(nil, statePath)
	if got := restarted.RecentFiles(); len(got) != maxRecent || got[0].Name != "fl.md" {
		t.Fatalf("recent after restart = %v", recentNames(got))
	}
}

func TestRecentFilesDropsFilesOutsideAllowedFolders(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "allowed"))
	outside := mkdir(t, filepath.Join(root, "outside"))
	insideDoc := writeText(t, filepath.Join(allowed, "inside.md"), "# Inside")
	outsideDoc := writeText(t, filepath.Join(outside, "secret.md"), "# Secret")
	statePath := filepath.Join(root, "state", "documents.json")

	// Simulate a hand-edited or stale state file that lists a file outside
	// the persisted allow-list.
	store := newStateStore(statePath)
	if err := store.Save(persistedState{
		AllowedFolders: []string{canonical(t, allowed)},
		RecentFiles: []recentFile{
			{Path: outsideDoc},
			{Path: insideDoc},
			{Path: filepath.Join(allowed, "missing.md")},
			{Path: writeText(t, filepath.Join(allowed, "notes.txt"), "plain")},
		},
	}); err != nil {
		t.Fatalf("Save seed state: %v", err)
	}

	service := NewService(nil, statePath)
	recents := service.RecentFiles()
	if got := recentNames(recents); !reflect.DeepEqual(got, []string{"inside.md"}) {
		t.Fatalf("RecentFiles = %v, want [inside.md]", got)
	}
	if got := savedRecentNames(t, store.Load()); !reflect.DeepEqual(got, []string{"inside.md"}) {
		t.Fatalf("persisted recents = %v, want [inside.md]", got)
	}
}

func TestServiceToleratesCorruptStateFile(t *testing.T) {
	root := t.TempDir()
	statePath := filepath.Join(root, "documents.json")
	if err := os.WriteFile(statePath, []byte("{broken"), 0o600); err != nil {
		t.Fatalf("write corrupt state: %v", err)
	}

	doc := writeText(t, filepath.Join(root, "a.md"), "# A")
	service := NewService(nil, statePath)
	if recents := service.RecentFiles(); len(recents) != 0 {
		t.Fatalf("RecentFiles = %+v, want empty", recents)
	}
	_, err := service.ReadDocument(doc)
	wantCode(t, err, CodeDenied)
}

func TestServiceDropsStaleAllowedFoldersOnLoad(t *testing.T) {
	root := t.TempDir()
	kept := mkdir(t, filepath.Join(root, "kept"))
	gone := filepath.Join(root, "gone")
	statePath := filepath.Join(root, "documents.json")
	if err := newStateStore(statePath).Save(persistedState{
		AllowedFolders: []string{gone, kept},
	}); err != nil {
		t.Fatalf("seed state: %v", err)
	}

	service := NewService(&stubPicker{folder: kept}, statePath)
	doc := writeText(t, filepath.Join(kept, "a.md"), "# A")
	if _, err := service.ReadDocument(doc); err != nil {
		t.Fatalf("ReadDocument: %v", err)
	}
	folders := service.access.Folders()
	if len(folders) != 1 || folders[0] != canonical(t, kept) {
		t.Fatalf("allowed folders = %v, want [%s]", folders, canonical(t, kept))
	}
}

func TestServiceHasNoUnexpectedPickerDependencyWhenNil(t *testing.T) {
	root := t.TempDir()
	folder := mkdir(t, filepath.Join(root, "docs"))
	doc := writeText(t, filepath.Join(folder, "a.md"), "# A")

	// With no picker, service can still be used when the state contains a grant.
	statePath := filepath.Join(root, "documents.json")
	if err := newStateStore(statePath).Save(persistedState{AllowedFolders: []string{canonical(t, folder)}}); err != nil {
		t.Fatalf("seed state: %v", err)
	}
	service := NewService(nil, statePath)
	if _, err := service.ReadDocument(doc); err != nil {
		t.Fatalf("ReadDocument with persisted grant: %v", err)
	}
	if !strings.HasSuffix(service.RecentFiles()[0].Path, "a.md") {
		t.Fatalf("unexpected recent %+v", service.RecentFiles())
	}
}

func recentNames(recents []Recent) []string {
	names := make([]string, 0, len(recents))
	for _, recent := range recents {
		names = append(names, recent.Name)
	}
	return names
}

func savedRecentNames(t *testing.T, state persistedState) []string {
	t.Helper()
	names := make([]string, 0, len(state.RecentFiles))
	for _, file := range state.RecentFiles {
		names = append(names, filepath.Base(file.Path))
	}
	return names
}
