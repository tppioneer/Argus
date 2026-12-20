package webui

import (
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"testing/fstest"
)

func TestHTMLHost(t *testing.T) {
	const page = `<!doctype html><html><head><script type="module" src="./entry.js"></script></head><body>会话</body></html>`
	assets := fstest.MapFS{
		"index.html":          {Data: []byte(page)},
		"sessions/index.html": {Data: []byte(page)},
		"history.html":        {Data: []byte(page)},
		"broken.html":         {Data: []byte("<html>no head</html>")},
	}
	next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	handler := Handler(assets, next)
	for _, tc := range []struct {
		path string
		code int
	}{
		{"/", 200}, {"/index.html", 200}, {"/sessions/", 200},
		{"/history.html?project=core", 200},
		{"/wails/runtime.js", 204}, {"/assets/font.woff2", 204},
		{"/../index.html", 404}, {"/missing.html", 404}, {"/broken.html", 500},
	} {
		t.Run(tc.path, func(t *testing.T) {
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tc.path, nil))
			if rec.Code != tc.code {
				t.Fatalf("status = %d, want %d", rec.Code, tc.code)
			}
			if tc.code == http.StatusOK {
				expected := strings.Replace(page, "<head>", "<head>"+hostScripts, 1)
				if rec.Body.String() != expected || !strings.HasPrefix(rec.Header().Get("Content-Type"), "text/html") {
					t.Fatalf("unexpected HTML response: %s", rec.Body)
				}
			}
		})
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodHead, "/", nil))
	if rec.Code != http.StatusOK || rec.Body.Len() != 0 {
		t.Fatalf("unexpected HEAD response: %v", rec)
	}
}

// The Windows build passes the absolute path of the actual Vite output.
// This test also runs on a Linux CI runner without WebView2 installed.
func TestBuiltEntries(t *testing.T) {
	dist := os.Getenv("ARGUS_UI_DIST")
	if dist == "" {
		t.Skip("set ARGUS_UI_DIST to the absolute frontend/dist path for integration checks")
	}
	assets := os.DirFS(dist)
	if _, err := fs.Stat(assets, "index.html"); err != nil {
		t.Fatal(err)
	}
	handler := Handler(assets, http.NotFoundHandler())
	count := 0
	err := fs.WalkDir(assets, ".", func(name string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() || !strings.HasSuffix(name, ".html") {
			return nil
		}
		count++
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/"+name, nil))
		body := rec.Body.String()
		if rec.Code != http.StatusOK || strings.Count(body, "/wails/runtime.js") != 1 ||
			!strings.Contains(body, "<head>"+hostScripts) {
			t.Errorf("%s: expected one runtime module at the beginning of <head>", name)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("checked %d HTML entries", count)
}
