package live

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"strings"
	"time"
)

type localEndpoint struct {
	client            *http.Client
	address, password string
}

func newServiceFeed(scope observationScope, port int, secret string) feedReader {
	return func(ctx context.Context, publish publishSamples) {
		transport := &http.Transport{ResponseHeaderTimeout: 5 * time.Second, IdleConnTimeout: 30 * time.Second}
		defer transport.CloseIdleConnections()
		client := &http.Client{Transport: transport, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		ep := localEndpoint{client, fmt.Sprintf("127.0.0.1:%d", port), secret}
		switch scope.Agent {
		case "opencode":
			ep.observeOpen(ctx, scope, publish)
		case "codex":
			ep.observeCodex(ctx, scope, publish)
		case "dsh":
			ep.observeHost(ctx, scope, publish)
		}
		if ctx.Err() == nil {
			publish(nil, "连接中断 · 核对原端后停止并重新开启", 0)
		}
	}
}
func (e localEndpoint) request(ctx context.Context, path string, body []byte) (*http.Response, error) {
	method := "GET"
	if body != nil {
		method = "POST"
	}
	base := "http://" + e.address
	req, err := http.NewRequestWithContext(ctx, method, base+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", base)
	}
	if e.password != "" {
		req.SetBasicAuth("opencode", e.password)
	}
	return e.client.Do(req)
}
func (e localEndpoint) read(ctx context.Context, path string, body []byte, out any) bool {
	r, err := e.request(ctx, path, body)
	if err != nil {
		return false
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return false
	}
	b, err := io.ReadAll(io.LimitReader(r.Body, 8<<20))
	return err == nil && len(b) < 8<<20 && json.Unmarshal(b, out) == nil
}

// Use the event stream only as an invalidation channel. Re-reading pending
// requests avoids reviving a resolved question when an event arrives late.
func (e localEndpoint) observeOpen(ctx context.Context, v observationScope, publish publishSamples) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	q := "?directory=" + url.QueryEscape(v.Directory)
	stream, err := e.request(ctx, "/event"+q, nil)
	if err != nil {
		return
	}
	defer stream.Body.Close()
	if stream.StatusCode != 200 || !strings.HasPrefix(stream.Header.Get("Content-Type"), "text/event-stream") {
		return
	}
	dirty := make(chan struct{}, 1)
	go func() {
		defer cancel()
		scan := bufio.NewScanner(stream.Body)
		scan.Buffer(nil, 2<<20)
		for scan.Scan() {
			data, ok := bytes.CutPrefix(scan.Bytes(), []byte("data:"))
			if !ok {
				continue
			}
			var ev struct{ Type string }
			if json.Unmarshal(data, &ev) != nil {
				continue
			}
			if ev.Type == "session.status" || ev.Type == "session.idle" || strings.HasPrefix(ev.Type, "question.") || strings.HasPrefix(ev.Type, "permission.") {
				select {
				case dirty <- struct{}{}:
				default:
				}
			}
		}
	}()
	for ctx.Err() == nil {
		probe, stop := context.WithTimeout(ctx, 6*time.Second)
		batch := e.openSnapshot(probe, q, v.Directory)
		stop()
		if batch == nil || ctx.Err() != nil {
			return
		}
		publish(batch, "事件流已连接 · 10 秒校正", time.Now().UnixMilli())
		select {
		case <-ctx.Done():
			return
		case <-time.After(10 * time.Second):
		case <-dirty:
			select {
			case <-ctx.Done():
				return
			case <-time.After(350 * time.Millisecond):
			}
		}
	}
}
func (e localEndpoint) openSnapshot(ctx context.Context, q, dir string) samples {
	var sessions []struct{ ID, Directory string }
	var statuses map[string]struct{ Type string }
	type pending struct{ ID, SessionID string }
	var questions, permissions []pending
	if !e.read(ctx, "/session"+q+"&limit=500", nil, &sessions) || !e.read(ctx, "/session/status"+q, nil, &statuses) || !e.read(ctx, "/question"+q, nil, &questions) || !e.read(ctx, "/permission"+q, nil, &permissions) || sessions == nil || statuses == nil || questions == nil || permissions == nil {
		return nil
	}
	out := samples{}
	for _, row := range sessions {
		if !observedDirectory(dir, row.Directory) {
			continue
		}
		switch statuses[row.ID].Type {
		case "busy":
			out[row.ID] = sampled("run", "进行中", "事件流 · 原端正在执行")
		case "retry":
			out[row.ID] = sampled("run", "重试中", "事件流 · 原端正在重试")
		default:
			out[row.ID] = sampled("other", "无活动", "事件流 · 无当前执行证据")
		}
	}
	for _, p := range permissions {
		if _, ok := out[p.SessionID]; ok && p.ID != "" {
			out[p.SessionID] = sampled("wait", "等待许可", "请回 OpenCode 原端处理许可")
		}
	}
	for _, p := range questions {
		if _, ok := out[p.SessionID]; ok && p.ID != "" {
			out[p.SessionID] = sampled("wait", "等待回复", "请回 OpenCode 原端回答问题")
		}
	}
	return out
}

// DSH Host's launch grant is exchanged once. Do not follow the redirect to
// the web client, attach an interaction controller, or call session/follow.
func (e localEndpoint) observeHost(ctx context.Context, v observationScope, publish publishSamples) {
	e.client.Jar, _ = cookiejar.New(nil)
	grant := e.password
	e.password = ""
	r, err := e.request(ctx, "/connect?interactions=none&token="+url.QueryEscape(grant), nil)
	if err != nil {
		return
	}
	r.Body.Close()
	if r.StatusCode != 302 || len(r.Cookies()) == 0 {
		return
	}
	for ctx.Err() == nil {
		probe, stop := context.WithTimeout(ctx, 6*time.Second)
		id := uid()
		b := encode(object{"type": "client-request", "rpcId": id, "method": "session/list", "payload": object{"args": object{"_request": object{}}}})
		var res struct {
			Type, RpcID string
			Result      struct {
				OK    bool
				Value struct {
					Items []struct {
						SessionID, Cwd string
						Running        *bool
						AgentAvailable bool
					}
				}
			}
		}
		ok := e.read(probe, "/api/session/list", b, &res)
		stop()
		if !ok || res.Type != "server-response" || res.RpcID != id || !res.Result.OK || res.Result.Value.Items == nil {
			return
		}
		out := samples{}
		for _, row := range res.Result.Value.Items {
			if !observedDirectory(v.Directory, row.Cwd) || row.Running == nil || !row.AgentAvailable {
				continue
			}
			if *row.Running {
				out[row.SessionID] = sampled("run", "进行中", "Host 快照 · 原端正在执行")
			} else {
				out[row.SessionID] = sampled("other", "空闲", "Host 快照 · 没有正在执行的任务")
			}
		}
		publish(out, "Host 快照 · 每 10 秒更新", time.Now().UnixMilli())
		select {
		case <-ctx.Done():
			return
		case <-time.After(10 * time.Second):
		}
	}
}
