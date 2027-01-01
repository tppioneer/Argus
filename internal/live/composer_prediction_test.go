package live

import (
	"testing"
	"time"
)

func TestComposerPrediction(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	project := useDefaultProject(t, s)
	if err = s.SavePreferences(AgentPreferences{Products: map[string]ProductModels{"codex": {ComposerPredictions: true}}}); err != nil {
		t.Fatal(err)
	}

	a := newSession()
	a.ID, a.ProjectID, a.Thread, a.Turn, a.ExecutionID = uid(), project.ID, uid(), uid(), uid()
	a.State, a.Installation.Agent, a.Model = "running", "codex", "chat"
	a.Installation.Features.ComposerPredictions = true
	setLevels(&a.Installation, a.Model, []string{"low", "medium"})
	a.link = &link{probes: make(chan *readQuery), cancel: func() {}}
	a.put(Item{ID: uid(), Turn: a.Turn, Role: "user", State: "recorded", Text: "检查登录回调"})
	source := a.Turn
	reply := nativeItem{ID: uid(), Type: "agentMessage", Text: "已检查登录回调，尚未运行测试。"}
	s.mu.Lock()
	s.sessions[a.ID], s.order = a, []string{a.ID}
	a.notify("turn/completed", event{Turn: turn{ID: source, Status: "completed", Items: []nativeItem{reply}}})
	s.offerPrediction(a, source)
	s.mu.Unlock()

	before, err := s.WorkspaceChanges(-1, a.ID)
	if err != nil || len(before.Sessions) != 1 || before.Sessions[0].PredictionTurn != source {
		t.Fatal("prediction source", err)
	}
	done := make(chan string, 1)
	go func() { done <- s.PredictNext(a.ID, source) }()
	const suggestion = "帮我运行登录回调测试"
	select {
	case q := <-a.link.probes:
		if q.method != "thread/sample" || q.params["expectedTurnId"] != source || q.params["threadId"] != a.Thread ||
			q.params["prompt"] != predictionPrompt || q.params["effort"] != "low" || q.params["threadSource"] != "composer_predictions" {
			t.Error("sample request")
		}
		q.response <- frame{Result: encode(object{"sourceTurnId": source, "responseId": uid(), "text": suggestion})}
	case <-time.After(5 * time.Second):
		t.Fatal("waiting for sample request")
	}
	if got := <-done; got != suggestion {
		t.Fatal("sample result", got)
	}
	after, err := s.WorkspaceChanges(-1, a.ID)
	if err != nil || string(encode(after)) != string(encode(before)) {
		t.Fatal("expected unchanged conversation", err)
	}
}
