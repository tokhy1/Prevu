package main

import (
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestFitWindowToWorkAreaKeepsNativeTitleBarOnScreen(t *testing.T) {
	// Typical 1366x768 Windows laptop with a 48px taskbar.
	workArea := application.Rect{X: 0, Y: 0, Width: 1366, Height: 720}
	w, h, x, y := fitWindowToWorkArea(defaultWindowWidth, defaultWindowHeight, minWindowWidth, minWindowHeight, workArea)
	if w != 1100 || h != 680 {
		t.Fatalf("size = %dx%d, want 1100x680", w, h)
	}
	if x < workArea.X || y < workArea.Y || y+h > workArea.Height {
		t.Fatalf("position (%d, %d) with size %dx%d escapes workArea %+v", x, y, w, h, workArea)
	}

	// Oversized desired height is clamped so top of window stays >= workArea.Y.
	w, h, x, y = fitWindowToWorkArea(1200, 800, minWindowWidth, minWindowHeight, workArea)
	if h != 720 || y != 0 {
		t.Fatalf("clamped height/y = (%d, %d), want (720, 0)", h, y)
	}
	if w != 1200 || x != 83 {
		t.Fatalf("clamped width/x = (%d, %d), want (1200, 83)", w, x)
	}

	// Secondary monitor with non-zero origin and tight work area.
	small := application.Rect{X: 1920, Y: 30, Width: 600, Height: 400}
	w, h, x, y = fitWindowToWorkArea(1100, 680, minWindowWidth, minWindowHeight, small)
	if w != 600 || h != 400 || x != 1920 || y != 30 {
		t.Fatalf("small monitor bounds = (%d, %d, %d, %d), want (600, 400, 1920, 30)", w, h, x, y)
	}
}
