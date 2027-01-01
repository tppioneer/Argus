package live

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

// A short-lived, private loopback server for the native session API. No
// prompt, model request, CLI credentials or proxy configuration travel here.
type groupServer struct {
	ctx           context.Context
	url, password string
	client        http.Client
}

func (h *groupServer) call(path, dir string, body object, out any) bool {
	method := "GET"
	var input io.Reader
	if body != nil {
		method = "POST"
		input = bytes.NewReader(encode(body))
	}
	req, e := http.NewRequestWithContext(h.ctx, method, h.url+path+"?directory="+url.QueryEscape(dir), input)
	if e != nil {
		return false
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if h.password != "" {
		req.SetBasicAuth("opencode", h.password)
	}
	res, e := h.client.Do(req)
	if e != nil {
		return false
	}
	defer res.Body.Close()
	if h.password == "" {
		return res.StatusCode == http.StatusUnauthorized
	}
	return res.StatusCode/100 == 2 && json.NewDecoder(io.LimitReader(res.Body, 4<<20)).Decode(out) == nil
}

func withGroupServer(parent context.Context, a Session, use func(*groupServer) error) error {
	ctx, cancel := context.WithTimeout(parent, 20*time.Second)
	defer cancel()
	socket, e := net.Listen("tcp4", "127.0.0.1:0")
	if e != nil {
		return e
	}
	addr := socket.Addr().String()
	_, port, _ := net.SplitHostPort(addr)
	socket.Close()
	password := uid()
	cmd := agentCommand(ctx, a.Program, "serve", "--hostname", "127.0.0.1", "--port", port)
	prepare(cmd)
	cmd.Dir = a.Directory
	cmd.WaitDelay = time.Second
	root, e := os.MkdirTemp("", "argus-group-")
	if e != nil {
		return e
	}
	defer os.RemoveAll(root)
	// Use the same native data store, without user/project plugins or MCP servers.
	cmd.Env = append(openACPCommand(ctx, a.Program, root).Env, "PWD="+cmd.Dir, "OPENCODE_SERVER_USERNAME=opencode", "OPENCODE_SERVER_PASSWORD="+password)
	pipe, e := cmd.StdoutPipe()
	if e != nil {
		return e
	}
	if e = cmd.Start(); e != nil {
		return e
	}
	release, e := supervise(cmd)
	if e != nil {
		cancel()
		cmd.Wait()
		return e
	}
	defer func() { cancel(); release(); pipe.Close(); cmd.Wait() }()
	h := groupServer{ctx: ctx, url: "http://" + addr, client: http.Client{Transport: &http.Transport{DisableKeepAlives: true}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
	reader := bufio.NewReader(pipe)
	ready := make(chan bool, 1)
	go func() {
		for {
			line, e := reader.ReadString('\n')
			if e != nil {
				ready <- false
				return
			}
			if strings.TrimSpace(line) == "opencode server listening on "+h.url {
				ready <- true
				io.Copy(io.Discard, reader)
				return
			}
		}
	}()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case ok := <-ready:
		if !ok {
			return stale
		}
	}
	if !h.call("/global/health", cmd.Dir, nil, nil) {
		return stale
	}
	h.password = password
	var health struct {
		Healthy bool
		Version string
	}
	if !h.call("/global/health", cmd.Dir, nil, &health) || !health.Healthy || health.Version != a.Version {
		return stale
	}
	return use(&h)
}
