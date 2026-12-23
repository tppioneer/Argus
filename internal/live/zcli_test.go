package live

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestZCodeCLI(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_ZCODE")
	if exe == "" {
		t.Skip("requires independent ZCode CLI")
	}
	root := t.TempDir()
	t.Setenv("HOME", root)
	t.Setenv("USERPROFILE", root)
	t.Setenv("PATH", filepath.Dir(exe)+string(os.PathListSeparator)+os.Getenv("PATH"))
	t.Setenv("HTTP_PROXY", "http://127.0.0.1:1")
	t.Setenv("HTTPS_PROXY", "http://127.0.0.1:1")
	t.Setenv("NO_PROXY", "127.0.0.1,localhost")
	received := make(chan string, 12)
	var stopping atomic.Bool
	arrived := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var q struct {
			Tools    []any
			Model    string
			Messages json.RawMessage
		}
		if json.NewDecoder(r.Body).Decode(&q) != nil || q.Model != "tiny" && q.Model != "small" {
			t.Error("expected the local model")
		}
		if bytes.Contains(q.Messages, []byte("follow-up")) && !bytes.Contains(q.Messages, []byte("local reply")) {
			t.Error("expected earlier ZCode context")
		}
		received <- "local/" + q.Model
		t.Log(r.URL.Path, q.Model, len(q.Tools))
		if len(q.Tools) != 0 {
			t.Error("unexpected tools")
		}
		w.Header().Set("Content-Type", "text/event-stream")
		if stopping.Swap(false) {
			close(arrived)
			select {
			case <-r.Context().Done():
			case <-time.After(25 * time.Second):
			}
			return
		}
		fmt.Fprintf(w, `data: {"id":"mock","object":"chat.completion.chunk","model":"%s","created":12345,"choices":[{"index":0,"delta":{"role":"assistant","content":"local reply"},"finish_reason":"stop"}],"usage":{"prompt_tokens":4,"completion_tokens":2,"total_tokens":6}}`+"\n", q.Model)
		fmt.Fprint(w, "\n"+"data: [DONE]\n\n")
	}))
	defer server.Close()
	path := filepath.Join(root, ".argus", "zcode", ".zcode", "v2", "provider_config.json")
	if e := os.MkdirAll(filepath.Dir(path), 0700); e != nil {
		t.Fatal(e)
	}
	config, err := os.ReadFile("testdata/zcode-provider.json")
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(path, []byte(strings.ReplaceAll(string(config), "http://127.0.0.1:19765", server.URL)), 0600); err != nil {
		t.Fatal(err)
	}
	s, e := open(root, []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	info, e := s.InspectAgent("zcode", exe, false)
	if e != nil || !info.Features.Text {
		t.Fatal(e, info.Version, info.Protocol, info.Reason)
	}
	t.Log(info.Version, info.Protocol, info.DefaultModel)
	c := Command{Agent: "zcode", Program: exe, Directory: s.directory, ProjectID: s.projects[0].ID, Text: "hello"}
	if !info.Features.ModelSwitch || !slices.Contains(info.Models, "local/small") {
		t.Fatal("ZCode catalog", info.Models)
	}
	if e = s.SavePreferences(AgentPreferences{Products: map[string]ProductModels{"zcode": {Pool: []string{"local/tiny", "local/small"}}}}); e != nil {
		t.Fatal(e)
	}
	c.Model = "local/tiny"
	var thread string
	for _, step := range []struct{ act, choice, want string }{
		{"new", "", "local/tiny"}, {"close", "", ""}, {"resume", "", ""},
		{"send", "local/small", "local/small"}, {"send", "auto", "local/tiny"}, {"send", "", "local/small"},
	} {
		act := step.act
		if step.choice != "" {
			if e = s.SetSessionModel(c.Session, step.choice); e != nil {
				t.Fatal(e)
			}
			c.Text = "follow-up"
			c.Model = ""
		}
		c.ID = uid()
		c.Action = act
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
			if a.State == "ready" && len(a.Messages) > 1 && a.Messages[len(a.Messages)-1].Text == "local reply" {
				if a.Thread == "" || thread != "" && a.Thread != thread {
					t.Fatal("session")
				}
				if actual := <-received; actual != step.want || a.Model != actual || a.Messages[len(a.Messages)-1].Model != actual || a.Messages[1].Model != "local/tiny" {
					t.Fatal("ZCode model", step.want, actual, a.Model)
				}
				thread = a.Thread
				t.Log("session", act, a.NativeCursor)
				break
			}
			if a.Notice != "" || time.Now().After(end) {
				t.Fatal(act, a.State, a.Notice, a.NativeCursor)
			}
			time.Sleep(80 * time.Millisecond)
		}
	}
	stopping.Store(true)
	c.ID = uid()
	c.Text = "cancel this turn"
	if _, e = s.Dispatch(c); e != nil {
		t.Fatal(e)
	}
	select {
	case <-arrived:
	case <-time.After(25 * time.Second):
		t.Fatal("await model")
	}
	snap, _ := s.Snapshot()
	if _, e = s.Dispatch(Command{ID: uid(), Action: "stop", Program: exe, Agent: c.Agent, Session: c.Session, Directory: s.directory, ProjectID: c.ProjectID, Turn: snap.Sessions[0].Turn}); e != nil {
		t.Fatal(e)
	}
	for end := time.Now().Add(15 * time.Second); ; {
		snap, _ = s.Snapshot()
		v := snap.Sessions[0]
		if v.State == "ready" && v.Notice == "已确认停止" {
			break
		}
		if time.Now().After(end) {
			t.Fatal(v.State, v.Notice)
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Log("native stop confirmed")
	checkWorker(t, s, c)
}
