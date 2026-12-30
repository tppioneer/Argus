package live

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

func openV2(version string) bool {
	return strings.HasPrefix(strings.TrimPrefix(version, "opencode v"), "2.")
}

func openPolicyCommand(ctx context.Context, path, root, version string, worker bool, hostTools ...string) (*exec.Cmd, error) {
	if !openV2(version) {
		cmd := openACPCommand(ctx, path, root)
		if len(hostTools) > 0 {
			perm := object{"*": "deny"}
			for _, name := range hostTools {
				perm["argus_"+name] = "allow"
			}
			cmd.Env[len(cmd.Env)-1] = "OPENCODE_CONFIG_CONTENT=" + string(encode(object{"permission": perm, "mcp": object{}, "share": "disabled", "autoupdate": false}))
		}
		if worker {
			cmd.Env[len(cmd.Env)-1] = `OPENCODE_CONFIG_CONTENT={"permission":{"*":"deny","bash":"deny","task":"deny","external_directory":"deny","argus_repo_*":"allow"},"mcp":{},"share":"disabled","autoupdate":false}`
		}
		return cmd, nil
	}
	rules := []object{}
	for _, name := range []string{"*", "shell", "subagent", "external_directory"} {
		rules = append(rules, object{"action": name, "resource": "*", "effect": "deny"})
	}
	if worker {
		rules = append(rules, object{"action": "argus_repo_*", "resource": "*", "effect": "allow"})
	}
	for _, name := range hostTools {
		rules = append(rules, object{"action": "argus_" + name, "resource": "*", "effect": "allow"})
	}
	file := filepath.Join(root, "opencode.json")
	if st, e := os.Lstat(file); e == nil && !st.Mode().IsRegular() {
		return nil, stale
	}
	tmp, e := os.CreateTemp(root, ".argus-*")
	if e != nil {
		return nil, e
	}
	defer os.Remove(tmp.Name())
	_, e = tmp.Write(encode(object{"permissions": rules}))
	if closeErr := tmp.Close(); e != nil || closeErr != nil {
		return nil, stale
	}
	if e = os.Rename(tmp.Name(), file); e != nil {
		return nil, e
	}
	config := filepath.Join(root, "config")
	command := func(args ...string) *exec.Cmd {
		cmd := agentCommand(ctx, path, args...)
		cmd.Dir = root
		cmd.Env = append(isolatedEnv("OPENCODE_", "XDG_CONFIG_HOME="), "XDG_CONFIG_HOME="+config)
		return cmd
	}
	check := command("debug", "config", "--standalone")
	prepare(check)
	raw, e := check.Output()
	var sources []struct {
		Type, Path string
		Info       map[string]json.RawMessage
	}
	issue := errors.New("OpenCode 2.x 专用权限未核实，请检查配置来源")
	if e != nil || json.Unmarshal(raw, &sources) != nil {
		return nil, issue
	}
	matched := false
	for _, src := range sources {
		if src.Type == "directory" && strings.EqualFold(filepath.Clean(src.Path), filepath.Join(config, "opencode")) {
			continue
		}
		if src.Type == "document" && strings.EqualFold(filepath.Clean(src.Path), file) {
			var got []object
			if json.Unmarshal(src.Info["permissions"], &got) != nil || string(encode(got)) != string(encode(rules)) || len(src.Info) != 1 {
				return nil, issue
			}
			matched = true
			continue
		}
		if src.Type == "document" && strings.EqualFold(filepath.Clean(src.Path), filepath.Join(config, "opencode", "opencode.json")) && len(src.Info) == 1 && src.Info["providers"] != nil {
			continue
		}
		return nil, issue
	}
	if !matched {
		return nil, issue
	}
	return command("acp"), nil
}

// A credential is minted per ACP turn and never stored in the repo, a task
// or the model prompt. Calls are serialized and re-bound to the current run.
func (s *Service) workerEndpoint(ctx context.Context, a *session, n *nativeTurn) (object, func(), error) {
	ln, e := net.Listen("tcp4", "127.0.0.1:0")
	if e != nil {
		return nil, nil, e
	}
	token := "Bearer " + uid() + uid()
	tools := map[string]object{}
	for _, v := range workerTools(n.write) {
		delete(v, "type")
		tools[v["name"].(string)] = v
	}
	var calls sync.Mutex
	invoke := func(name string, raw json.RawMessage) (object, error) {
		var args repoRequest
		if tools[name] == nil || json.Unmarshal(raw, &args) != nil {
			return nil, stale
		}
		s.mu.Lock()
		thread := a.Thread
		s.mu.Unlock()
		return s.executeWorkerTool(ctx, a, nil, n.agent, n.identity, thread, n.turn, uid(), name, args)
	}
	srv := &http.Server{ReadHeaderTimeout: 4 * time.Second, ReadTimeout: 10 * time.Second, IdleTimeout: 15 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if ctx.Err() != nil || r.Host != ln.Addr().String() || r.URL.RequestURI() != "/mcp" || r.Header.Get("Origin") != "" || subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte(token)) != 1 {
			http.NotFound(w, r)
			return
		}
		if r.Method != "POST" {
			w.WriteHeader(405)
			return
		}
		serveTools(w, r, tools, &calls, invoke)
	})}
	go srv.Serve(ln)
	return object{"type": "http", "name": "argus", "url": "http://" + ln.Addr().String() + "/mcp", "headers": []object{{"name": "Authorization", "value": token}}}, func() { srv.Close(); calls.Lock(); calls.Unlock() }, nil
}
