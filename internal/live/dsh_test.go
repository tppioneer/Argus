package live

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

func TestDshAnalysis(t *testing.T) {
	dir := os.Getenv("ARGUS_TEST_DSH_BIN")
	if dir == "" {
		t.Skip("set ARGUS_TEST_DSH_BIN to npm .bin")
	}
	root := t.TempDir()
	t.Setenv("DSH_HOME", filepath.Join(root, "profile"))
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	frame, e := os.ReadFile("testdata/dsh.sse")
	if e != nil {
		t.Fatal(e)
	}
	received := make(chan [2]string, 12)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Tools    []any
			Model    string
			Messages json.RawMessage
			Output   struct{ Effort string } `json:"output_config"`
		}
		if json.NewDecoder(r.Body).Decode(&req) != nil || len(req.Tools) == 0 || !slices.Contains([]string{"deepseek-v4-flash", "deepseek-flash", "deepseek-v4-pro"}, req.Model) {
			t.Error("expected native DSH tool catalog")
		}
		w.Header().Set("Content-Type", "text/event-stream")
		if bytes.Contains(req.Messages, []byte("follow-up")) && !bytes.Contains(req.Messages, []byte("hello dsh")) {
			t.Error("expected earlier assistant context")
		}
		received <- [2]string{req.Model, req.Output.Effort}
		w.Write(append(bytes.ReplaceAll(frame, []byte("deepseek-v4-flash"), []byte(req.Model)), 10))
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
	c := Command{Agent: "dsh", Program: programs[0].Path, Directory: s.directory, ProjectID: useDefaultProject(t, s).ID, Text: "test"}
	if !programs[0].Features.ModelSwitch || !slices.Contains(programs[0].Models, "deepseek-v4-pro") {
		t.Fatal("DSH ACP catalog", programs[0].Models)
	}
	pool := []string{"deepseek-flash", "deepseek-v4-pro"}
	if e = s.SavePreferences(AgentPreferences{Products: map[string]ProductModels{"dsh": {Pool: pool}}}); e != nil {
		t.Fatal(e)
	}
	var thread string
	c.Model = "deepseek-v4-flash"
	if !slices.Contains(programs[0].Reasoning[c.Model], "low") {
		t.Fatal("DSH effort catalog")
	}
	c.Effort, c.EffortModel = "low", c.Model
	for _, step := range []struct{ act, choice, want string }{
		{"new", "", "deepseek-v4-flash"}, {"close", "", ""}, {"resume", "", ""},
		{"send", "deepseek-v4-pro", "deepseek-v4-pro"}, {"send", "auto", "deepseek-flash"}, {"send", "", "deepseek-v4-pro"},
	} {
		act := step.act
		if act == "new" {
			c.Access = "danger-full-access"
		} else {
			c.Access = ""
		}
		if step.choice != "" && step.choice != "auto" {
			snap, _ := s.Snapshot()
			if e = s.SetSessionAccess(c.Session, snap.Sessions[0].Seq, "workspace-write"); e != nil {
				t.Fatal(e)
			}
		}
		if step.choice != "" {
			if e = s.SetSessionModel(c.Session, step.choice); e != nil {
				t.Fatal(e)
			}
			c.EffortModel = step.choice
			c.Text = "follow-up"
			c.Model = ""
		}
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
				got := <-received
				if got[1] != "low" {
					t.Fatal("DSH effort", got)
				}
				if actual := got[0]; actual != step.want || a.Model != actual || a.Messages[len(a.Messages)-1].Model != actual || a.Messages[1].Model != "deepseek-v4-flash" {
					t.Fatal("DSH model", step.want, actual, a.Model)
				}
				if a.Context == nil || a.Context.Capacity == 0 {
					t.Fatal("DSH context")
				}
				t.Log("DSH request and reply", a.Model, a.Automatic)
				wantAccess := "workspace-write"
				if act == "new" {
					wantAccess = "danger-full-access"
				}
				if a.Access == nil || a.Access.Native != wantAccess {
					t.Fatal("session access", a.Access, wantAccess)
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
