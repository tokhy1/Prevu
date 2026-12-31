package documents

import "path/filepath"

// AcceptDrop handles files dropped on the window. It is called from the
// window event listener in main.go and is not a method on Service, so the
// WebView can never call it to grant itself access. It allows the folder of
// the first dropped Markdown file and returns that file's canonical path.
func AcceptDrop(s *Service, paths []string) (string, error) {
	for _, raw := range paths {
		real, info, err := resolvePath(raw)
		if err != nil || !info.Mode().IsRegular() || !isMarkdown(real) {
			continue
		}
		if err := s.allowFolder(filepath.Dir(real)); err != nil {
			return "", err
		}
		return real, nil
	}
	return "", newError(CodeDenied, "Only Markdown files (.md, .markdown) can be opened.")
}
