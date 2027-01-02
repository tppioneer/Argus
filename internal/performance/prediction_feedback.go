package performance

import "time"

type predictionFeedback struct{ ticket, event string }

// PredictionFeedback accepts only a transient ticket and a fixed event.
// Like sampling, this never waits for a disk write or a free queue slot.
func (s *Service) PredictionFeedback(ticket, event string) {
	if ticket == "" || len(ticket) > 64 {
		return
	}
	switch event {
	case "shown", "tab", "escape", "sent_original", "sent_edited", "manual_exact", "manual_normalized":
	default:
		return
	}
	select {
	case s.requests <- request{feedback: &predictionFeedback{ticket, event}, at: time.Now().UTC()}:
	default:
	}
}

type predictionReceipt struct {
	ticket, route         string
	at                    time.Time
	shown, tab, dismissed bool
}

// Owned by the diagnostics goroutine. Never persist tickets or accept the
// date or route from the WebView.
type predictionWindow struct {
	recent [64]predictionReceipt
	next   int
}

func (w *predictionWindow) record(dir logs, r request) error {
	if p := r.prediction; p != nil {
		err := dir.updatePrediction(r.at, p.Route, func(s *predictionStats) { s.add(*p) })
		if err == nil && p.Outcome == "produced" && p.Ticket != "" {
			w.recent[w.next] = predictionReceipt{ticket: p.Ticket, route: p.Route, at: r.at}
			w.next = (w.next + 1) % len(w.recent)
		}
		return err
	}
	f := r.feedback
	for i, prev := range w.recent {
		if prev.ticket != f.ticket || r.at.Sub(prev.at) > 30*time.Minute {
			continue
		}
		// A send or Tab also proves display if callbacks arrive out of order.
		next := prev
		next.shown = true
		switch f.event {
		case "tab", "sent_original", "sent_edited":
			next.tab = true
		case "escape":
			next.dismissed = true
		}
		final := f.event != "shown" && f.event != "tab" && f.event != "escape"
		if next.tab && next.dismissed || !final && next == prev {
			return nil
		}
		err := dir.updatePrediction(prev.at, prev.route, func(s *predictionStats) {
			if !prev.shown {
				s.Shown++
			}
			if !prev.tab && next.tab {
				s.TabAccepted++
			}
			if !prev.dismissed && next.dismissed {
				s.Dismissed++
			}
			switch f.event {
			case "sent_original":
				s.SentOriginal++
			case "sent_edited":
				s.SentEdited++
			case "manual_exact":
				s.ManualExact++
			case "manual_normalized":
				s.ManualNormalized++
			}
		})
		if err == nil {
			if final {
				next = predictionReceipt{}
			}
			w.recent[i] = next
		}
		return err
	}
	return nil
}
