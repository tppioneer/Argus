package live

import (
	"argus.local/desktop/internal/performance"
	"context"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

type PredictionSettings struct {
	Enabled             bool
	Agent, Model, Route string
}

func (p AgentPreferences) predictionEnabled() bool {
	v := p.Prediction
	profile := p.Products[v.Agent]
	return v.Enabled && validBotModel(v.Model) && v.Route != "" && !profile.Disconnected && !slices.Contains(profile.Disabled, v.Model)
}

// Created only after a new committed reply. Never reconstructed on restore.
type composerPrediction struct {
	turn, stage  string
	settings     PredictionSettings
	cancel       context.CancelFunc
	cancelReason string
}

func (a *session) canPredict() bool {
	return a != nil && a.State == "ready" && a.latestCompleted && a.ExecutionID == "" &&
		!a.restrictedContext() && a.coordinator == nil && a.TaskID == "" && a.BatchID == "" && a.BotOwner == "" &&
		!a.Removed && !a.Archived && !a.Detached && !a.archiving && !a.checking && !a.PendingNative && !a.Paused &&
		len(a.Queue) == 0 && !a.waiting() && !a.shipping() && !a.unconfirmed()
}

func (s *Service) offerPrediction(a *session, turn string) {
	if turn == "" || !a.canPredict() {
		return
	}
	prefs, err := s.preferences()
	if err != nil || !prefs.predictionEnabled() {
		return
	}
	for i := len(a.Items) - 1; i >= 0; i-- {
		it := a.Items[i]
		if it.Turn == turn && it.Role == "assistant" && it.State == "complete" {
			a.clearPrediction("new_turn")
			a.prediction = &composerPrediction{turn: turn, stage: habitStage(it.Text), settings: prefs.Prediction}
			return
		}
	}
}

// Protected by Service.mu. A subsequent teardown cannot replace the first cause.
func (p *composerPrediction) stop(reason string) {
	if p != nil && p.cancel != nil && p.cancelReason == "" {
		p.cancelReason = reason
		p.cancel()
	}
}

func (a *session) clearPrediction(reason string) {
	a.prediction.stop(reason)
	a.prediction = nil
}

// Only the caller owns this sample. Transports report usage independently
// from the final disposition (a canceled or discarded reply may cost tokens).
type predictionAttempt struct {
	performance.Prediction
	replied bool
}

func (m *predictionAttempt) usage(u *ThreadUsage) {
	if u != nil {
		m.Input, m.Output, m.Total = u.InputTokens, u.OutputTokens, u.TotalTokens
	}
}

// The ticket correlates anonymous local counters, never a session or its contents.
type PredictionResult struct {
	Text, Ticket string
}

func (s *Service) PredictNext(sessionID, turnID string) PredictionResult {
	s.mu.Lock()
	a := s.sessions[sessionID]
	if s.closed || s.broken || s.predicting || !a.canPredict() || s.projectRemoved(a.ProjectID) {
		s.mu.Unlock()
		return PredictionResult{}
	}
	p := a.prediction
	if p == nil || p.turn != turnID || p.cancel != nil {
		s.mu.Unlock()
		return PredictionResult{}
	}
	started := time.Now()
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	p.cancel = cancel
	prompt := s.predictionPrompt(a, p.stage)
	if prompt == "" {
		cancel()
		s.mu.Unlock()
		return PredictionResult{}
	}
	s.predicting = true
	s.wg.Add(1)
	info, l, record := a.Installation, a.link, s.onPrediction
	s.mu.Unlock()
	defer s.wg.Done()
	defer cancel()
	var m predictionAttempt
	m.Route, m.Outcome = "unresolved", "unavailable"
	answer := s.runPrediction(ctx, p.settings, info, l, prompt, &m)
	text := strings.TrimSpace(answer)
	s.mu.Lock()
	s.predicting = false
	switch {
	case ctx.Err() == context.DeadlineExceeded:
		m.Outcome = "timeout"
	case ctx.Err() != nil:
		m.Outcome = "canceled"
		m.CancelReason = p.cancelReason
	case s.closed || s.broken || s.sessions[sessionID] != a || a.prediction != p || !a.canPredict() || s.projectRemoved(a.ProjectID):
		m.Outcome = "stale"
	case !m.replied: // Keep transport failure or unavailable route.
	case text == "" || strings.EqualFold(text, "NO_PREDICTION"):
		m.Outcome = "abstained"
	case utf8.RuneCountInString(text) > 160 || strings.IndexFunc(text, unicode.IsControl) >= 0 || strings.HasPrefix(text, "/"):
		m.Outcome = "invalid"
	default:
		m.Outcome = "produced"
		m.Ticket = uid()
	}
	s.mu.Unlock()
	if record != nil {
		m.Elapsed = time.Since(started)
		record(m.Prediction)
	}
	if m.Outcome != "produced" {
		return PredictionResult{}
	}
	return PredictionResult{Text: text, Ticket: m.Ticket}
}

func (s *Service) CancelPrediction(sessionID, turnID, reason string) {
	switch reason {
	case "draft_changed", "composition", "escape", "editor_closed", "context_changed":
	default:
		reason = "unknown"
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if a := s.sessions[sessionID]; a != nil && a.prediction != nil && a.prediction.turn == turnID {
		a.prediction.stop(reason)
	}
}
