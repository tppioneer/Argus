// Package webui adapts the same Vite output to the Windows webview.
package webui

import (
	"bytes"
	"io/fs"
	"net/http"
	"path"
	"strings"
	"time"
)

const hostScripts = `<script>document.documentElement.dataset.host='wails'</script><script type="module" src="/wails/runtime.js"></script>`

// Handler prepends the runtime before any frontend bundle on every HTML
// entry. Leave JS, fonts, images and the Wails runtime to the asset server.
func Handler(assets fs.FS, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(r.URL.Path, "/")
		if strings.HasSuffix(r.URL.Path, "/") {
			name += "index.html"
		}
		if path.Ext(name) != ".html" {
			next.ServeHTTP(w, r)
			return
		}
		if !fs.ValidPath(name) {
			http.NotFound(w, r)
			return
		}
		body, err := fs.ReadFile(assets, name)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		page, err := inject(body)
		if err != nil {
			http.Error(w, "Argus needs an HTML head", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(page))
	})
}

func inject(html []byte) ([]byte, error) {
	head := []byte("<head>")
	if !bytes.Contains(html, head) {
		return nil, fs.ErrInvalid
	}
	return bytes.Replace(html, head, []byte("<head>"+hostScripts), 1), nil
}
