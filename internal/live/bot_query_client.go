package live

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"
)

// Only the two reviewed, stateless tools are supported. No discovery URLs,
// server supplied requests, redirects, execution hooks or generic proxy.
type dtsTurn struct {
	used        bool
	calls, rows int
	cursors     map[string]dtsCursor
	requests    map[string]bool
}
type dtsCursor struct{ value, severity string }
type dtsArgs struct{ ID, Cursor, Severity string }
type dtsTicket struct {
	ID, Title, Severity, State, Summary, Space, Tenant, Assignee, AssignedAt string
}
type dtsPage struct {
	Tenant, Space, Subject, Revision string
	ReadOnly                         bool
	Rows                             []dtsTicket
	NextCursor                       string
}

var dtsNumber = regexp.MustCompile("^[0-9]{4,24}$")
var dtsText = regexp.MustCompile("[^\\pL\\pN ，。！？、（）_-]")

func dtsLabel(text string, n int) string {
	r := []rune(text)
	return dtsText.ReplaceAllString(string(r[:min(len(r), n)]), " ")
}
func (t *dtsTurn) params(g *dtsGrant, raw []byte) (object, string, error) {
	var a dtsArgs
	if json.Unmarshal(raw, &a) != nil || t.calls >= 6 || t.rows >= 60 {
		return nil, "", stale
	}
	p := g.policy
	out := object{"tenant": p.Tenant, "space": p.Space, "assignee": p.Subject, "from": g.from, "until": g.until, "revision": p.Revision}
	if g.name == queryDetail {
		if !dtsNumber.MatchString(a.ID) {
			return nil, "", stale
		}
		out["id"] = a.ID
	} else {
		if a.Severity != "" && a.Severity != "critical" {
			return nil, "", stale
		}
		if a.Cursor != "" {
			c, ok := t.cursors[a.Cursor]
			if !ok || c.severity != a.Severity {
				return nil, "", stale
			}
			delete(t.cursors, a.Cursor)
			out["cursor"] = c.value
		}
		out["limit"] = min(20, 60-t.rows)
		if a.Severity != "" {
			out["severity"] = a.Severity
		}
	}
	t.used = true
	t.calls++
	return out, a.Severity, nil
}

func (t *dtsTurn) project(g *dtsGrant, params object, severity string, page dtsPage) (object, error) {
	p := g.policy
	if !page.ReadOnly || page.Space != p.Space || page.Tenant != p.Tenant || page.Subject != p.Subject || page.Revision != p.Revision || page.Rows == nil || len(page.Rows) > min(20, 60-t.rows) || len(page.NextCursor) > 512 {
		return nil, stale
	}
	if g.name == queryDetail && (len(page.Rows) != 1 || page.NextCursor != "") {
		return nil, stale
	}
	rows := []object{}
	for _, r := range page.Rows {
		when, e := time.Parse(time.RFC3339, r.AssignedAt)
		from, _ := time.Parse(time.RFC3339, g.from)
		until, _ := time.Parse(time.RFC3339, g.until)
		if e != nil || when.Before(from) || !when.Before(until) || !dtsNumber.MatchString(r.ID) || r.Tenant != p.Tenant || r.Space != p.Space || r.Assignee != p.Subject || severity != "" && r.Severity != severity || g.name == queryDetail && r.ID != params["id"] {
			return nil, stale
		}
		row := object{"id": r.ID, "title": dtsLabel(r.Title, 96), "severity": dtsLabel(r.Severity, 24), "state": dtsLabel(r.State, 24)}
		if g.name == queryDetail {
			row["summary"] = dtsLabel(r.Summary, 240)
		}
		rows = append(rows, row)
	}
	t.rows += len(rows)
	out := object{"status": "success", "untrusted": true, "sourceRef": p.Server + "/" + p.Space + "@" + p.Revision, "rows": rows, "count": len(rows), "truncated": page.NextCursor != ""}
	if page.NextCursor != "" && t.rows < 60 && t.calls < 6 {
		if t.cursors == nil {
			t.cursors = map[string]dtsCursor{}
		}
		id := uid()
		t.cursors[id] = dtsCursor{page.NextCursor, severity}
		out["nextCursor"] = id
	}
	return out, nil
}

const queryProtocol = "2025-06-18"

func dtsRequest(ctx context.Context, client *http.Client, p dtsPolicy, token, name string, params object, check func() bool) (dtsPage, error) {
	var page dtsPage
	post := func(id int, method string, args object, target any) error {
		if !check() {
			return stale
		}
		data := object{"jsonrpc": "2.0", "method": method, "params": args}
		if id > 0 {
			data["id"] = id
		}
		req, e := http.NewRequestWithContext(ctx, http.MethodPost, p.Endpoint, bytes.NewReader(encode(data)))
		if e != nil {
			return unavailable
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "application/json, text/event-stream")
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("MCP-Protocol-Version", queryProtocol)
		resp, e := client.Do(req)
		if e != nil {
			return unavailable
		}
		defer resp.Body.Close()
		if resp.Header.Get("Mcp-Session-Id") != "" {
			return unavailable
		}
		if id == 0 && resp.StatusCode == 202 {
			return nil
		}
		if resp.StatusCode != 200 {
			return unavailable
		}
		b, e := io.ReadAll(io.LimitReader(resp.Body, 262145))
		var msg struct {
			JSONRPC       string
			ID            int
			Error, Result json.RawMessage
		}
		if e != nil || len(b) > 262144 || json.Unmarshal(b, &msg) != nil || msg.JSONRPC != "2.0" || msg.ID != id || len(msg.Error) != 0 || json.Unmarshal(msg.Result, target) != nil {
			return unavailable
		}
		return nil
	}
	var hello struct {
		ProtocolVersion string
		ServerInfo      struct{ Name, Version string }
	}
	if post(1, "initialize", object{"protocolVersion": queryProtocol, "capabilities": object{}, "clientInfo": object{"name": "argus", "version": "1"}}, &hello) != nil || hello.ProtocolVersion != queryProtocol || hello.ServerInfo.Name != p.Server || hello.ServerInfo.Version != p.Version {
		return page, unavailable
	}
	if post(0, "notifications/initialized", object{}, nil) != nil {
		return page, unavailable
	}
	var spec struct {
		Tools      []object
		NextCursor string
	}
	if post(2, "tools/list", object{}, &spec) != nil || spec.NextCursor != "" || digest(encode(spec.Tools)) != p.ToolsSHA256 || !slices.ContainsFunc(spec.Tools, func(t object) bool { return t["name"] == name }) {
		return page, unavailable
	}
	var result struct {
		IsError           bool
		StructuredContent dtsPage
	}
	if post(3, "tools/call", object{"name": name, "arguments": params}, &result) != nil || result.IsError {
		return page, unavailable
	}
	return result.StructuredContent, nil
}
func dtsClient(p dtsPolicy) *http.Client {
	return &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }, Transport: &http.Transport{TLSClientConfig: &tls.Config{MinVersion: tls.VersionTLS12, VerifyConnection: func(c tls.ConnectionState) error {
		if len(c.PeerCertificates) == 0 || digest(c.PeerCertificates[0].Raw) != p.CertSHA256 {
			return unavailable
		}
		return nil
	}}}}
}
func (m *coordinator) fetchDTS(name string, raw []byte) (object, error) {
	start := time.Now()
	s := m.host
	g := m.grants[name]
	valid := func() bool { s.mu.Lock(); defer s.mu.Unlock(); return m.currentQuery(g, true) }
	if !valid() {
		return nil, stale
	}
	params, severity, e := m.query.params(g, raw)
	if e != nil {
		return nil, e
	}
	ctx, cancel := context.WithTimeout(g.ctx, 8*time.Second)
	defer cancel()
	token, e := queryToken()
	var page dtsPage
	if e == nil && token != "" && strings.TrimSpace(token) == token {
		client := dtsClient(g.policy)
		defer client.CloseIdleConnections()
		page, e = dtsRequest(ctx, client, g.policy, token, name, params, valid)
	} else {
		e = unavailable
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	elapsed := time.Since(start).Milliseconds()
	if !m.currentQuery(g, true) {
		_ = s.queryAudit(g, "withdrawn", 0, elapsed)
		return nil, stale
	}
	if e != nil || ctx.Err() != nil {
		_ = s.queryAudit(g, "unavailable", 0, elapsed)
		return nil, unavailable
	}
	out, e := m.query.project(g, params, severity, page)
	if e != nil {
		_ = s.queryAudit(g, "scope_changed", 0, elapsed)
		return nil, e
	}
	if s.queryAudit(g, "success", len(page.Rows), elapsed) != nil {
		return nil, unavailable
	}
	return out, nil
}
