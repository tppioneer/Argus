package live

import "encoding/json"

type BotCounts struct {
	Work                                                        string
	Conversations, Used, Done, Running, Pending, Queued, Failed int
	Active                                                      bool
}

func (s *Service) takesSlot(t Task) bool {
	return t.reviewing() || t.State == "running" && inUse(s.sessions[t.SessionID])
}

// One projection for all cards, independent of conversation links, attempts
// and shared per-batch Active counts. No receipt projection or chat creation.
func (s *Service) BotCounts() (map[string]*BotCounts, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	out := map[string]*BotCounts{}
	rows, err := s.db.Query(`SELECT b.id,count(c.id),coalesce(p.state,'') FROM project_bots b LEFT JOIN bot_policies p ON p.bot=b.id
 LEFT JOIN bot_conversations c ON b.id=c.bot AND c.removed=0
 WHERE coalesce(json_extract(b.data,'$.Removed'),0)=0 GROUP BY b.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var c BotCounts
		if err = rows.Scan(&id, &c.Conversations, &c.Work); err != nil {
			return nil, err
		}
		out[id] = &c
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	rows, err = s.db.Query("SELECT b.bot,b.data FROM bot_batches b JOIN project_bots p ON p.id=b.bot WHERE coalesce(json_extract(p.data,'$.Removed'),0)=0 ORDER BY b.rowid DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	seen := map[[2]string]bool{}
	for rows.Next() {
		var id string
		var data []byte
		var b struct {
			State string
			Tasks []Task
		}
		if rows.Scan(&id, &data) != nil || json.Unmarshal(data, &b) != nil {
			return nil, unavailable
		}
		c := out[id]
		if c == nil {
			c = &BotCounts{}
			out[id] = c
		}
		active := b.State == "running" || b.State == "paused"
		c.Active = c.Active || active
		for _, t := range b.Tasks {
			key := [2]string{id, t.ID}
			if seen[key] {
				continue
			}
			seen[key] = true
			a := s.sessions[t.SessionID]
			if active && s.takesSlot(t) {
				c.Used++
			}
			switch {
			case t.Handoff != nil && t.Handoff.Stage == "review":
				c.Pending++
			case t.verdict() == "missing" || t.verdict() == "decision":
				c.Pending++
			case t.Goal != nil && t.hasReceipt() && t.verdict() == "":
				c.Pending++
			case t.reviewing() || t.awaitingGoal():
				c.Running++
			case t.State == "running" && a != nil && a.waiting():
				c.Pending++
			case t.State == "running" && a != nil && a.State == "waiting_model":
				c.Queued++
			case t.State == "running" || t.State == "checking":
				c.Running++
			case t.State == "ready" && b.State == "running":
				c.Queued++
			case t.State == "interrupted" || t.State == "failed" || t.State == "unavailable" || t.State == "unconfirmed":
				c.Failed++
			case t.Ticket != nil && t.Ticket.State == "open" && t.Ticket.Waiting != "":
				c.Pending++
			case t.ResultID != "" && (t.State == "analyzed" || t.State == "verified" || t.State == "scoped"):
				c.Done++
			default:
				c.Pending++
			}
		}
	}
	return out, rows.Err()
}
