//go:build windows

package attention

import (
	"bytes"
	"context"
	"crypto/rand"
	"image/png"
	"runtime"
	"strings"
	"sync"
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/services/notifications"
	"github.com/wailsapp/wails/v3/pkg/w32"
)

// Optional OS integrations must never block startup or affect the inbox.
type Service struct {
	badge   *w32.ITaskbarList3
	toast   *notifications.NotificationService
	mu      sync.Mutex
	targets map[string]string
}

func New() *Service { return &Service{targets: map[string]string{}} }

func Start(s *Service, app *application.App) {
	ctx := context.Background()
	application.InvokeSync(func() { s.badge, _ = w32.NewTaskbarList3() })
	n := notifications.New()
	n.OnNotificationResponse(func(event notifications.NotificationResult) {
		if event.Error != nil {
			diagnostic("click_error", "system", false, false)
			return
		}
		s.mu.Lock()
		id := s.targets[event.Response.ID]
		delete(s.targets, event.Response.ID)
		s.mu.Unlock()
		if id == "" {
			diagnostic("click_expired", "system", false, false)
			return
		}
		go func() {
			if w, ok := app.Window.GetByName("workbench"); ok {
				if w.IsMinimised() {
					w.UnMinimise()
				}
				w.Show()
				w.Focus()
				diagnostic("click_dispatched", "system", w.IsFocused(), w.IsMinimised())
				app.Event.Emit("argus:decision", id)
			} else {
				diagnostic("click_no_window", "system", false, false)
			}
		}()
	})
	application.InvokeSync(func() {
		if n.ServiceStartup(ctx, application.ServiceOptions{}) == nil {
			s.toast = n
			diagnostic("initialized", "system", false, false)
		} else {
			diagnostic("initialization_failed", "system", false, false)
		}
	})
}

func (s *Service) ServiceShutdown() error {
	if s.badge != nil {
		s.badge.Release()
	}
	if s.toast != nil {
		_ = s.toast.ServiceShutdown()
	}
	return nil
}

// Target the workbench HWND even when another application is active.
func (s *Service) Badge(count int) error {
	if s.badge == nil {
		return nil
	}
	return application.InvokeSyncWithError(func() error {
		win, ok := application.Get().Window.GetByName("workbench")
		if !ok {
			return nil
		}
		hwnd := uintptr(win.NativeWindow())
		if hwnd == 0 {
			return nil
		}
		if count <= 0 {
			return s.badge.SetOverlayIcon(hwnd, 0, nil)
		}
		size := w32.GetSystemMetrics(w32.SM_CXSMICON)
		if w32.HasGetDpiForWindowFunc() && w32.HasGetSystemMetricsForDpiFunc() {
			if dpi := w32.GetDpiForWindow(hwnd); dpi > 0 {
				size = w32.GetSystemMetricsForDpi(w32.SM_CXSMICON, dpi)
			}
		}
		size = max(16, size)
		img, err := badgeImage(count, size)
		if err != nil {
			return err
		}
		var buf bytes.Buffer
		if e := png.Encode(&buf, img); e != nil {
			return e
		}
		data := buf.Bytes()
		// Do not let USER32 resample our glyphs to the primary monitor's DPI.
		h, e := w32.CreateIconFromResourceEx(uintptr(unsafe.Pointer(&data[0])), uint32(len(data)), true, 0x00030000, size, size, w32.LR_DEFAULTSIZE)
		runtime.KeepAlive(data)
		if e != nil {
			return e
		}
		defer w32.DestroyIcon(h)
		return s.badge.SetOverlayIcon(hwnd, h, nil)
	})
}

func short(value string) string {
	r := []rune(strings.Join(strings.Fields(value), " "))
	if len(r) > 22 {
		return string(r[:21]) + "…"
	}
	return string(r)
}

// Pending is called only on the first sighting of a pending decision.
func (s *Service) Pending(id, project, title, kind string, restored, foreground bool) {
	win, ok := application.Get().Window.GetByName("workbench")
	if !ok {
		diagnostic("skip_no_window", kind, false, false)
		return
	}
	focused, minimized := win.IsFocused(), win.IsMinimised()
	record := func(event string) { diagnostic(event, kind, focused, minimized) }
	switch {
	case restored:
		record("skip_restored")
	case id == "":
		record("skip_invalid")
	case foreground:
		record("skip_webview_focused")
	case focused && !minimized:
		record("skip_window_focused")
	case s.toast == nil:
		record("service_unavailable")
	default:
		token := rand.Text()
		s.mu.Lock()
		s.targets[token] = id
		s.mu.Unlock()
		if err := s.toast.SendNotification(notifications.NotificationOptions{ID: token, Title: "Argus · 有待确认项", Body: short(project) + " · " + short(title)}); err != nil {
			s.mu.Lock()
			delete(s.targets, token)
			s.mu.Unlock()
			record("send_failed")
		} else {
			record("submitted_banner_unknown")
		}
	}
}

// Located acknowledges actual selection in the inbox, not just window focus.
func (s *Service) Located(found bool) {
	event := "click_stale"
	if found {
		event = "click_located"
	}
	w, ok := application.Get().Window.GetByName("workbench")
	diagnostic(event, "system", ok && w.IsFocused(), ok && w.IsMinimised())
}
