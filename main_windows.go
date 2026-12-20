//go:build windows

package main

import (
	"embed"
	"io/fs"
	"log"

	"argus.local/desktop/internal/storage"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// Only Vite's production bundle is embedded, never the test or contract outputs.
//
//go:embed all:frontend/web
var bundle embed.FS

var windowsOptions application.WindowsOptions

func main() {
	assets, err := fs.Sub(bundle, "frontend/web")
	if err != nil {
		log.Fatal(err)
	}
	db, err := storage.Open()
	if err != nil {
		log.Fatal(err)
	}
	app := application.New(application.Options{
		Windows:        windowsOptions,
		Name:           "Argus",
		Description:    "Argus Windows · Mock",
		SingleInstance: &application.SingleInstanceOptions{UniqueID: "com.tppioneer.argus.windows"},
		Services:       []application.Service{application.NewService(db.Bindings())},
		Assets:         application.AssetOptions{Handler: application.BundledAssetFileServer(assets)},
		OnShutdown: func() {
			if err := db.Close(); err != nil {
				log.Print(err)
			}
		},
	})
	app.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) {
		w, h := 1340, 836
		if screen := app.Screen.GetPrimary(); screen != nil {
			w = min(w, screen.WorkArea.Width)
			h = min(h, screen.WorkArea.Height)
		}
		app.Window.NewWithOptions(application.WebviewWindowOptions{
			Name: "workbench", Title: "Argus", URL: "/", Frameless: true,
			InitialPosition: application.WindowCentered,
			Width:           w, Height: h, MinWidth: min(1000, w), MinHeight: min(600, h),
		})
	})
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
