package documents

import (
	"bytes"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"testing"
)

// 1x1 transparent PNG.
var tinyPNG = mustDecodeBase64("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=")

func mustDecodeBase64(s string) []byte {
	data, err := base64.StdEncoding.DecodeString(s)
	if err != nil {
		panic(err)
	}
	return data
}

func requestImage(t *testing.T, handler http.Handler, method, targetPath string) *httptest.ResponseRecorder {
	t.Helper()
	target := ImageRoute
	if targetPath != "" {
		target += "?path=" + url.QueryEscape(targetPath)
	}
	req := httptest.NewRequest(method, target, nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

func TestImageHandlerServesAllowedImagesWithSecurityHeaders(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	sub := mkdir(t, filepath.Join(allowed, "صورة"))
	pngPath := writeFile(t, filepath.Join(sub, "رسم.png"), tinyPNG)
	svgBody := []byte(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>`)
	svgPath := writeFile(t, filepath.Join(allowed, "diagram.svg"), svgBody)

	service := NewService(&stubPicker{folder: allowed}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	handler := NewImageHandler(service)

	rec := requestImage(t, handler, http.MethodGet, pngPath)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET png status = %d, body = %q", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Content-Type"); got != "image/png" {
		t.Fatalf("Content-Type = %q, want image/png", got)
	}
	if got := rec.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("X-Content-Type-Options = %q, want nosniff", got)
	}
	if got := rec.Header().Get("Content-Security-Policy"); got != imageSandboxCSP {
		t.Fatalf("Content-Security-Policy = %q, want %q", got, imageSandboxCSP)
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control = %q, want no-store", got)
	}
	if !bytes.Equal(rec.Body.Bytes(), tinyPNG) {
		t.Fatal("returned PNG bytes do not match file contents")
	}

	// HEAD works for checking images without reading the full body.
	head := requestImage(t, handler, http.MethodHead, pngPath)
	if head.Code != http.StatusOK || head.Body.Len() != 0 {
		t.Fatalf("HEAD status = %d, body len = %d", head.Code, head.Body.Len())
	}

	// SVG receives image/svg+xml plus sandbox CSP and nosniff.
	svgRec := requestImage(t, handler, http.MethodGet, svgPath)
	if svgRec.Code != http.StatusOK {
		t.Fatalf("GET svg status = %d, body = %q", svgRec.Code, svgRec.Body.String())
	}
	if got := svgRec.Header().Get("Content-Type"); got != "image/svg+xml" {
		t.Fatalf("svg Content-Type = %q, want image/svg+xml", got)
	}
	if got := svgRec.Header().Get("Content-Security-Policy"); got != imageSandboxCSP {
		t.Fatalf("svg Content-Security-Policy = %q, want %q", got, imageSandboxCSP)
	}
}

func TestImageHandlerEnforcesAccessAndTypeChecks(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	outside := mkdir(t, filepath.Join(root, "outside"))

	outsidePNG := writeFile(t, filepath.Join(outside, "secret.png"), tinyPNG)
	htmlFile := writeText(t, filepath.Join(allowed, "page.html"), "<h1>No</h1>")
	jsFile := writeText(t, filepath.Join(allowed, "app.js"), "alert(1)")
	mdFile := writeText(t, filepath.Join(allowed, "note.md"), "# Note")
	disguisedPNG := writeText(t, filepath.Join(allowed, "fake.png"), "<!doctype html><script>alert(1)</script>")
	disguisedSVG := writeText(t, filepath.Join(allowed, "fake.svg"), "<html><body><script>alert(1)</script></body></html>")
	emptyPNG := writeFile(t, filepath.Join(allowed, "empty.png"), nil)

	service := NewService(&stubPicker{folder: allowed}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	handler := NewImageHandler(service)

	cases := []struct {
		name   string
		method string
		path   string
		want   int
	}{
		{name: "missing query", method: http.MethodGet, path: "", want: http.StatusBadRequest},
		{name: "post rejected", method: http.MethodPost, path: outsidePNG, want: http.StatusMethodNotAllowed},
		{name: "outside folder", method: http.MethodGet, path: outsidePNG, want: http.StatusForbidden},
		{name: "traversal", method: http.MethodGet, path: filepath.Join(allowed, "..", "outside", "secret.png"), want: http.StatusForbidden},
		{name: "missing inside allowed", method: http.MethodGet, path: filepath.Join(allowed, "missing.png"), want: http.StatusNotFound},
		{name: "directory", method: http.MethodGet, path: allowed, want: http.StatusForbidden},
		{name: "html refused", method: http.MethodGet, path: htmlFile, want: http.StatusForbidden},
		{name: "js refused", method: http.MethodGet, path: jsFile, want: http.StatusForbidden},
		{name: "markdown refused", method: http.MethodGet, path: mdFile, want: http.StatusForbidden},
		{name: "html disguised as png", method: http.MethodGet, path: disguisedPNG, want: http.StatusForbidden},
		{name: "html disguised as svg", method: http.MethodGet, path: disguisedSVG, want: http.StatusForbidden},
		{name: "empty png refused", method: http.MethodGet, path: emptyPNG, want: http.StatusForbidden},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := requestImage(t, handler, tc.method, tc.path)
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d (body: %q)", rec.Code, tc.want, rec.Body.String())
			}
			if got := rec.Header().Get("X-Content-Type-Options"); got != "nosniff" {
				t.Fatalf("X-Content-Type-Options = %q, want nosniff", got)
			}
		})
	}
}

func TestImageHandlerRejectsSymlinkEscapes(t *testing.T) {
	root := t.TempDir()
	allowed := mkdir(t, filepath.Join(root, "docs"))
	outside := mkdir(t, filepath.Join(root, "outside"))
	outsidePNG := writeFile(t, filepath.Join(outside, "secret.png"), tinyPNG)
	link := filepath.Join(allowed, "escape.png")
	if err := os.Symlink(outsidePNG, link); err != nil {
		t.Skipf("symlinks are not available: %v", err)
	}

	service := NewService(&stubPicker{folder: allowed}, "")
	if _, err := service.PickFolder(); err != nil {
		t.Fatalf("PickFolder: %v", err)
	}
	handler := NewImageHandler(service)

	rec := requestImage(t, handler, http.MethodGet, link)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("symlink escape status = %d, want 403", rec.Code)
	}
}
