package settings

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"sort"
	"testing"
)

func TestServiceExposesOnlyThreeBoundMethods(t *testing.T) {
	serviceType := reflect.TypeOf(&Service{})
	names := make([]string, 0, serviceType.NumMethod())
	for i := 0; i < serviceType.NumMethod(); i++ {
		names = append(names, serviceType.Method(i).Name)
	}
	sort.Strings(names)
	want := []string{"GetSettings", "ResetSettings", "SaveSettings"}
	if !reflect.DeepEqual(names, want) {
		t.Fatalf("bound methods = %v, want %v", names, want)
	}
}

func TestDefaultSettingsPathUsesUserConfigFolder(t *testing.T) {
	path, err := DefaultSettingsPath()
	if err != nil {
		t.Fatalf("DefaultSettingsPath: %v", err)
	}
	if filepath.Base(path) != "settings.json" {
		t.Fatalf("settings file = %q, want settings.json", path)
	}
	if filepath.Base(filepath.Dir(path)) != "Prevu" {
		t.Fatalf("settings folder = %q, want Prevu", path)
	}
}

func TestSaveLoadAndResetRoundTrip(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "Prevu", "settings.json")

	svc := NewService(path)
	if got := svc.GetSettings(); !reflect.DeepEqual(got, DefaultSettings()) {
		t.Fatalf("initial GetSettings = %+v, want defaults", got)
	}

	custom := DefaultSettings()
	custom.Theme = "synthwave"
	custom.Font = "serif"
	custom.FontSize = 18
	custom.LineHeight = 1.9
	custom.DocWidth = "wide"
	custom.CodeTheme = "dracula"
	custom.LineNumbers = true
	custom.LineWrap = true
	custom.SidebarOpen = false
	custom.OutlineOpen = false
	custom.AutoRefresh = false
	custom.RestoreScroll = false
	custom.OpenLastFile = true
	custom.Zoom = 120

	saved, err := svc.SaveSettings(custom)
	if err != nil {
		t.Fatalf("SaveSettings: %v", err)
	}
	if !reflect.DeepEqual(saved, custom) {
		t.Fatalf("SaveSettings = %+v, want %+v", saved, custom)
	}

	restarted := NewService(path)
	if got := restarted.GetSettings(); !reflect.DeepEqual(got, custom) {
		t.Fatalf("GetSettings after restart = %+v, want %+v", got, custom)
	}

	// Atomic write leaves only settings.json.
	entries, err := os.ReadDir(filepath.Dir(path))
	if err != nil {
		t.Fatalf("ReadDir: %v", err)
	}
	if len(entries) != 1 || entries[0].Name() != "settings.json" {
		t.Fatalf("settings directory entries = %v", entries)
	}

	if runtime.GOOS != "windows" {
		info, err := os.Stat(path)
		if err != nil {
			t.Fatalf("Stat: %v", err)
		}
		if perm := info.Mode().Perm(); perm != 0o600 {
			t.Fatalf("settings permissions = %o, want 600", perm)
		}
	}

	reset, err := restarted.ResetSettings()
	if err != nil {
		t.Fatalf("ResetSettings: %v", err)
	}
	if !reflect.DeepEqual(reset, DefaultSettings()) {
		t.Fatalf("ResetSettings = %+v, want defaults", reset)
	}

	afterReset := NewService(path)
	if got := afterReset.GetSettings(); !reflect.DeepEqual(got, DefaultSettings()) {
		t.Fatalf("GetSettings after reset + restart = %+v, want defaults", got)
	}
}

func TestNormalizeAndCorruptFileFallback(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "settings.json")
	if err := os.WriteFile(path, []byte("{broken json"), 0o600); err != nil {
		t.Fatalf("write corrupt file: %v", err)
	}

	svc := NewService(path)
	if got := svc.GetSettings(); !reflect.DeepEqual(got, DefaultSettings()) {
		t.Fatalf("corrupt GetSettings = %+v, want defaults", got)
	}

	// Invalid values are clamped or defaulted.
	outOfRange := Settings{
		Theme:      "nonexistent",
		Font:       "comic",
		FontSize:   99,
		LineHeight: 4.5,
		DocWidth:   "huge",
		CodeTheme:  "unknown",
		Zoom:       10,
	}
	saved, err := svc.SaveSettings(outOfRange)
	if err != nil {
		t.Fatalf("SaveSettings outOfRange: %v", err)
	}
	if saved.Theme != "linear-dark" ||
		saved.Font != "sans" ||
		saved.FontSize != 24 ||
		saved.LineHeight != 2.2 ||
		saved.DocWidth != "medium" ||
		saved.CodeTheme != "auto" ||
		saved.Zoom != 50 {
		t.Fatalf("normalized = %+v", saved)
	}
}

func TestPartialJSONPreservesBoolDefaults(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "settings.json")
	if err := os.WriteFile(path, []byte(`{"theme":"forest"}`), 0o600); err != nil {
		t.Fatalf("write partial file: %v", err)
	}

	svc := NewService(path)
	got := svc.GetSettings()
	if got.Theme != "forest" {
		t.Fatalf("Theme = %q, want forest", got.Theme)
	}
	if !got.SidebarOpen || !got.OutlineOpen || !got.AutoRefresh || !got.RestoreScroll {
		t.Fatalf("missing boolean defaults flipped: %+v", got)
	}
}

func TestMarshalErrorShape(t *testing.T) {
	data := MarshalError(errors.New("disk full"))
	var payload struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	}
	if err := json.Unmarshal(data, &payload); err != nil {
		t.Fatalf("Unmarshal: %v", err)
	}
	if payload.Code != "IO" || payload.Message != "disk full" {
		t.Fatalf("MarshalError payload = %+v", payload)
	}
}
