package live

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"time"
)

type workFact struct {
	Resource, Version, Summary, Proof, Action, Mode, MR, Head, Branch, Target, Comment string
}

func checkTools() map[string]object {
	str := object{"type": "string"}
	item := object{"type": "object", "properties": object{"resource": str, "version": str, "summary": str, "proof": str, "action": object{"type": "string", "enum": []string{"seen", "claim", "published", "review", "merged", "closed"}}, "mode": object{"type": "string", "enum": []string{"read", "verify", "mr"}}, "mr": str, "head": str, "branch": str, "target": str, "comment": str}, "required": []string{"resource", "version", "proof", "summary", "action"}, "additionalProperties": false}
	return map[string]object{"finish_check": tool("finish_check", "Commit one complete scan, only after all pages. Copy exact resource ID and version from the same evidence record. For a claim choose the least mode instructed. For published/review/merged/closed supply exact mr URL, head SHA, branch, target, and comment ID for review.", object{"items": object{"type": "array", "items": item}, "complete": object{"type": "boolean"}}, "items", "complete")}
}
func (m *coordinator) checkCall(name string, raw json.RawMessage) (object, error) {
	s, c := m.host, m.check
	s.mu.Lock()
	a := s.sessions[m.run]
	live := !s.closed && !s.broken && a != nil && a.coordinator == m && a.ExecutionID != "" && c.current(s.db)
	s.mu.Unlock()
	if !live {
		return nil, stale
	}
	if name == "finish_check" {
		var x struct {
			Complete bool
			Items    []workFact
		}
		if json.Unmarshal(raw, &x) != nil || !x.Complete || x.Items == nil || len(x.Items) > 500 || len(c.Proofs) == 0 {
			return nil, stale
		}
		for _, v := range x.Items {
			if v.Resource == "" || v.Version == "" || len(v.Resource) > 220 || len(v.Version) > 200 || len(v.Summary) > 3000 || !slices.Contains([]string{"seen", "claim", "published", "review", "merged", "closed"}, v.Action) || !matchesRecord(c.Proofs[v.Proof], v) {
				return nil, stale
			}
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || !c.current(s.db) {
			return nil, stale
		}
		n, e := c.finish(s.db, x.Items)
		if e != nil {
			return nil, e
		}
		s.wake()
		return object{"status": "recorded", "changes": n}, nil
	}
	r, ok := m.routes[name]
	if !ok || len(c.Proofs) >= 96 || sourcesForBot(m.owner)[r.grant.Server].Source != r.grant.Source {
		return nil, stale
	}
	var result object
	if r.peer.call("tools/call", object{"name": r.grant.Name, "arguments": raw}, &result) != nil || result["isError"] == true {
		return nil, unavailable
	}
	data := result["structuredContent"]
	if data == nil {
		var blocks []struct{ Text string }
		if json.Unmarshal(encode(result["content"]), &blocks) != nil || len(blocks) != 1 || json.Unmarshal([]byte(blocks[0].Text), &data) != nil {
			return nil, unavailable
		}
	}
	if data == nil || len(encode(data)) > 512000 {
		return nil, unavailable
	}
	ref := digest(encode([]any{c.ID, r.grant, raw, data}))
	c.Proofs[ref] = data
	return object{"proof": ref, "data": data}, nil
}

// Proofs belong to this turn only. Never match fields across sibling rows.
func matchesRecord(x any, v workFact) bool {
	switch a := x.(type) {
	case []any:
		for _, child := range a {
			if matchesRecord(child, v) {
				return true
			}
		}
	case map[string]any:
		fields := map[string]bool{}
		for _, child := range a {
			switch child.(type) {
			case []any, map[string]any:
				if matchesRecord(child, v) {
					return true
				}
			case string, float64, json.Number:
				fields[fmt.Sprint(child)] = true
			}
		}
		if !fields[v.Resource] || !fields[v.Version] {
			return false
		}
		if v.Action == "published" || v.Action == "closed" || v.Action == "review" || v.Action == "merged" {
			for _, part := range []string{v.MR, v.Head, v.Branch, v.Target} {
				if part == "" || !fields[part] {
					return false
				}
			}
			if v.Action == "published" {
				return a["mr"] == v.MR || a["url"] == v.MR || a["web_url"] == v.MR
			}
			if v.Action == "closed" {
				return a["state"] == "closed" || a["status"] == "closed"
			}
			if v.Action == "merged" {
				return a["merged"] == true || a["state"] == "merged" || a["status"] == "merged"
			}
			return fields[v.Comment] && v.Comment != ""
		}
		return true
	}
	return false
}

func (c *workCheck) finish(db *sql.DB, items []workFact) (int, error) {
	tx, e := db.Begin()
	if e != nil {
		return 0, e
	}
	defer tx.Rollback()
	if !c.current(tx) {
		return 0, stale
	}
	n := 0
	for _, v := range items {
		var known bool
		if e = tx.QueryRow("SELECT EXISTS(SELECT 1 FROM bot_seen WHERE scope=? AND resource=?)", c.memory(), v.Resource).Scan(&known); e != nil {
			return 0, e
		}
		res, e := tx.Exec("INSERT OR IGNORE INTO bot_seen VALUES(?,?,?,?)", c.memory(), v.Resource, v.Version, v.Proof)
		if e != nil {
			return 0, e
		}
		if count, _ := res.RowsAffected(); count == 0 || c.Baseline {
			continue
		}
		changed := false
		switch v.Action {
		case "claim":
			if !known {
				changed, e = c.claim(tx, v)
			}
		case "published":
			changed, e = c.published(tx, v)
		case "review", "merged", "closed":
			changed, e = c.follow(tx, v)
		}
		if e != nil {
			return 0, e
		}
		if changed {
			n++
		}
	}
	state := "complete"
	msg := fmt.Sprintf("核对 %d 项 · 变化 %d 项", len(items), n)
	if c.Baseline {
		state = "baseline"
		msg = fmt.Sprintf("首次检查完成，已记住 %d 项存量。后续只处理新变化。", len(items))
		if e = addMessage(tx, uid(), c.Topic, "discussion", msg, ""); e != nil {
			return 0, e
		}
	}
	if _, e = tx.Exec("UPDATE bot_checks SET state=?,finished=?,detail=? WHERE id=?", state, time.Now().UnixMilli(), strings.TrimSpace(msg), c.ID); e != nil {
		return 0, e
	}
	if _, e = tx.Exec("UPDATE bot_policies SET lease='' WHERE bot=? AND lease=?", c.Bot, c.ID); e != nil {
		return 0, e
	}
	return n, tx.Commit()
}
