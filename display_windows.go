package main

import (
	"log"
	"sync"

	"argus.local/desktop/internal/performance"
	"argus.local/desktop/internal/storage"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

func openMainWindow(app *application.App, db *storage.Service, diagnostics *performance.Service) {
	d, err := db.Bindings().LoadDisplay()
	if err != nil {
		log.Print("Cannot load display settings")
	}
	p, err := db.WindowPosition()
	if err != nil {
		log.Print("Cannot load previous window position")
	}
	opts := application.WebviewWindowOptions{
		EnableFileDrop: true, Name: "workbench", Title: "Argus", URL: "/", Frameless: true,
		InitialPosition: application.WindowCentered, Width: 1340, Height: 836,
	}
	restore := d.Open == "last" && p.Width > 0 && p.Height > 0
	screen := app.Screen.GetPrimary()
	if restore {
		opts.Width, opts.Height = max(1000, p.Width), max(600, p.Height)
		if original := app.Screen.GetByID(p.Screen); original != nil {
			screen = original
			opts.InitialPosition = application.WindowXY
		}
	} else if d.Open == "fixed" {
		opts.Width, opts.Height = d.Width, d.Height
	}
	// Wails 3.1 applies StartState before its final screen positioning.
	// Establish the normal placement first, before Windows saves the restore rect.
	maximise := d.Open == "max" || (restore && p.Maximised)
	opts.Hidden = maximise
	if screen != nil {
		opts.Screen = screen
		area := screen.WorkArea
		opts.Width, opts.Height = min(opts.Width, area.Width), min(opts.Height, area.Height)
		if opts.InitialPosition == application.WindowXY {
			opts.X, opts.Y = max(0, min(p.X, area.Width-opts.Width)), max(0, min(p.Y, area.Height-opts.Height))
		} else {
			opts.X, opts.Y = (area.Width-opts.Width)/2, (area.Height-opts.Height)/2
		}
		p.Screen = screen.ID
	}
	opts.MinWidth, opts.MinHeight = min(1000, opts.Width), min(600, opts.Height)
	p.X, p.Y, p.Width, p.Height = opts.X, opts.Y, opts.Width, opts.Height
	p.Maximised = maximise
	win := app.Window.NewWithOptions(opts)
	performance.Start(diagnostics, uintptr(win.NativeWindow()), func(serial uint32, detail bool) {
		app.Event.Emit("argus:performance", map[string]any{"serial": serial, "detail": detail})
	})
	// ApplicationStarted runs after the window manager is active. NewWithOptions
	// completes native placement synchronously. Correct any rounding from creation
	// on a monitor with a different DPI while the window is still normal.
	if screen != nil {
		normal := application.Rect{X: screen.WorkArea.X + opts.X, Y: screen.WorkArea.Y + opts.Y, Width: opts.Width, Height: opts.Height}
		if win.Bounds() != normal && !win.IsMaximised() {
			win.SetBounds(normal)
		}
	}
	if maximise {
		win.Maximise()
		// Show also enables WebView2 visibility when navigation completes.
		win.Show()
	}
	// WebView visibility does not always track the native window on minimise.
	for _, event := range []events.WindowEventType{events.Common.WindowMinimise, events.Common.WindowUnMinimise, events.Common.WindowRestore, events.Common.WindowMaximise} {
		win.OnWindowEvent(event, func(*application.WindowEvent) { app.Event.Emit("argus:minimised", win.IsMinimised()) })
	}
	// Retain the last normal bounds when maximising. Do not write SQLite for every
	// movement. The closing hook runs before Wails destroys the native window.
	var mu sync.Mutex
	record := func(_ *application.WindowEvent) {
		if win.IsMinimised() || win.IsFullscreen() {
			return
		}
		maximised := win.IsMaximised()
		current, err := win.GetScreen()
		if err != nil || current == nil {
			return
		}
		bounds := win.Bounds()
		mu.Lock()
		defer mu.Unlock()
		p.Maximised = maximised
		p.Screen = current.ID
		if !maximised && bounds.Width > 0 && bounds.Height > 0 {
			p.X, p.Y = bounds.X-current.WorkArea.X, bounds.Y-current.WorkArea.Y
			p.Width, p.Height = bounds.Width, bounds.Height
		}
	}
	for _, event := range []events.WindowEventType{events.Common.WindowDidMove, events.Common.WindowDidResize, events.Common.WindowMaximise, events.Common.WindowRestore} {
		win.OnWindowEvent(event, record)
	}
	win.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		// Wails on Windows posts WM_QUIT directly when the last window is
		// unregistered. Flush while the WebView and window still exist.
		performance.Stop(diagnostics)
		record(e)
		mu.Lock()
		last := p
		mu.Unlock()
		if err := db.SaveWindowPosition(last); err != nil {
			log.Print("Cannot save window position")
		}
	})
}
