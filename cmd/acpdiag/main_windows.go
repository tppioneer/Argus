package main

import (
	"embed"
	"io/fs"
	"log/slog"
	"os"

	"argus.local/desktop/internal/acpdiag"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed ui/*
var files embed.FS

var windowsOptions application.WindowsOptions

func main() {
	ui, err := fs.Sub(files, "ui")
	if err != nil {
		os.Exit(1)
	}
	panel := &acpdiag.Window{}
	app := application.New(application.Options{
		Windows:     windowsOptions,
		Name:        "Argus ACP Diagnostics",
		Description: "独立 ACP 接入诊断",
		Logger:      slog.New(slog.DiscardHandler),
		Services:    []application.Service{application.NewService(panel)},
		Assets:      application.AssetOptions{Handler: application.BundledAssetFileServer(ui)},
		OnShutdown:  func() { acpdiag.Shutdown(panel) },
	})
	app.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) {
		app.Window.NewWithOptions(application.WebviewWindowOptions{Name: "acp-diagnostics", Title: "Argus · ACP 接入诊断", URL: "/", InitialPosition: application.WindowCentered, Width: 990, Height: 755, MinWidth: 720, MinHeight: 555})
	})
	if app.Run() != nil {
		os.Exit(1)
	}
}
