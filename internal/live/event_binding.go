package live

import (
	"database/sql"
	"net/url"
)

// Account and native definition are part of the identity. An IM sender cannot
// establish identity from prose, issue digits, a branch or a model inference.
func requestKey(v EventSource, e sourceEvent) string {
	if v.Mapping == nil {
		return digest(encode([]string{v.ID, v.Account, e.Repo, e.Resource}))
	}
	return digest(encode([]string{v.Mapping.Service.Server, v.Mapping.Service.Source, v.Account, e.Repo, e.Resource}))
}
func linkPriorRequest(tx *sql.Tx, v EventSource, e sourceEvent, receipt string, eligible []BotSubscription) (bool, error) {
	var original, ticket, owner string
	var err error
	switch e.Type {
	case "dts":
		for _, r := range eligible {
			if r.Ticket != "" {
				return false, nil
			}
		}
		if v.Runtime != "mcp" {
			return false, nil
		}
		err = tx.QueryRow("SELECT receipt,ticket,json_extract(scope,'$.Bot') FROM bot_claims WHERE request=?", requestKey(v, e)).Scan(&original, &ticket, &owner)
	case "mention", "im":
		ref, parse := url.Parse(e.Reference)
		if parse != nil || ref.Scheme != "https" || ref.Hostname() == "" || ref.User != nil || ref.RawQuery != "" || ref.Fragment != "" || ref.Path == "" || e.Repo == "" {
			return false, nil
		}
		// Only exact, structured references already supplied by an enabled MCP
		// producer. The forwarding channel can add evidence, never an action.
		err = tx.QueryRow(`SELECT i.receipt,r.ticket,s.bot FROM bot_incoming i JOIN event_sources src ON i.instance=src.id
 JOIN bot_candidates c ON c.receipt=i.receipt JOIN bot_routes r ON r.receipt=c.receipt AND r.binding=c.chosen
 JOIN bot_subscriptions s ON s.id=r.binding WHERE src.enabled=1 AND src.removed=0 AND json_extract(src.manifest,'$.Runtime')='mcp'
 AND s.active=1 AND s.watermark<i.seq AND json_extract(s.data,'$.SourceRevision')=src.revision
 AND json_extract(i.data,'$.reference')=? AND json_extract(i.data,'$.repo')=? AND json_extract(i.data,'$.type') IN ('dts','review','mr','check')
 ORDER BY i.seq DESC LIMIT 1`, e.Reference, e.Repo).Scan(&original, &ticket, &owner)
	default:
		return false, nil
	}
	if err == sql.ErrNoRows {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	chosen := ""
	why := "原请求补充证据 · 不重复派发"
	for _, x := range eligible {
		if x.Bot == owner && (x.Ticket == "" || x.Ticket == ticket) {
			chosen = x.ID
			break
		}
	}
	if chosen == "" {
		return true, retainLink(tx, receipt, eligible, "", "", "已有责任归属 · 仅记录")
	}
	return true, retainLink(tx, receipt, eligible, chosen, ticket, why+" · "+original[:min(8, len(original))])
}
func retainLink(tx *sql.Tx, receipt string, eligible []BotSubscription, chosen, ticket, why string) error {
	for _, x := range eligible {
		task := ""
		if x.ID == chosen {
			task = ticket
		}
		if _, err := tx.Exec("INSERT INTO bot_routes VALUES(?,?,?,?,?)", receipt, x.ID, "evidence", task, why); err != nil {
			return err
		}
	}
	if _, err := tx.Exec("INSERT INTO bot_candidates VALUES(?,?,?,?,?)", receipt, "evidence", chosen, why, "[]"); err != nil {
		return err
	}
	_, err := tx.Exec("UPDATE bot_routes SET state='observed' WHERE receipt=? AND binding='observe'", receipt)
	return err
}

// A read-only outcome watch can coexist with a separate review subscription.
// It never queues a correction or authorizes a business mutation.
func observeGoal(tx *sql.Tx, x BotSubscription, v EventSource, e sourceEvent, receipt, reason string) (string, error) {
	b, t, err := readTicketTask(tx, x.Ticket)
	if err != nil || !t.holdsResources() || t.Ticket.Goal != x.Goal || !freshEvent(x, e) || b.State == "paused" || b.State == "cancelled" || t.State == "running" || t.reviewing() {
		return reason, nil
	}
	g := *t.Ticket
	switch x.Goal {
	case "merge":
		r := reviewObservation(v, t, e, x.Repo, b.Target, x.Resource)
		if r.State != "merged" && r.State != "closed" {
			return reason, nil
		}
		g.State, g.Waiting, g.Evidence = "completed", "", receipt
		if r.State == "closed" {
			g.State, g.Waiting = "stopped", r.Reason
		}
		reason = r.Reason
	case "closure":
		if e.Type != "dts" || e.Status != "closed" || e.Resource != x.Resource {
			return "等待平台确认关闭", nil
		}
		g.State, g.Waiting, g.Evidence = "completed", "", receipt
		reason = "平台确认已关闭"
	default:
		return reason, nil
	}
	return reason, saveGoal(tx, b, g)
}
