package main

import (
	"embed"
	"errors"
	"log"
	"net/http"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"prevu/internal/documents"
	"prevu/internal/settings"
)

// The built frontend is embedded so the app runs offline from a single binary.
//
//go:embed all:frontend/dist
var assets embed.FS

func init() {
	// Registering events lets the binding generator emit their data shapes.
	application.RegisterEvent[documents.FileOpened]("file-opened")
	application.RegisterEvent[documents.FileChanged](documents.FileChangedEvent)
}

func main() {
	statePath, err := documents.DefaultStatePath()
	if err != nil {
		log.Fatal(err)
	}
	settingsPath, err := settings.DefaultSettingsPath()
	if err != nil {
		log.Fatal(err)
	}

	picker := &wailsPicker{}
	docs := documents.NewService(picker, statePath)
	prefs := settings.NewService(settingsPath)
	imageHandler := documents.NewImageHandler(docs)

	app := application.New(application.Options{
		Name:        "Prevu",
		Description: "A small, fast, read-only Markdown previewer",
		Services: []application.Service{
			application.NewServiceWithOptions(docs, application.ServiceOptions{
				MarshalError: documents.MarshalError,
			}),
			application.NewServiceWithOptions(prefs, application.ServiceOptions{
				MarshalError: settings.MarshalError,
			}),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
			Middleware: func(next http.Handler) http.Handler {
				return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					if r.URL.Path == documents.ImageRoute {
						imageHandler.ServeHTTP(w, r)
						return
					}
					next.ServeHTTP(w, r)
				})
			},
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	})

	documents.AttachFileChangedEmitter(docs, func(changed documents.FileChanged) {
		app.Event.Emit(documents.FileChangedEvent, changed)
	})

	window := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:          "Prevu",
		Width:          defaultWindowWidth,
		Height:         defaultWindowHeight,
		MinWidth:       minWindowWidth,
		MinHeight:      minWindowHeight,
		URL:            "/",
		EnableFileDrop: true,
	})
	picker.app = app
	picker.window = window

	var fitOnce sync.Once
	window.OnWindowEvent(events.Common.WindowShow, func(_ *application.WindowEvent) {
		fitOnce.Do(func() {
			ensureWindowVisible(app, window)
		})
	})

	// Drops are handled in Go: the frontend can never allow a path by itself.
	window.OnWindowEvent(events.Common.WindowFilesDropped, func(event *application.WindowEvent) {
		path, dropErr := documents.AcceptDrop(docs, event.Context().DroppedFiles())
		if dropErr != nil {
			app.Event.Emit("file-opened", documents.FileOpened{Error: documents.ErrorInfoFrom(dropErr)})
			return
		}
		app.Event.Emit("file-opened", documents.FileOpened{Path: path})
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}

const (
	defaultWindowWidth  = 1100
	defaultWindowHeight = 680
	minWindowWidth      = 640
	minWindowHeight     = 420
)

func ensureWindowVisible(app *application.App, window *application.WebviewWindow) {
	if window == nil {
		return
	}
	screen, err := window.GetScreen()
	if (err != nil || screen == nil) && app != nil {
		screen = app.Screen.GetPrimary()
	}
	if screen == nil || screen.WorkArea.Width <= 0 || screen.WorkArea.Height <= 0 {
		return
	}

	curW, curH := window.Size()
	curX, curY := window.Position()
	w, h, x, y := fitWindowToWorkArea(curW, curH, minWindowWidth, minWindowHeight, screen.WorkArea)
	if w != curW || h != curH {
		window.SetSize(w, h)
	}
	if curX < screen.WorkArea.X ||
		curY < screen.WorkArea.Y ||
		curX+w > screen.WorkArea.X+screen.WorkArea.Width ||
		curY+h > screen.WorkArea.Y+screen.WorkArea.Height {
		window.SetPosition(x, y)
	}
}

func fitWindowToWorkArea(desiredW, desiredH, minW, minH int, workArea application.Rect) (width, height, x, y int) {
	width = desiredW
	height = desiredH
	if width <= 0 {
		width = defaultWindowWidth
	}
	if height <= 0 {
		height = defaultWindowHeight
	}
	if workArea.Width <= 0 || workArea.Height <= 0 {
		return width, height, 0, 0
	}

	effectiveMinW := min(minW, workArea.Width)
	effectiveMinH := min(minH, workArea.Height)
	width = max(effectiveMinW, min(width, workArea.Width))
	height = max(effectiveMinH, min(height, workArea.Height))

	x = max(workArea.X, workArea.X+(workArea.Width-width)/2)
	y = max(workArea.Y, workArea.Y+(workArea.Height-height)/2)
	return width, height, x, y
}

// wailsPicker connects the document service to Wails' native dialogs.
type wailsPicker struct {
	app    *application.App
	window *application.WebviewWindow
}

func (p *wailsPicker) PickFile() (string, error) {
	if p.app == nil || p.window == nil {
		return "", errors.New("file dialog is not ready")
	}
	return p.app.Dialog.OpenFileWithOptions(&application.OpenFileDialogOptions{
		Title:          "Open Markdown file",
		ButtonText:     "Open",
		CanChooseFiles: true,
		Filters: []application.FileFilter{
			{DisplayName: "Markdown files (*.md, *.markdown)", Pattern: "*.md;*.markdown"},
		},
		Window: p.window,
	}).PromptForSingleSelection()
}

func (p *wailsPicker) PickFolder() (string, error) {
	if p.app == nil || p.window == nil {
		return "", errors.New("folder dialog is not ready")
	}
	return p.app.Dialog.OpenFileWithOptions(&application.OpenFileDialogOptions{
		Title:                "Open folder",
		ButtonText:           "Open",
		CanChooseFiles:       false,
		CanChooseDirectories: true,
		Window:               p.window,
	}).PromptForSingleSelection()
}
