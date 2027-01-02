package settings

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sync"
)

const settingsVersion = 1

var validThemes = map[string]struct{}{
	"acid-green":    {},
	"cyberpunk":     {},
	"y2k-chrome":    {},
	"linear-dark":   {},
	"vercel-mono":   {},
	"soft-luxury":   {},
	"ai-future":     {},
	"aurora":        {},
	"glassmorphism": {},
	"pastel-dream":  {},
	"synthwave":     {},
	"forest":        {},
}

var validFonts = map[string]struct{}{
	"sans":  {},
	"serif": {},
	"mono":  {},
}

var validWidths = map[string]struct{}{
	"narrow": {},
	"medium": {},
	"wide":   {},
	"full":   {},
}

var validCodeThemes = map[string]struct{}{
	"auto":            {},
	"github-light":    {},
	"github-dark":     {},
	"nord":            {},
	"dracula":         {},
	"tokyo-night":     {},
	"solarized-light": {},
}

// Settings holds user preferences persisted in Prevu's config folder.
type Settings struct {
	Version       int     `json:"version"`
	Theme         string  `json:"theme"`
	Font          string  `json:"font"`
	FontSize      int     `json:"fontSize"`
	LineHeight    float64 `json:"lineHeight"`
	DocWidth      string  `json:"docWidth"`
	CodeTheme     string  `json:"codeTheme"`
	LineNumbers   bool    `json:"lineNumbers"`
	LineWrap      bool    `json:"lineWrap"`
	SidebarOpen   bool    `json:"sidebarOpen"`
	OutlineOpen   bool    `json:"outlineOpen"`
	AutoRefresh   bool    `json:"autoRefresh"`
	RestoreScroll bool    `json:"restoreScroll"`
	OpenLastFile  bool    `json:"openLastFile"`
	Zoom          int     `json:"zoom"`
}

// DefaultSettings returns the default Prevu preferences.
func DefaultSettings() Settings {
	return Settings{
		Version:       settingsVersion,
		Theme:         "linear-dark",
		Font:          "sans",
		FontSize:      15,
		LineHeight:    1.7,
		DocWidth:      "medium",
		CodeTheme:     "auto",
		LineNumbers:   false,
		LineWrap:      false,
		SidebarOpen:   true,
		OutlineOpen:   true,
		AutoRefresh:   true,
		RestoreScroll: true,
		OpenLastFile:  false,
		Zoom:          100,
	}
}

// DefaultSettingsPath returns the path of Prevu's settings file in the OS
// user config folder.
func DefaultSettingsPath() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("resolve user config directory: %w", err)
	}
	return filepath.Join(dir, "Prevu", "settings.json"), nil
}

// MarshalError encodes errors from the settings service in the same JSON
// shape used by the documents service.
func MarshalError(err error) []byte {
	msg := "Something went wrong."
	if err != nil && err.Error() != "" {
		msg = err.Error()
	}
	data, marshalErr := json.Marshal(struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	}{
		Code:    "IO",
		Message: msg,
	})
	if marshalErr != nil {
		return []byte(`{"code":"IO","message":"Something went wrong."}`)
	}
	return data
}

// Service exposes settings persistence to the frontend. Only its three
// exported methods are bound by Wails.
type Service struct {
	mu      sync.Mutex
	path    string
	current Settings
}

// NewService loads settings from path, falling back to defaults when the file
// is missing or invalid. An empty path keeps settings in memory (for tests).
func NewService(path string) *Service {
	return &Service{
		path:    path,
		current: loadFromDisk(path),
	}
}

// GetSettings returns the current normalized settings.
func (s *Service) GetSettings() Settings {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.current
}

// SaveSettings validates and persists next, returning the stored settings.
func (s *Service) SaveSettings(next Settings) (Settings, error) {
	normalized := normalize(next)

	s.mu.Lock()
	defer s.mu.Unlock()

	if err := writeToDisk(s.path, normalized); err != nil {
		return s.current, err
	}
	s.current = normalized
	return s.current, nil
}

// ResetSettings restores default preferences and persists them.
func (s *Service) ResetSettings() (Settings, error) {
	defaults := DefaultSettings()

	s.mu.Lock()
	defer s.mu.Unlock()

	if err := writeToDisk(s.path, defaults); err != nil {
		return s.current, err
	}
	s.current = defaults
	return s.current, nil
}

func loadFromDisk(path string) Settings {
	defaults := DefaultSettings()
	if path == "" {
		return defaults
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return defaults
	}
	// Unmarshal into defaults so missing fields from older files keep their defaults.
	loaded := defaults
	if err := json.Unmarshal(data, &loaded); err != nil {
		return defaults
	}
	return normalize(loaded)
}

func writeToDisk(path string, s Settings) error {
	if path == "" {
		return nil
	}

	s.Version = settingsVersion
	data, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return fmt.Errorf("encode settings: %w", err)
	}
	data = append(data, '\n')

	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("create settings directory: %w", err)
	}

	tmp, err := os.CreateTemp(dir, "settings-*.tmp")
	if err != nil {
		return fmt.Errorf("create temporary settings: %w", err)
	}
	tmpName := tmp.Name()
	cleanup := func() {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
	}
	if err := tmp.Chmod(0o600); err != nil {
		cleanup()
		return fmt.Errorf("set settings permissions: %w", err)
	}
	if _, err := tmp.Write(data); err != nil {
		cleanup()
		return fmt.Errorf("write settings: %w", err)
	}
	if err := tmp.Sync(); err != nil {
		cleanup()
		return fmt.Errorf("sync settings: %w", err)
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpName)
		return fmt.Errorf("close settings: %w", err)
	}
	if err := os.Rename(tmpName, path); err != nil {
		_ = os.Remove(tmpName)
		return fmt.Errorf("replace settings: %w", err)
	}
	return nil
}

func normalize(s Settings) Settings {
	defaults := DefaultSettings()
	s.Version = settingsVersion

	if _, ok := validThemes[s.Theme]; !ok {
		s.Theme = defaults.Theme
	}
	if _, ok := validFonts[s.Font]; !ok {
		s.Font = defaults.Font
	}
	if s.FontSize < 12 || s.FontSize > 24 {
		if s.FontSize == 0 {
			s.FontSize = defaults.FontSize
		} else if s.FontSize < 12 {
			s.FontSize = 12
		} else {
			s.FontSize = 24
		}
	}
	if math.IsNaN(s.LineHeight) || math.IsInf(s.LineHeight, 0) || s.LineHeight <= 0 {
		s.LineHeight = defaults.LineHeight
	} else {
		if s.LineHeight < 1.2 {
			s.LineHeight = 1.2
		} else if s.LineHeight > 2.2 {
			s.LineHeight = 2.2
		}
		s.LineHeight = math.Round(s.LineHeight*10) / 10
	}
	if _, ok := validWidths[s.DocWidth]; !ok {
		s.DocWidth = defaults.DocWidth
	}
	if _, ok := validCodeThemes[s.CodeTheme]; !ok {
		s.CodeTheme = defaults.CodeTheme
	}
	if s.Zoom == 0 {
		s.Zoom = defaults.Zoom
	} else if s.Zoom < 50 {
		s.Zoom = 50
	} else if s.Zoom > 200 {
		s.Zoom = 200
	}

	return s
}
