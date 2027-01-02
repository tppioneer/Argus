package live

import (
	"argus.local/desktop/internal/agent"
	"argus.local/desktop/internal/performance"
	"encoding/json"
	"os"
	"testing"
	"time"
)

func TestComposerModelPreferencesAndQueue(t *testing.T) {
	root := t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	profile := ProductModels{SteerOnEnter: true, Pool: []string{"beta", "alpha"}, Efforts: map[string]string{"alpha": "low", "beta": "high"}}
	if err = s.SavePreferences(AgentPreferences{Prediction: PredictionSettings{true, "codex", "alpha", "local"}, Products: map[string]ProductModels{"codex": profile}}); err != nil {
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
	if !prefs.predictionEnabled() || !c.steerOnEnter || !a.Automatic || a.Model != "beta" {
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

// Use the same isolated CLI and loopback Responses fixture as Windows CI.
// The fixture suggests a follow-up only when the original reply is in context.
func TestCodexNativeComposerPrediction(t *testing.T) {
	s, project, _, _ := assistantFixture(t)
	defer Close(s)
	route := s.PredictionRoute("codex", "gpt-5.4")
	if route.Mode != "codex" {
		t.Fatal("Codex prediction support", route)
	}
	if err := s.SavePreferences(AgentPreferences{Prediction: PredictionSettings{true, "codex", "gpt-5.4", route.ID}}); err != nil {
		t.Fatal(err)
	}
	id, err := s.Dispatch(Command{
		ID: uid(), Action: "new", Agent: "codex", Program: os.Getenv("ARGUS_TEST_CODEX"),
		ProjectID: project, Directory: s.directory, Model: "gpt-5.4", Text: "检查支付回调的幂等处理。",
	})
	if err != nil {
		t.Fatal(err)
	}
	read := func() View {
		t.Helper()
		snap, err := s.WorkspaceChanges(-1, id)
		if err != nil || len(snap.Sessions) != 1 || snap.Sessions[0].ID != id {
			t.Fatal("read conversation", err)
		}
		return snap.Sessions[0]
	}
	before := read()
	for start := time.Now(); before.PredictionTurn == ""; before = read() {
		if time.Since(start) > 25*time.Second || before.State == "offline" {
			t.Fatal("waiting for prediction offer", before.State, before.Notice)
		}
		time.Sleep(50 * time.Millisecond)
	}
	var samples []performance.Prediction
	OnPrediction(s, func(p performance.Prediction) { samples = append(samples, p) })
	result := s.PredictNext(id, before.PredictionTurn)
	if result.Ticket == "" || result.Text != "请运行支付回调的单元测试。" {
		t.Fatalf("native suggestion = %q", result.Text)
	}
	if len(samples) != 1 || samples[0].Ticket != result.Ticket || samples[0].Outcome != "produced" || samples[0].Route != "codex_shared" || samples[0].Elapsed <= 0 || samples[0].Total == nil || *samples[0].Total != 14 {
		t.Fatalf("prediction statistics %s", encode(samples))
	}
	after := read()
	if after.Thread != before.Thread || after.State != "ready" || len(after.Messages) != 2 ||
		after.LatestReply != before.LatestReply || len(after.Queue) != 0 {
		t.Fatal("the prediction must leave the finished conversation unchanged")
	}
}
