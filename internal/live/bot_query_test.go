package live

import (
	"context"
	"crypto/x509"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestDTSAssignedList(t *testing.T) {
	tools := []object{{"name": queryList, "inputSchema": object{"type": "object"}}}
	p := dtsPolicy{Server: "demo", Version: "1", Revision: "1", Subject: "tester", Space: "A", Tenant: "demo", ReadOnly: true, List: true, ToolsSHA256: digest(encode(tools))}
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			ID     int
			Method string
			Params struct {
				Name      string
				Arguments object
			}
		}
		if json.NewDecoder(r.Body).Decode(&req) != nil || r.Header.Get("Authorization") != "Bearer sample" {
			t.Error("test identity")
			return
		}
		var data any
		switch req.Method {
		case "initialize":
			data = object{"protocolVersion": queryProtocol, "serverInfo": object{"name": p.Server, "version": p.Version}}
		case "notifications/initialized":
			w.WriteHeader(202)
			return
		case "tools/list":
			data = object{"tools": tools}
		case "tools/call":
			if req.Params.Name != queryList || req.Params.Arguments["assignee"] != p.Subject || req.Params.Arguments["severity"] != "critical" {
				t.Error("assignment scope")
			}
			data = object{"structuredContent": dtsPage{Tenant: p.Tenant, Space: p.Space, Subject: p.Subject, ReadOnly: true, Revision: p.Revision, Rows: []dtsTicket{{Title: "导出超时", ID: "25761008", Severity: "critical", State: "open", Tenant: p.Tenant, Space: p.Space, Assignee: p.Subject, AssignedAt: "2026-12-29T09:15:00+08:00"}}}}
		}
		_ = json.NewEncoder(w).Encode(object{"id": req.ID, "jsonrpc": "2.0", "result": data})
	}))
	defer server.Close()
	p.Endpoint = server.URL
	p.CertSHA256 = digest(server.Certificate().Raw)
	client := dtsClient(p)
	defer client.CloseIdleConnections()
	pool := x509.NewCertPool()
	pool.AddCert(server.Certificate())
	client.Transport.(*http.Transport).TLSClientConfig.RootCAs = pool
	g := &dtsGrant{name: queryList, policy: p, from: "2026-12-28T00:00:00+08:00", until: "2027-01-04T00:00:00+08:00"}
	var turn dtsTurn
	args, severity, e := turn.params(g, encode(object{"severity": "critical"}))
	if e != nil {
		t.Fatal(e)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	page, e := dtsRequest(ctx, client, p, "sample", queryList, args, func() bool { return true })
	if e != nil {
		t.Fatal(e)
	}
	data, e := turn.project(g, args, severity, page)
	if e != nil || data["count"] != 1 || data["rows"].([]object)[0]["title"] != "导出超时" {
		t.Fatal("expected one assigned DTS")
	}
}
