package live

import (
	"context"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const predictionPrompt = `Suggest one short message the user is likely to send next in this conversation.
Match their language and tone. Prefer a concrete next step grounded in the latest reply.
Do not continue the task, invoke tools, grant permissions, or invent a decision for the user.
Return just the user's message on one line without formatting. If there is no clear next step, return NO_PREDICTION.`

// A slot belongs to one live completion, never to imported or replayed history.
// Only the renderer knows if the user is still reading it with an empty draft.
type composerPrediction struct {
	turn   string
	cancel context.CancelFunc // non-nil once claimed, even after the request ends
}

func (a *session) canPredict() bool {
	return a != nil && a.link != nil && a.Installation.Agent == "codex" && a.Installation.Features.ComposerPredictions &&
		a.State == "ready" && a.Thread != "" && a.latestCompleted && a.ExecutionID == "" &&
		!a.restrictedContext() && a.TaskID == "" && a.BatchID == "" && a.BotOwner == "" &&
		!a.Archived && !a.Detached && !a.archiving && !a.checking && !a.PendingNative && !a.Paused &&
		len(a.Queue) == 0 && !a.waiting() && !a.shipping() && !a.unconfirmed()
}

// Called under Service.mu only after the native completion has been committed.
func (s *Service) offerPrediction(a *session, turn string) {
	if turn == "" || !a.canPredict() {
		return
	}
	prefs, err := s.preferences()
	profile := prefs.Products["codex"]
	if err == nil && profile.ComposerPredictions && !profile.Disconnected {
		a.link.prediction = &composerPrediction{turn: turn}
	}
}

func (a *session) clearPrediction() {
	if a.link == nil || a.link.prediction == nil {
		return
	}
	if stop := a.link.prediction.cancel; stop != nil {
		stop()
	}
	a.link.prediction = nil
}

// PredictNext issues one text-only sample, outside Dispatch and its turn timers.
// It cannot start a connection, change the parent thread or enqueue a message.
func (s *Service) PredictNext(sessionID, turnID string) string {
	s.mu.Lock()
	a := s.sessions[sessionID]
	if s.closed || s.broken || !a.canPredict() || s.projectRemoved(a.ProjectID) {
		s.mu.Unlock()
		return ""
	}
	l := a.link
	p := l.prediction
	if p == nil || p.turn != turnID || p.cancel != nil {
		s.mu.Unlock()
		return ""
	}
	ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
	p.cancel = cancel
	params := object{
		"threadId": a.Thread, "expectedTurnId": turnID, "prompt": predictionPrompt,
		"threadSource": "composer_predictions", "turnTrigger": "composer_predictions",
		"responsesapiClientMetadata": object{"generation_trigger": "composer_prediction"},
		"disableMcp":                 true, "interruptOnCancel": true,
	}
	if level := a.declaredEffort("low"); level != "" {
		params["effort"] = level
	}
	s.mu.Unlock()
	defer cancel()

	var sample struct{ SourceTurnID, Text string }
	if !l.query(ctx, "thread/sample", params, &sample) || sample.SourceTurnID != turnID {
		return ""
	}
	text := strings.TrimSpace(sample.Text)
	if text == "" || text == "NO_PREDICTION" || utf8.RuneCountInString(text) > 160 || strings.IndexFunc(text, unicode.IsControl) >= 0 {
		return ""
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || ctx.Err() != nil || s.sessions[sessionID] != a ||
		a.link != l || l.prediction != p || !a.canPredict() || s.projectRemoved(a.ProjectID) {
		return ""
	}
	return text
}

func (s *Service) CancelPrediction(sessionID, turnID string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if a := s.sessions[sessionID]; a != nil && a.link != nil && a.link.prediction != nil && a.link.prediction.turn == turnID {
		a.clearPrediction()
	}
}

// Best effort only. Never interrupt the user's turn or tear down the link.
func (l *link) cancelSample(id string) {
	q := &readQuery{id: uid(), method: "thread/sample/cancel", params: object{"requestId": id}}
	select {
	case l.probes <- q:
	case <-l.stopped:
	case <-time.After(time.Second):
	}
}
