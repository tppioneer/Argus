//go:build windows

// Argus V0.0.1 hosts the design fixtures in WebView2. Only the external
// browser and editor handoff is bound to the window.
package main

import (
	"embed"
	"io/fs"
	"log"

	"argus.local/desktop/internal/openwith"
	"argus.local/desktop/internal/webui"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// Build the frontend before Go. Include Vite's _-prefixed asset files.
//
//go:embed all:frontend/dist
var dist embed.FS

func main() {
	assets, err := fs.Sub(dist, "frontend/dist")
	if err != nil {
		log.Fatal(err)
	}
	app := application.New(application.Options{
		Name:        "Argus",
		Description: "Argus Windows UI · V0.0.1",
		Services:    []application.Service{application.NewService(&openwith.Service{})},
		Assets: application.AssetOptions{
			Handler: webui.Handler(assets, application.BundledAssetFileServer(assets)),
		},
	})

	// WorkArea is in logical pixels and becomes available after the platform
	// starts. Keep the title bar reachable on laptops and high-DPI screens.
	app.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) {
		width, height := 1340, 836
		if screen := app.Screen.GetPrimary(); screen != nil {
			width = min(width, screen.WorkArea.Width)
			height = min(height, screen.WorkArea.Height)
		}
		app.Window.NewWithOptions(application.WebviewWindowOptions{
			Name: "main", Title: "Argus", URL: "/",
			Frameless: true, InitialPosition: application.WindowCentered,
			Width: width, Height: height,
			MinWidth: min(width, 1000), MinHeight: min(height, 600),
		})
	})
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
