package live

import (
	"argus.local/desktop/internal/agent"
	"encoding/json"
	"testing"
)

func TestComposerModelPreferencesAndQueue(t *testing.T) {
	root := t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	profile := ProductModels{SteerOnEnter: true, Pool: []string{"beta", "alpha"}, Efforts: map[string]string{"alpha": "low", "beta": "high"}}
	if err = s.SavePreferences(AgentPreferences{Products: map[string]ProductModels{"codex": profile}}); err != nil {
		t.Fatal(err)
	}
	Close(s)
	s, err = open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	prefs, err := s.Preferences()
	if err != nil {
		t.Fatal(err)
	}
	c := Command{Action: "new", Agent: "codex", Model: "auto"}
	c.capturePreferences(prefs.Products[c.Agent])
	a := newSession()
	a.Installation = agent.Installation{Agent: "codex", Models: []string{"alpha", "beta"}, Features: agent.Features{Effort: true, Steer: true}, Reasoning: map[string][]string{"alpha": {"low"}, "beta": {"high"}}}
	if err = s.allocate(a, c.Model, a.Installation, false); err != nil {
		t.Fatal(err)
	}
	if !c.steerOnEnter || !a.Automatic || a.Model != "beta" {
		t.Fatal("composer preferences", a.Model)
	}
	a.ProjectID, err = s.UseDefaultProject()
	if err != nil {
		t.Fatal(err)
	}
	a.ID, a.Directory, a.Program, a.State = uid(), s.directory, "codex", "running"
	a.SteerOnEnter = c.steerOnEnter
	s.sessions[a.ID] = a
	dispatch := func(cmd Command) {
		t.Helper()
		cmd.Agent, cmd.Session, cmd.ProjectID = "codex", a.ID, a.ProjectID
		cmd.Directory, cmd.Program = a.Directory, a.Program
		if _, err := s.Dispatch(cmd); err != nil {
			t.Fatal(cmd.Action, err)
		}
	}
	first, second := uid(), uid()
	dispatch(Command{ID: first, Action: "enqueue", Text: "检查登录"})
	dispatch(Command{ID: second, Action: "enqueue", Text: "整理检查结果"})
	execution := a.Queue[0].ExecutionID
	dispatch(Command{ID: uid(), Action: "editQueued", Target: first, Text: "检查登录回调"})
	dispatch(Command{ID: uid(), Action: "moveQueued", Target: first, Destination: second})
	var raw string
	if err = s.db.QueryRow("SELECT data FROM live_sessions WHERE id=?", a.ID).Scan(&raw); err != nil {
		t.Fatal(err)
	}
	var saved Session
	if err = json.Unmarshal([]byte(raw), &saved); err != nil {
		t.Fatal(err)
	}
	next := saved.Queue[1]
	if !saved.SteerOnEnter || next.Text != "检查登录回调" || next.ExecutionID != execution || a.start(next).params["effort"] != "high" {
		t.Fatal("queued turn", next)
	}
}
