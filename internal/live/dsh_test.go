package live

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"
)

func TestDshAnalysis(t *testing.T) {
	dir := os.Getenv("ARGUS_TEST_DSH_BIN")
	if dir == "" {
		t.Skip("set ARGUS_TEST_DSH_BIN to npm .bin")
	}
	root := t.TempDir()
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	frame, e := os.ReadFile("testdata/dsh.sse")
	if e != nil {
		t.Fatal(e)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Tools []any
			Model string
		}
		if json.NewDecoder(r.Body).Decode(&req) != nil || len(req.Tools) != 0 || req.Model != "deepseek-v4-flash" {
			t.Error("expected tool-free local analysis")
		}
		w.Header().Set("Content-Type", "text/event-stream")
		w.Write(append(frame, 10))
	}))
	defer server.Close()
	t.Setenv("DEEPSEEK_API_KEY", "local-only")
	t.Setenv("DEEPSEEK_BASE_URL", server.URL)
	s, e := open(root, []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	programs, e := s.ScanAgent("dsh", "", false)
	if e != nil || len(programs) == 0 || !programs[0].Usable() {
		t.Fatal("DSH discovery", e)
	}
	c := Command{Agent: "dsh", Program: programs[0].Path, Directory: s.directory, ProjectID: s.projects[0].ID, Text: "test"}
	var thread string
	for _, act := range []string{"new", "close", "resume", "send"} {
		c.Action = act
		c.ID = uid()
		id, e := s.Dispatch(c)
		if e != nil {
			t.Fatal(act, e)
		}
		c.Session = id
		if act == "close" || act == "resume" {
			continue
		}
		for end := time.Now().Add(35 * time.Second); ; {
			snap, _ := s.Snapshot()
			a := snap.Sessions[0]
			if a.State == "ready" && len(a.Messages) > 1 && a.Messages[len(a.Messages)-1].Text == "hello dsh" {
				if thread != "" && thread != a.Thread {
					t.Fatal("resumed another thread")
				}
				thread = a.Thread
				break
			}
			if a.Notice != "" || time.Now().After(end) {
				t.Fatal(act, a.State, a.Notice)
			}
			time.Sleep(100 * time.Millisecond)
		}
	}
	checkWorker(t, s, c)
}
