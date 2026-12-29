//go:build windows

package attention

import (
	"bytes"
	"context"
	"crypto/rand"
	"image"
	"image/color"
	"image/png"
	"strconv"
	"strings"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/services/notifications"
	"github.com/wailsapp/wails/v3/pkg/w32"
	"golang.org/x/image/font"
	"golang.org/x/image/font/basicfont"
	"golang.org/x/image/math/fixed"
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
			return
		}
		s.mu.Lock()
		id := s.targets[event.Response.ID]
		delete(s.targets, event.Response.ID)
		s.mu.Unlock()
		if id == "" {
			return
		}
		go func() {
			if w, ok := app.Window.GetByName("workbench"); ok {
				if w.IsMinimised() {
					w.UnMinimise()
				}
				w.Show()
				w.Focus()
				app.Event.Emit("argus:decision", id)
			}
		}()
	})
	application.InvokeSync(func() {
		if n.ServiceStartup(ctx, application.ServiceOptions{}) == nil {
			s.toast = n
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
		label := strconv.Itoa(count)
		if count > 99 {
			label = "99+"
		}
		mask := image.NewAlpha(image.Rect(0, 0, len(label)*7, 13))
		drawer := font.Drawer{Dst: mask, Src: image.White, Face: basicfont.Face7x13, Dot: fixed.P(0, 11)}
		drawer.DrawString(label)
		img := image.NewRGBA(image.Rect(0, 0, 64, 64))
		scale := 4
		if len(label) > 1 {
			scale = 3
		}
		if len(label) > 2 {
			scale = 2
		}
		for y := 0; y < 64; y++ {
			for x := 0; x < 64; x++ {
				r := (x-32)*(x-32) + (y-32)*(y-32)
				if r > 31*31 {
					continue
				}
				ink := color.RGBA{209, 36, 62, 255}
				u, v := x-(64-mask.Rect.Dx()*scale)/2, y-(64-mask.Rect.Dy()*scale)/2
				if r > 29*29 || u >= 0 && v >= 0 && (mask.AlphaAt(u/scale, v/scale).A > 0 || mask.AlphaAt((u-1)/scale, v/scale).A > 0) {
					ink = color.RGBA{255, 255, 255, 255}
				}
				img.SetRGBA(x, y, ink)
			}
		}
		var buf bytes.Buffer
		if e := png.Encode(&buf, img); e != nil {
			return e
		}
		h, e := w32.CreateSmallHIconFromImage(buf.Bytes())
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

func (s *Service) Pending(id, project, title string) {
	if s.toast == nil || id == "" {
		return
	}
	win, ok := application.Get().Window.GetByName("workbench")
	if !ok || (win.IsFocused() && !win.IsMinimised()) {
		return
	}
	token := rand.Text()
	s.mu.Lock()
	s.targets[token] = id
	s.mu.Unlock()
	if err := s.toast.SendNotification(notifications.NotificationOptions{ID: token, Title: "Argus · 有待确认项", Body: short(project) + " · " + short(title)}); err != nil {
		s.mu.Lock()
		delete(s.targets, token)
		s.mu.Unlock()
	}
}
