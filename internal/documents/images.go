package documents

import (
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

// ImageRoute is the internal asset route used to serve local images inside
// allowed folders.
const ImageRoute = "/_prevu/image"

const maxImageSize int64 = 25 << 20

const imageSandboxCSP = "default-src 'none'; sandbox"

var allowedImageTypes = map[string]string{
	".png":  "image/png",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".gif":  "image/gif",
	".webp": "image/webp",
	".svg":  "image/svg+xml",
	".ico":  "image/x-icon",
	".bmp":  "image/bmp",
	".avif": "image/avif",
}

var strictSniffTypes = map[string]string{
	".png":  "image/png",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".gif":  "image/gif",
	".webp": "image/webp",
	".bmp":  "image/bmp",
}

// NewImageHandler returns an HTTP handler that serves local image files from
// folders already allowed on s. It rejects non-image files and sets nosniff
// and a sandbox CSP header so user files are never interpreted as HTML or JS.
func NewImageHandler(s *Service) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			writeImageError(w, http.StatusMethodNotAllowed, "Method not allowed.")
			return
		}
		if s == nil {
			writeImageError(w, http.StatusInternalServerError, "Image service is not available.")
			return
		}

		rawPath := r.URL.Query().Get("path")
		if strings.TrimSpace(rawPath) == "" {
			writeImageError(w, http.StatusBadRequest, "Image path is missing.")
			return
		}

		real, err := s.access.CheckFile(rawPath)
		if err != nil {
			writeImageError(w, statusForCode(CodeOf(err)), ErrorInfoFrom(err).Message)
			return
		}

		ext := strings.ToLower(filepath.Ext(real))
		mimeType, ok := allowedImageTypes[ext]
		if !ok {
			writeImageError(w, http.StatusForbidden, "Only image files can be loaded.")
			return
		}

		file, err := os.Open(real)
		if err != nil {
			if errors.Is(err, fs.ErrNotExist) {
				writeImageError(w, http.StatusNotFound, "The image does not exist.")
				return
			}
			if errors.Is(err, fs.ErrPermission) {
				writeImageError(w, http.StatusForbidden, "Prevu is not allowed to read this image.")
				return
			}
			writeImageError(w, http.StatusInternalServerError, "Could not open the image.")
			return
		}
		defer file.Close()

		info, err := file.Stat()
		if err != nil {
			writeImageError(w, http.StatusInternalServerError, "Could not inspect the image.")
			return
		}
		if !info.Mode().IsRegular() {
			writeImageError(w, http.StatusForbidden, "Only regular image files can be loaded.")
			return
		}
		if info.Size() > maxImageSize {
			writeImageError(w, http.StatusRequestEntityTooLarge, "This image is too large to display.")
			return
		}

		var sniff [512]byte
		n, err := io.ReadFull(file, sniff[:])
		if err != nil && !errors.Is(err, io.EOF) && !errors.Is(err, io.ErrUnexpectedEOF) {
			writeImageError(w, http.StatusInternalServerError, "Could not read the image.")
			return
		}
		if !matchesExpectedImage(ext, sniff[:n]) {
			writeImageError(w, http.StatusForbidden, "File contents do not match an allowed image format.")
			return
		}
		if _, err := file.Seek(0, io.SeekStart); err != nil {
			writeImageError(w, http.StatusInternalServerError, "Could not read the image.")
			return
		}

		w.Header().Set("Content-Type", mimeType)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", imageSandboxCSP)
		w.Header().Set("Cache-Control", "no-store")
		http.ServeContent(w, r, filepath.Base(real), info.ModTime(), file)
	})
}

func matchesExpectedImage(ext string, prefix []byte) bool {
	if len(prefix) == 0 {
		return false
	}
	detected := http.DetectContentType(prefix)
	if strings.HasPrefix(detected, "text/html") {
		return false
	}
	if want, strict := strictSniffTypes[ext]; strict {
		return detected == want
	}
	return true
}

func statusForCode(code Code) int {
	switch code {
	case CodeNotFound:
		return http.StatusNotFound
	case CodeDenied:
		return http.StatusForbidden
	case CodeTooLarge:
		return http.StatusRequestEntityTooLarge
	default:
		return http.StatusInternalServerError
	}
}

func writeImageError(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", imageSandboxCSP)
	w.WriteHeader(status)
	_, _ = w.Write([]byte(message))
}
