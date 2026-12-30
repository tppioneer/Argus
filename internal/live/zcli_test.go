package live

import (
	"argus.local/desktop/internal/agent"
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
	checkZRuntime(t, exe, false)
}
func TestZCodeDesktop(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_ZCODE_DESKTOP")
	if exe == "" {
		t.Skip("requires ZCode desktop runtime")
	}
	checkZRuntime(t, exe, true)
}
func checkZRuntime(t *testing.T, exe string, desktop bool) {
	root := t.TempDir()
	t.Setenv("ZCODE_DATA_BASE_DIR", root)
	t.Setenv("HOME", root)
	t.Setenv("USERPROFILE", root)
	t.Setenv("PATH", filepath.Dir(exe)+string(os.PathListSeparator)+os.Getenv("PATH"))
	t.Setenv("HTTP_PROXY", "http://127.0.0.1:1")
	t.Setenv("HTTPS_PROXY", "http://127.0.0.1:1")
	t.Setenv("NO_PROXY", "127.0.0.1,localhost")
	received := make(chan [2]string, 12)
	var stopping, stream atomic.Bool
	releaseStream := make(chan struct{})
	arrived := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var q struct {
			Tools    []any
			Model    string
			Messages json.RawMessage
			Effort   string `json:"reasoning_effort"`
		}
		if json.NewDecoder(r.Body).Decode(&q) != nil || q.Model != "tiny" && q.Model != "small" {
			t.Error("expected the local model")
		}
		if bytes.Contains(q.Messages, []byte("follow-up")) && !bytes.Contains(q.Messages, []byte("local reply")) {
			t.Error("expected earlier ZCode context")
		}
		received <- [2]string{"local/" + q.Model, q.Effort}
		t.Log(r.URL.Path, q.Model, len(q.Tools))
		if len(q.Tools) == 0 {
			t.Error("expected native ZCode tools")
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
		if stream.Swap(false) {
			fmt.Fprintf(w, `data: {"id":"mock","object":"chat.completion.chunk","model":"%s","created":12345,"choices":[{"index":0,"delta":{"role":"assistant","content":"first "},"finish_reason":null}]}`+"\n\n", q.Model)
			w.(http.Flusher).Flush()
			select {
			case <-releaseStream:
			case <-r.Context().Done():
				return
			case <-time.After(20 * time.Second):
				return
			}
		}
		fmt.Fprintf(w, `data: {"id":"mock","object":"chat.completion.chunk","model":"%s","created":12345,"choices":[{"index":0,"delta":{"role":"assistant","content":"local reply"},"finish_reason":"stop"}],"usage":{"prompt_tokens":4,"completion_tokens":2,"total_tokens":6}}`+"\n", q.Model)
		fmt.Fprint(w, "\n"+"data: [DONE]\n\n")
	}))
	defer server.Close()
	path := filepath.Join(root, ".zcode", "v2", "provider_config.json")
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
	if desktop {
		programs := s.DiscoverAgents()
		if !slices.ContainsFunc(programs, func(i agent.Installation) bool { return i.Agent == "zcode" && i.Path == exe }) {
			t.Fatal("desktop discovery")
		}
	}
	info, e := s.InspectAgent("zcode", exe, false)
	if e != nil || !info.Features.Text {
		t.Fatal(e, info.Version, info.Protocol, info.Reason)
	}
	t.Log(info.Version, info.Protocol, info.DefaultModel)
	c := Command{Agent: "zcode", Program: exe, Directory: s.directory, ProjectID: useDefaultProject(t, s).ID, Text: "hello"}
	if !info.Features.ModelSwitch || !slices.Contains(info.Models, "local/small") {
		t.Fatal("ZCode catalog", info.Models)
	}
	if e = s.SavePreferences(AgentPreferences{Products: map[string]ProductModels{"zcode": {Pool: []string{"local/tiny", "local/small"}}}}); e != nil {
		t.Fatal(e)
	}
	c.Model = "local/tiny"
	c.Effort, c.EffortModel = "disabled", c.Model
	if !slices.Contains(info.Reasoning[c.Model], c.Effort) {
		t.Fatal("ZCode reasoning options", info.Reasoning)
	}
	var thread string
	for _, step := range []struct{ act, choice, want string }{
		{"new", "", "local/tiny"}, {"close", "", ""}, {"resume", "", ""},
		{"send", "local/small", "local/small"}, {"send", "auto", "local/tiny"}, {"send", "", "local/small"},
	} {
		act := step.act
		if act == "new" {
			c.Access = "yolo"
		} else {
			c.Access = ""
		}
		if step.choice != "" && step.choice != "auto" {
			snap, _ := s.Snapshot()
			if e = s.SetSessionAccess(c.Session, snap.Sessions[0].Seq, "guarded"); e != nil {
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
		c.ID = uid()
		c.Action = act
		var id string
		if desktop && act == "send" {
			receipt := s.ResumeAndSend(c)
			if receipt.Problem != "" {
				t.Fatal(act, receipt.Problem)
			}
			id = receipt.ID
		} else {
			id, e = s.Dispatch(c)
			if e != nil {
				t.Fatal(act, e)
			}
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
				got := <-received
				if got[1] != "none" || a.Context == nil || a.Context.Used != 6 || a.Context.Capacity != 64000 {
					t.Fatal("ZCode effort and context", got, a.Context)
				}
				if actual := got[0]; actual != step.want || a.Model != actual || a.Messages[len(a.Messages)-1].Model != actual || a.Messages[1].Model != "local/tiny" {
					t.Fatal("ZCode model", step.want, actual, a.Model)
				}
				wantAccess := "guarded"
				if act == "new" {
					wantAccess = "yolo"
				}
				if a.Access == nil || a.Access.Native != wantAccess {
					t.Fatal("session access", a.Access, wantAccess)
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
	if desktop {
		stream.Store(true)
		c.ID = uid()
		c.Text = "stream this"
		if _, e = s.Dispatch(c); e != nil {
			t.Fatal(e)
		}
		queued := false
		for end := time.Now().Add(45 * time.Second); ; {
			snap, _ := s.Snapshot()
			v := snap.Sessions[0]
			last := v.Messages[len(v.Messages)-1]
			if !queued && last.State == "streaming" && strings.TrimSpace(last.Text) == "first" {
				if _, e = s.Dispatch(Command{ID: uid(), Action: "enqueue", Session: c.Session, ProjectID: c.ProjectID, Agent: c.Agent, Directory: c.Directory, Program: exe, Text: "queued follow-up"}); e != nil {
					t.Fatal(e)
				}
				queued = true
				close(releaseStream)
			}
			if queued && v.State == "ready" && v.Thread == thread && last.Text == "local reply" && len(v.Queue) == 0 {
				break
			}
			if time.Now().After(end) || v.Notice != "" {
				t.Fatal("stream and queue", v.State, last.State, v.Notice)
			}
			time.Sleep(40 * time.Millisecond)
		}
		t.Log("received first delta before releasing response, queued turn completed")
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
	if desktop {
		rows, err := zHistory(t.Context(), info, nil, "")
		if err != nil || len(rows) != 1 || rows[0].thread != thread || rows[0].project.Directory != s.directory {
			t.Fatal("personal history", len(rows), err)
		}
		rows, err = zHistory(t.Context(), info, s.projects, thread)
		if err != nil || len(rows) != 1 || len(rows[0].items) < 12 {
			t.Fatal("readback", err)
		}
		t.Log("desktop readback", len(rows[0].items), rows[0].model)
		checkZLinked(t, thread)
	}
}

// A separate Argus profile sees the existing ZCode database as external.
// Exercise the same indexed, offline send path as the Windows composer.
func checkZLinked(t *testing.T, thread string) {
	t.Helper()
	root := t.TempDir()
	peer, err := open(root, []string{})
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if peer != nil {
			Close(peer)
		}
	}()
	preview, err := peer.DiscoverSync(DiscoverRequest{Agents: []string{"zcode"}})
	if err != nil || len(preview.Projects) != 1 || len(preview.Projects[0].Sources) != 1 {
		t.Fatal("ZCode project discovery", err)
	}
	pid, err := peer.ApplySync(ApplyRequest{Scan: preview.Scan, Auto: true, Tokens: []string{preview.Projects[0].Sources[0].Token}})
	if err != nil {
		t.Fatal(err)
	}
	state, err := peer.SubscriptionState()
	if err != nil || len(state.Rows) != 1 {
		t.Fatal("ZCode index", err)
	}
	checkTitleSync(t, peer, state.Rows[0].ID, true, "桌面联调")
	id, err := peer.OpenIndexed(state.Rows[0].ID)
	if err != nil {
		t.Fatal(err)
	}
	Close(peer)
	peer, err = open(root, []string{})
	if err != nil {
		t.Fatal(err)
	}
	if err = peer.RefreshNative(id); err != nil {
		t.Fatal("refresh after reopening", err)
	}
	snapshot, err := peer.Snapshot()
	if err != nil || len(snapshot.Sessions) != 1 {
		t.Fatal("linked conversation", err)
	}
	before := snapshot.Sessions[0]
	if before.Title != "桌面联调" {
		t.Fatal("reopened title", before.Title)
	}
	if !before.Imported || before.State != "offline" || before.Thread != thread || before.ProjectID != pid {
		t.Fatal("restored binding")
	}
	receipt := peer.ResumeAndSend(Command{ID: uid(), Action: "send", ObservedSeq: before.Seq, Session: id, ProjectID: pid, Directory: before.Directory, Agent: "zcode", Program: before.Program, Text: "linked follow-up"})
	if receipt.ID != id {
		t.Fatal("linked send", receipt.Problem)
	}
	for end := time.Now().Add(35 * time.Second); ; {
		snapshot, err = peer.Snapshot()
		if err != nil || len(snapshot.Sessions) != 1 {
			t.Fatal("readback", err)
		}
		v := snapshot.Sessions[0]
		if v.State == "ready" {
			visible := dialogue(v.Messages)
			if v.Thread != thread || len(visible) != len(dialogue(before.Messages))+2 || visible[len(visible)-1].Text != "local reply" {
				t.Fatal("linked turn", v.Notice)
			}
			t.Log("indexed thread reopened, refreshed and continued", len(visible))
			return
		}
		if time.Now().After(end) {
			t.Fatal(v.State, v.Notice)
		}
		time.Sleep(60 * time.Millisecond)
	}
}
