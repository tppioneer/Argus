package live

import (
	"context"
	"encoding/json"
	"path/filepath"
	"time"

	"github.com/coder/websocket"
)

// A second, passive client of the original server. A thread/list result has
// no reliable turn outcome. Never call thread/start, resume, or subscribe.
func (e localEndpoint) observeCodex(ctx context.Context, v observationScope, publish publishSamples) {
	handshake, stop := context.WithTimeout(ctx, 6*time.Second)
	defer stop()
	c, _, err := websocket.Dial(handshake, "ws://"+e.address, &websocket.DialOptions{HTTPClient: e.client})
	if err != nil {
		return
	}
	defer c.CloseNow()
	c.SetReadLimit(8 << 20)
	call := func(ctx context.Context, method string, params object, out any) bool {
		req := object{"method": method, "params": params}
		id := uid()
		if out != nil {
			req["id"] = id
		}
		if c.Write(ctx, websocket.MessageText, encode(req)) != nil {
			return false
		}
		if out == nil {
			return true
		}
		for {
			_, b, err := c.Read(ctx)
			if err != nil {
				return false
			}
			var msg frame
			if json.Unmarshal(b, &msg) != nil {
				return false
			}
			if msg.Method != "" || string(msg.ID) != string(encode(id)) {
				continue
			}
			return len(msg.Error) == 0 && json.Unmarshal(msg.Result, out) == nil
		}
	}
	var hello result
	if !call(handshake, "initialize", object{"clientInfo": object{"name": "argus_observer", "title": "Argus", "version": "1.0.0"}, "capabilities": object{"experimentalApi": true}}, &hello) || hello.CodexHome == "" || digest([]byte(filepath.Clean(hello.CodexHome))) != v.namespace || !call(handshake, "initialized", object{}, nil) {
		return
	}
	stop()
	for ctx.Err() == nil {
		probe, done := context.WithTimeout(ctx, 7*time.Second)
		batch := codexSnapshot(probe, v, call)
		done()
		if batch == nil {
			return
		}
		publish(batch, "App Server 快照 · 每 10 秒更新", time.Now().UnixMilli())
		select {
		case <-ctx.Done():
			return
		case <-time.After(10 * time.Second):
		}
	}
}
func codexSnapshot(ctx context.Context, v observationScope, call func(context.Context, string, object, any) bool) samples {
	var account result
	if !call(ctx, "account/read", object{"refreshToken": false}, &account) || account.RequiresOpenAIAuth && account.Account == nil {
		return nil
	}
	kind := ""
	if account.Account != nil {
		kind = account.Account.Type
	}
	if digest(encode([]string{v.namespace, kind, account.UserID})) != v.profile {
		return nil
	}
	params := object{"limit": 100, "sourceKinds": []string{"cli", "vscode", "appServer", "exec"}, "modelProviders": []string{}, "currentAccountOnly": true}
	out := samples{}
	for n := 0; n < 5; n++ {
		var page struct {
			NextCursor string
			Data       []struct {
				ID, Cwd string
				Status  struct {
					Type        string
					ActiveFlags []string
				}
			}
		}
		if !call(ctx, "thread/list", params, &page) || page.Data == nil {
			return nil
		}
		for _, t := range page.Data {
			if !observedDirectory(v.Directory, t.Cwd) {
				continue
			}
			switch t.Status.Type {
			case "active":
				x := sampled("run", "进行中", "App Server 快照 · 原端正在执行")
				for _, flag := range t.Status.ActiveFlags {
					switch flag {
					case "waitingOnUserInput":
						x = sampled("wait", "等待回复", "请回 Codex 原端回答问题")
					case "waitingOnApproval":
						x = sampled("wait", "等待审批", "请回 Codex 原端处理审批")
					}
				}
				out[t.ID] = x
			case "idle":
				out[t.ID] = sampled("other", "空闲", "App Server 快照 · 暂无活动")
			case "systemError":
				out[t.ID] = sampled("other", "原端异常", "请回 Codex 核对线程状态")
			}
		}
		if page.NextCursor == "" {
			break
		}
		params["cursor"] = page.NextCursor
	}
	return out
}
