//go:build windows

package main

import (
	"argus.local/desktop/internal/attention"
	"argus.local/desktop/internal/live"
	"argus.local/desktop/internal/performance"
	"argus.local/desktop/internal/storage"
	"embed"
	"io/fs"
	"log"
	"os"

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
	db := openProfile("本地工作区", storage.Open)
	if db == nil {
		os.Exit(1)
	}
	codex := openProfile("本机会话", func() (*live.Service, error) {
		return live.OpenWithStatus(func() (string, error) {
			return application.Get().Dialog.OpenFile().CanChooseFiles(false).CanChooseDirectories(true).SetTitle("选择本地项目目录").PromptForSingleSelection()
		})
	})
	live.ConfigurePrograms(codex, func(id string) (string, error) {
		if id == "zcode" {
			return application.Get().Dialog.OpenFile().SetTitle("选择 ZCode 桌面版或独立包").AddFilter("ZCode", "ZCode.exe;zcode.mjs").PromptForSingleSelection()
		}
		filter := "*.exe;*.mjs;*.cmd;*.ps1;*.bat"
		if id == "codex" {
			filter = "codex.exe;codex-x86_64-pc-windows-msvc.exe;codex.cmd;codex.ps1;codex.bat"
		}
		return application.Get().Dialog.OpenFile().SetTitle("选择可信的独立 CLI").AddFilter("CLI", filter).PromptForSingleSelection()
	})
	live.ConfigureExport(codex, func() (string, error) {
		return application.Get().Dialog.SaveFile().SetFilename("results.md").AddFilter("Markdown", "*.md").PromptForSingleSelection()
	})
	diagnostics := performance.New(func() *performance.Activity { return live.PerformanceActivity(codex) }, func() (string, error) {
		return application.Get().Dialog.SaveFile().SetFilename("Argus-performance.zip").AddFilter("ZIP", "*.zip").PromptForSingleSelection()
	})
	live.OnPrediction(codex, func(p performance.Prediction) { performance.RecordPrediction(diagnostics, p) })
	alerts := attention.New()
	app := application.New(application.Options{
		Windows:        windowsOptions,
		Name:           "Argus",
		Description:    "Argus",
		SingleInstance: &application.SingleInstanceOptions{UniqueID: "com.tppioneer.argus.windows"},
		Services:       []application.Service{application.NewService(db.Bindings()), application.NewService(codex), application.NewService(alerts), application.NewService(diagnostics)},
		Assets:         application.AssetOptions{Handler: application.BundledAssetFileServer(assets)},
		OnShutdown: func() {
			live.Close(codex) // Finish canceled predictions before stopping the statistics writer.
			performance.Stop(diagnostics)
			if err := db.Close(); err != nil {
				log.Print(err)
			}
		},
	})
	app.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) {
		live.OnProjectAssistantChanged(codex, func(id string) { app.Event.Emit("argus:assistant", id) })
		live.OnChanges(codex, func() { app.Event.Emit("argus:live") })
		live.OnSendStage(codex, func(command, stage string) {
			app.Event.Emit("argus:send-stage", map[string]string{"command": command, "stage": stage})
		})
		attention.Start(alerts, app)
		openMainWindow(app, db, diagnostics)
	})
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
