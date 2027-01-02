package live

import (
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
	turn, stage string
	settings    PredictionSettings
	cancel      context.CancelFunc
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
			a.clearPrediction()
			a.prediction = &composerPrediction{turn: turn, stage: habitStage(it.Text), settings: prefs.Prediction}
			return
		}
	}
}

func (a *session) clearPrediction() {
	if p := a.prediction; p != nil && p.cancel != nil {
		p.cancel()
	}
	a.prediction = nil
}

func (s *Service) PredictNext(sessionID, turnID string) string {
	s.mu.Lock()
	a := s.sessions[sessionID]
	if s.closed || s.broken || s.predicting || !a.canPredict() || s.projectRemoved(a.ProjectID) {
		s.mu.Unlock()
		return ""
	}
	p := a.prediction
	if p == nil || p.turn != turnID || p.cancel != nil {
		s.mu.Unlock()
		return ""
	}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	p.cancel = cancel
	prompt := s.predictionPrompt(a, p.stage)
	if prompt == "" {
		cancel()
		s.mu.Unlock()
		return ""
	}
	s.predicting = true
	s.wg.Add(1)
	info, l := a.Installation, a.link
	s.mu.Unlock()
	defer s.wg.Done()
	defer cancel()
	answer := s.runPrediction(ctx, p.settings, info, l, prompt)
	s.mu.Lock()
	defer s.mu.Unlock()
	s.predicting = false
	if ctx.Err() != nil || s.closed || s.broken || s.sessions[sessionID] != a || a.prediction != p || !a.canPredict() || s.projectRemoved(a.ProjectID) {
		return ""
	}
	text := strings.TrimSpace(answer)
	if text == "" || strings.EqualFold(text, "NO_PREDICTION") || utf8.RuneCountInString(text) > 160 || strings.IndexFunc(text, unicode.IsControl) >= 0 || strings.HasPrefix(text, "/") {
		return ""
	}
	return text
}

func (s *Service) CancelPrediction(sessionID, turnID string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if a := s.sessions[sessionID]; a != nil && a.prediction != nil && a.prediction.turn == turnID && a.prediction.cancel != nil {
		a.prediction.cancel()
	}
}
