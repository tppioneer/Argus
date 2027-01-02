package live

import "argus.local/desktop/internal/performance"

// PerformanceActivity never waits for a conversation or reads message content.
func PerformanceActivity(s *Service) *performance.Activity {
	if s == nil || !s.mu.TryLock() {
		return nil
	}
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil
	}
	var load performance.Activity
	bots := map[string]bool{}
	for _, a := range s.sessions {
		if a.Archived || a.Removed || a.Cleaned {
			continue
		}
		running := a.ExecutionID != "" || a.State == "running"
		if running || a.link != nil || len(a.Queue) > 0 || a.PendingNative {
			load.ActiveSessions++
		}
		load.Queued += len(a.Queue)
		if running {
			load.Running++
			if a.BotOwner != "" {
				bots[a.BotOwner] = true
			}
			if a.coordinator != nil && a.coordinator.bot != "" {
				bots[a.coordinator.bot] = true
			}
		}
	}
	load.Bots = len(bots)
	for _, h := range s.helpers {
		if h.run != nil || h.reviewing {
			load.Assistants++
		}
	}
	return &load
}

type predictionRecorder func(performance.Prediction)

// OnPrediction connects the live workspace to local diagnostics only.
func OnPrediction(s *Service, record func(performance.Prediction)) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.onPrediction = record
}
