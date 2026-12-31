package documents

import (
	"os"
	"path/filepath"
	"testing"
)

func TestAcceptDropAllowsFolderOfFirstMarkdownFile(t *testing.T) {
	root := t.TempDir()
	docs := mkdir(t, filepath.Join(root, "docs"))
	first := writeText(t, filepath.Join(docs, "first.md"), "# First")
	second := writeText(t, filepath.Join(docs, "second.md"), "# Second")
	txt := writeText(t, filepath.Join(docs, "notes.txt"), "not markdown")
	missing := filepath.Join(docs, "missing.md")

	service := NewService(nil, "")

	got, err := AcceptDrop(service, []string{docs, txt, missing, first, second})
	if err != nil {
		t.Fatalf("AcceptDrop: %v", err)
	}
	if got != canonical(t, first) {
		t.Fatalf("AcceptDrop = %q, want %q", got, canonical(t, first))
	}

	// The drop granted access to the folder, so the file and its siblings open.
	if _, err := service.ReadDocument(got); err != nil {
		t.Fatalf("ReadDocument after drop: %v", err)
	}
	if _, err := service.ReadDocument(second); err != nil {
		t.Fatalf("ReadDocument sibling after drop: %v", err)
	}
	if _, err := service.ListDir(docs); err != nil {
		t.Fatalf("ListDir after drop: %v", err)
	}
}

func TestAcceptDropRejectsWithoutGrantingAccess(t *testing.T) {
	root := t.TempDir()
	docs := mkdir(t, filepath.Join(root, "docs"))
	doc := writeText(t, filepath.Join(docs, "readme.md"), "# Readme")
	txt := writeText(t, filepath.Join(docs, "notes.txt"), "not markdown")
	sub := mkdir(t, filepath.Join(docs, "sub"))
	subDoc := writeText(t, filepath.Join(sub, "nested.md"), "# Nested")

	service := NewService(nil, "")

	cases := [][]string{
		nil,
		{},
		{docs},
		{sub},
		{txt},
		{filepath.Join(docs, "missing.md")},
		{filepath.Join(root, "outside.md")},
	}
	for _, paths := range cases {
		_, err := AcceptDrop(service, paths)
		wantCode(t, err, CodeDenied)
	}

	// A rejected drop must not allow-list any folder it mentioned.
	_, err := service.ReadDocument(doc)
	wantCode(t, err, CodeDenied)
	_, err = service.ReadDocument(subDoc)
	wantCode(t, err, CodeDenied)
	_, err = service.ListDir(docs)
	wantCode(t, err, CodeDenied)
}

func TestAcceptDropPersistsAccess(t *testing.T) {
	root := t.TempDir()
	docs := mkdir(t, filepath.Join(root, "docs"))
	doc := writeText(t, filepath.Join(docs, "readme.md"), "# Readme")
	statePath := filepath.Join(root, "state", "documents.json")

	first := NewService(nil, statePath)
	if _, err := AcceptDrop(first, []string{doc}); err != nil {
		t.Fatalf("AcceptDrop: %v", err)
	}

	second := NewService(nil, statePath)
	if _, err := second.ReadDocument(doc); err != nil {
		t.Fatalf("ReadDocument after restart: %v", err)
	}
	recents := second.RecentFiles()
	if len(recents) != 1 || recents[0].Path != canonical(t, doc) {
		t.Fatalf("RecentFiles after restart = %+v, want the dropped file", recents)
	}
}

func TestAcceptDropFollowsMarkdownCaseAndExtension(t *testing.T) {
	root := t.TempDir()
	docs := mkdir(t, filepath.Join(root, "docs"))
	markdown := writeText(t, filepath.Join(docs, "UPPER.MARKDOWN"), "# Upper")

	service := NewService(nil, "")
	got, err := AcceptDrop(service, []string{markdown})
	if err != nil {
		t.Fatalf("AcceptDrop: %v", err)
	}
	if got != canonical(t, markdown) {
		t.Fatalf("AcceptDrop = %q, want %q", got, canonical(t, markdown))
	}
}

func TestAcceptDropThroughSymlinkAllowsTargetFolder(t *testing.T) {
	root := t.TempDir()
	docs := mkdir(t, filepath.Join(root, "docs"))
	realDoc := writeText(t, filepath.Join(docs, "real.md"), "# Real")
	linkDir := mkdir(t, filepath.Join(root, "links"))
	link := filepath.Join(linkDir, "alias.md")
	if err := os.Symlink(realDoc, link); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}

	service := NewService(nil, "")
	got, err := AcceptDrop(service, []string{link})
	if err != nil {
		t.Fatalf("AcceptDrop: %v", err)
	}
	if got != canonical(t, realDoc) {
		t.Fatalf("AcceptDrop = %q, want target %q", got, canonical(t, realDoc))
	}
	if _, err := service.ReadDocument(realDoc); err != nil {
		t.Fatalf("ReadDocument target after drop: %v", err)
	}
	_, err = service.ListDir(linkDir)
	if err == nil {
		t.Fatal("dropping a symlink should allow the target folder, not the link's folder")
	}
	wantCode(t, err, CodeDenied)
}
