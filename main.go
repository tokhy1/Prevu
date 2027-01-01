package main

import (
	"embed"
	"errors"
	"log"
	"net/http"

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
		Width:          1200,
		Height:         800,
		MinWidth:       720,
		MinHeight:      480,
		URL:            "/",
		EnableFileDrop: true,
	})
	picker.app = app
	picker.window = window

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
