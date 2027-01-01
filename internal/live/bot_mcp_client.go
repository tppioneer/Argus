package live

import (
	"argus.local/desktop/internal/performance"

	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"strings"
	"time"
)

// One upstream session per service per turn. Only user-level, installed
// declarations are resolved here. The renderer never supplies transport args.
type botPeer struct {
	tools    map[string]object
	exchange func([]byte, bool) ([]byte, error)
	close    func()
	version  string
}

func connectBotSource(parent context.Context, src botSource) (*botPeer, error) {
	ctx, cancel := context.WithCancel(parent)
	p := &botPeer{tools: map[string]object{}, close: cancel}
	ready := false
	defer func() {
		if !ready {
			p.close()
		}
	}()
	cfg := src.config
	if src.Transport == "HTTP" {
		path, _ := cfg["url"].(string)
		if path == "" {
			path, _ = cfg["serverUrl"].(string)
		}
		u, e := url.Parse(path)
		if e != nil || u.Hostname() == "" || u.User != nil || u.Scheme != "https" && !(u.Scheme == "http" && (net.ParseIP(u.Hostname()).IsLoopback() || u.Hostname() == "localhost")) {
			return nil, unavailable
		}
		client := &http.Client{Timeout: 40 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		session := ""
		p.exchange = func(raw []byte, notify bool) ([]byte, error) {
			req, e := http.NewRequestWithContext(ctx, "POST", path, bytes.NewReader(raw))
			if e != nil {
				return nil, e
			}
			for k, v := range nativeMap(cfg["headers"]) {
				if value, ok := v.(string); ok {
					req.Header.Set(k, value)
				}
			}
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Accept", "application/json, text/event-stream")
			if session != "" {
				req.Header.Set("Mcp-Session-Id", session)
			}
			if p.version != "" {
				req.Header.Set("MCP-Protocol-Version", p.version)
			}
			r, e := client.Do(req)
			if e != nil {
				return nil, e
			}
			defer r.Body.Close()
			if r.StatusCode < 200 || r.StatusCode > 299 {
				return nil, unavailable
			}
			if id := r.Header.Get("Mcp-Session-Id"); id != "" {
				session = id
			}
			if notify {
				return nil, nil
			}
			reader := io.LimitReader(r.Body, 4<<20)
			if strings.HasPrefix(r.Header.Get("Content-Type"), "text/event-stream") {
				sc := bufio.NewScanner(reader)
				sc.Buffer(nil, 4<<20)
				for sc.Scan() {
					if b, ok := strings.CutPrefix(sc.Text(), "data:"); ok && bytes.Contains([]byte(b), []byte(`"id"`)) {
						return []byte(b), nil
					}
				}
				return nil, unavailable
			}
			return io.ReadAll(reader)
		}
	} else {
		command, _ := cfg["command"].(string)
		args := toolStrings(cfg["args"])
		if parts := toolStrings(cfg["command"]); len(parts) > 0 {
			command, args = parts[0], parts[1:]
		}
		if command == "" || strings.Contains(command, "${") {
			return nil, unavailable
		}
		dir, e := os.MkdirTemp("", "argus-tool-")
		if e != nil {
			return nil, e
		}
		p.close = func() { cancel(); os.RemoveAll(dir) }
		cmd := exec.CommandContext(ctx, command, args...)
		cmd.Dir = dir
		prepare(cmd)
		cmd.Env = isolatedEnv("ARGUS_MCP_TOKEN=", "NODE_OPTIONS=", "NODE_PATH=")
		for _, key := range []string{"env", "environment"} {
			for k, v := range nativeMap(cfg[key]) {
				if value, ok := v.(string); ok {
					cmd.Env = append(cmd.Env, k+"="+value)
				}
			}
		}
		in, e := cmd.StdinPipe()
		if e != nil {
			return nil, e
		}
		out, e := cmd.StdoutPipe()
		if e != nil {
			return nil, e
		}
		cmd.WaitDelay = time.Second
		if e := cmd.Start(); e != nil {
			return nil, e
		}
		release, e := superviseAs(cmd, performance.MCP)
		if e != nil {
			cancel()
			cmd.Wait()
			return nil, e
		}
		p.close = func() { in.Close(); cancel(); release(); cmd.Wait(); os.RemoveAll(dir) }
		sc := bufio.NewScanner(out)
		sc.Buffer(nil, 4<<20)
		p.exchange = func(raw []byte, notify bool) ([]byte, error) {
			if _, e := in.Write(append(raw, '\n')); e != nil {
				return nil, e
			}
			if notify {
				return nil, nil
			}
			for sc.Scan() {
				var msg struct{ ID json.RawMessage }
				if json.Unmarshal(sc.Bytes(), &msg) == nil && len(msg.ID) > 0 {
					return sc.Bytes(), nil
				}
			}
			return nil, unavailable
		}
	}
	var hello struct{ ProtocolVersion string }
	if p.call("initialize", object{"protocolVersion": "2025-06-18", "capabilities": object{}, "clientInfo": object{"name": "argus", "version": "1"}}, &hello) != nil || hello.ProtocolVersion == "" {
		return nil, unavailable
	}
	p.version = hello.ProtocolVersion
	if _, e := p.exchange(encode(object{"jsonrpc": "2.0", "method": "notifications/initialized"}), true); e != nil {
		return nil, e
	}
	args := object{}
	for i := 0; i < 32; i++ {
		var page struct {
			Tools      []object
			NextCursor string
		}
		if p.call("tools/list", args, &page) != nil || page.Tools == nil {
			return nil, unavailable
		}
		for _, spec := range page.Tools {
			name, _ := spec["name"].(string)
			if !src.permits(name) {
				continue
			}
			if p.tools[name] != nil {
				return nil, unavailable
			}
			p.tools[name] = spec
		}
		if page.NextCursor == "" {
			ready = true
			return p, nil
		}
		args["cursor"] = page.NextCursor
	}
	return nil, unavailable
}
func (p *botPeer) call(method string, args object, target any) error {
	id := uid()
	raw, e := p.exchange(encode(object{"jsonrpc": "2.0", "method": method, "id": id, "params": args}), false)
	var r struct {
		ID     string
		Result json.RawMessage
	}
	if e != nil || json.Unmarshal(raw, &r) != nil || r.ID != id || json.Unmarshal(r.Result, target) != nil {
		return unavailable
	}
	return nil
}
