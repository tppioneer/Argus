// Package acpdiag implements a standalone, prompt-limited ACP v1 probe.
// Do not import live, storage or a user's workspace into this tool.
package acpdiag

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"strconv"
	"sync"
	"time"
)

type object map[string]any
type raw = json.RawMessage

type client struct {
	in       *os.File
	out      *bufio.Scanner
	shutdown func()
	seq      int
}

func start(ctx context.Context, o Options, cwd string) (*client, error) {
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	cmd := exec.Command(o.Exe, o.Args...)
	cmd.Dir = cwd
	// Own both pipe ends so cancellation interrupts even a blocked read or write.
	childIn, in, err := os.Pipe()
	if err != nil {
		return nil, err
	}
	defer childIn.Close()
	out, childOut, err := os.Pipe()
	if err != nil {
		in.Close()
		return nil, err
	}
	defer childOut.Close()
	cmd.Stdin, cmd.Stdout = childIn, childOut
	prepare(cmd)
	if err = cmd.Start(); err != nil {
		in.Close()
		out.Close()
		return nil, err
	}
	release, err := supervise(cmd)
	if err != nil {
		cmd.Process.Kill()
		cmd.Wait()
		in.Close()
		out.Close()
		return nil, err
	}
	stop := sync.OnceFunc(func() {
		release()
		cmd.Process.Kill()
		in.Close()
		out.Close()
	})
	detach := context.AfterFunc(ctx, stop)
	c := &client{in: in, out: bufio.NewScanner(out)}
	c.out.Buffer(nil, 8<<20)
	c.shutdown = sync.OnceFunc(func() {
		// Allow the peer to flush its native thread on stdin EOF.
		in.Close()
		timer := time.AfterFunc(1200*time.Millisecond, stop)
		cmd.Wait()
		timer.Stop()
		detach()
		stop()
	})
	return c, nil
}

type problem string

func (p problem) Error() string { return string(p) }

const (
	protocol      problem = "protocol_error"
	closed        problem = "peer_closed"
	auth          problem = "authentication_required"
	unsupported   problem = "method_unavailable"
	invalidParams problem = "invalid_parameters"
	remote        problem = "agent_error"
)

func reason(ctx context.Context, err error) string {
	if errors.Is(ctx.Err(), context.Canceled) {
		return "cancelled"
	}
	if errors.Is(ctx.Err(), context.DeadlineExceeded) {
		return "timeout"
	}
	if p, ok := err.(problem); ok {
		return string(p)
	}
	return "launch_failed"
}

type frame struct {
	JSONRPC        string
	ID             raw
	Method         string
	Params, Result raw
	Error          *struct{ Code int }
}

func (c *client) call(method string, params object, dst any, observe func(update)) error {
	c.seq++
	enc := json.NewEncoder(c.in)
	if enc.Encode(object{"jsonrpc": "2.0", "id": c.seq, "method": method, "params": params}) != nil {
		return closed
	}
	for c.out.Scan() {
		var f frame
		if json.Unmarshal(c.out.Bytes(), &f) != nil || f.JSONRPC != "2.0" {
			return protocol
		}
		if f.Method != "" {
			if len(f.ID) > 0 {
				// The diagnostic never executes tools, reads user files or grants approvals.
				reply := object{"jsonrpc": "2.0", "id": f.ID}
				if f.Method == "session/request_permission" {
					reply["result"] = object{"outcome": object{"outcome": "cancelled"}}
				} else {
					reply["error"] = object{"code": -32601, "message": "unsupported"}
				}
				if enc.Encode(reply) != nil {
					return closed
				}
			} else if f.Method == "session/update" && observe != nil {
				var u update
				if json.Unmarshal(f.Params, &u) == nil {
					observe(u)
				}
			}
			continue
		}
		if string(f.ID) != strconv.Itoa(c.seq) {
			continue
		}
		if f.Error != nil {
			switch f.Error.Code {
			case -32000:
				return auth
			case -32601:
				return unsupported
			case -32602:
				return invalidParams
			}
			return remote
		}
		if len(f.Result) == 0 || dst != nil && json.Unmarshal(f.Result, dst) != nil {
			return protocol
		}
		return nil
	}
	return closed
}

type hello struct {
	ProtocolVersion   int
	AgentInfo         struct{ Name, Version string }
	AgentCapabilities struct {
		LoadSession         bool
		SessionCapabilities struct{ List, Resume, Close raw }
		MCPCapabilities     struct{ HTTP, SSE bool }
		PromptCapabilities  struct{ Image, EmbeddedContext bool }
	}
}

func (c *client) init() (hello, error) {
	var h hello
	err := c.call("initialize", object{"protocolVersion": 1, "clientInfo": object{"name": "argus-acp-diagnostics", "version": Version}, "clientCapabilities": object{"fs": object{"readTextFile": false, "writeTextFile": false}, "terminal": false}}, &h, nil)
	if err == nil && h.ProtocolVersion != 1 {
		err = problem("incompatible_version")
	}
	return h, err
}
func declared(x raw) bool { return len(x) > 0 && string(x) != "null" && string(x) != "false" }

type update struct {
	SessionID string
	Update    struct {
		SessionUpdate string
		Content       struct{ Type, Text string }
	}
}
