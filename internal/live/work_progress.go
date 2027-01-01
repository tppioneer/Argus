package live

import "encoding/json"

// WorkProgress belongs only to the read projection of BotBatches.
type WorkProgress struct {
	State, Comment                   string
	Comments, Confirmed, Unconfirmed int
}

func (s *Service) projectWorkProgress(bot string, batches []Batch) error {
	pending := map[string]*Batch{}
	for i := range batches {
		b := &batches[i]
		if b.Claim != "" && len(b.Tasks) == 1 && b.Tasks[0].Ticket != nil && b.Tasks[0].Ticket.Goal == "merge" {
			pending[b.Tasks[0].Ticket.ID] = b
		}
	}
	if len(pending) == 0 {
		return nil
	}
	// One query for the bot. Keep only the last round per ticket. A new
	// round must never inherit acknowledgements from the previous one.
	rows, err := s.db.Query(`WITH latest AS (
        SELECT a.ticket, max(a.rowid) AS last_id
        FROM bot_actions a JOIN bot_ownership o ON o.ticket=a.ticket
        WHERE o.bot=? GROUP BY a.ticket
    )
    SELECT a.ticket,a.state,a.data,coalesce(e.state,''),coalesce(e.data,'')
    FROM latest l JOIN bot_actions a ON a.rowid=l.last_id
    LEFT JOIN bot_effects e ON e.ticket=a.ticket AND e.receipt=a.id AND e.kind='reply'`, bot)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var ticket, state, action, status, raw string
		if err := rows.Scan(&ticket, &state, &action, &status, &raw); err != nil {
			return err
		}
		b := pending[ticket]
		if b == nil {
			continue
		}
		if b.WorkProgress == nil {
			var group []sourceEvent
			if json.Unmarshal([]byte(action), &group) != nil || len(group) == 0 {
				continue
			}
			b.WorkProgress = &WorkProgress{State: state, Comments: len(group), Comment: shortToolText(group[0].Summary, 150)}
		}
		if status == "" {
			continue
		}
		v := b.Tasks[0].Review
		var r replyWork
		if v == nil || json.Unmarshal([]byte(raw), &r) != nil || r.MR != v.MR || r.Commit != v.Commit || r.Commit == "" {
			continue
		}
		switch status {
		case "done":
			b.WorkProgress.Confirmed++
		case "review", "unknown":
			b.WorkProgress.Unconfirmed++
		}
	}
	return rows.Err()
}
