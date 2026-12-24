package live

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

// Opt-in bridge for the isolated, loopback-only CLI rehearsal. The driver
// creates turn one outside Argus and independently reads back turn two.
func TestNativeHandoff(t *testing.T) {
	root := os.Getenv("ARGUS_HANDOFF_FIXTURE")
	if root == "" {
		t.Skip("requires temporary external CLI fixture")
	}
	agentID, path, thread := os.Getenv("ARGUS_FIXTURE_AGENT"), os.Getenv("ARGUS_FIXTURE_PROGRAM"), os.Getenv("ARGUS_FIXTURE_THREAD")
	s, err := open(filepath.Join(root, "argus"), []string{path})
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	p, err := s.register(filepath.Join(root, "project"))
	if err != nil {
		t.Fatal(err)
	}
	if agentID != "codex" {
		s.book.paths[agentID] = path
		s.DiscoverAgents()
	}
	if agentID == "codex" {
		if err = s.SavePreferences(AgentPreferences{Index: true}); err != nil {
			t.Fatal(err)
		}
		if n, e := s.ImportHistory(p.ID); e != nil || n != 1 {
			t.Fatal(n, e)
		}
	}
	if agentID == "opencode-acp" {
		s.prepareProvider = func(root string) {
			dir := filepath.Join(root, "config", "opencode")
			if e := os.MkdirAll(dir, 0700); e != nil {
				t.Error(e)
			}
			if e := os.WriteFile(filepath.Join(dir, "opencode.json"), []byte(os.Getenv("OPENCODE_CONFIG_CONTENT")), 0600); e != nil {
				t.Error(e)
			}
		}
	}
	candidates, err := s.DiscoverNative(agentID, path, p.ID)
	if err != nil || len(candidates) != 1 {
		t.Fatal("discover", err, len(candidates))
	}
	preview, err := s.DiscoverSync(DiscoverRequest{Agents: []string{agentID}})
	if err != nil || len(preview.Projects) != 1 || preview.Projects[0].ID != p.ID {
		t.Fatal("discover project", err, preview)
	}
	apply := ApplyRequest{Scan: preview.Scan, Auto: true}
	for _, src := range preview.Projects[0].Sources {
		apply.Tokens = append(apply.Tokens, src.Token)
	}
	if pid, e := s.ApplySync(apply); e != nil || pid != p.ID {
		t.Fatal("subscribe", pid, e)
	}
	state, err := s.SubscriptionState()
	if err != nil || len(state.Rows) != 1 {
		t.Fatal("session index", err, state)
	}
	id, err := s.OpenIndexed(state.Rows[0].ID)
	if err != nil {
		t.Fatal("open indexed", err)
	}
	a := s.sessions[id]
	t.Log("linked", a.Coverage)
	if a.Thread != thread || len(s.sessions) != 1 || a.Coverage == "full" && len(dialogue(a.Items)) != 2 {
		t.Fatal("initial history", a.Thread, len(a.Items))
	}
	want := os.Getenv("ARGUS_FIXTURE_MODEL")
	if want != "" {
		if err = s.SetSessionModel(id, want); err != nil {
			t.Fatal("select native model", err)
		}
	}
	_, err = s.Dispatch(Command{ID: uid(), Action: "send", Session: id, ProjectID: p.ID, Directory: p.Directory, Agent: agentID, Program: path, Text: "followUP8812"})
	if err != nil {
		t.Fatal("send", err)
	}
	deadline := time.Now().Add(time.Minute)
	for {
		snap, e := s.Snapshot()
		if e != nil {
			t.Fatal(e)
		}
		v := snap.Sessions[0]
		if v.State == "ready" && v.ExecutionID == "" {
			t.Log("receipt", v.Notice, len(v.Messages), v.Model)
			if want != "" && (v.Model != want || v.Messages[len(v.Messages)-1].Model != want) {
				t.Fatal("expected native model", want)
			}
			if v.Thread != thread || len(dialogue(v.Messages)) < 2 || v.Messages[len(v.Messages)-1].Role != "assistant" {
				t.Fatal("receipt incomplete")
			}
			break
		}
		if v.State == "offline" || time.Now().After(deadline) {
			t.Fatal(v.State, v.Notice)
		}
		time.Sleep(100 * time.Millisecond)
	}
	if _, err = s.Dispatch(Command{Action: "close", ID: uid(), Session: id, Program: path, Directory: p.Directory, ProjectID: p.ID, Agent: agentID}); err != nil {
		t.Fatal(err)
	}
	time.Sleep(time.Second)
	n := len(a.Items)
	if err = s.RefreshNative(id); err != nil || len(a.Items) != n || want != "" && a.Model != want {
		t.Fatal("refresh", err, n, len(a.Items))
	}
}
