package live

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"os/exec"
	"strconv"
	"sync"
	"time"
)

// Each child has one reader and a single owner of the request loop.
// Cancellation is a notification and may be sent during an outstanding call.
type acpClient struct {
	onCommands func(string, []inputCommand)
	promptSent func()
	proc       *exec.Cmd
	release    func()
	in         io.WriteCloser
	out        *bufio.Scanner
	mu         sync.Mutex
	serial     int
	written    func(string)
	forms      bool
	eof        bool
	event      func(string, json.RawMessage, json.RawMessage) any
}
type acpHello struct {
	ProtocolVersion   int
	AgentInfo         struct{ Name, Version string }
	AgentCapabilities struct {
		MCPCapabilities     struct{ HTTP bool }
		PromptCapabilities  struct{ Image bool }
		LoadSession         bool
		SessionCapabilities struct{ List, Resume, Close json.RawMessage }
	}
}

func (h acpHello) resume() bool {
	return len(h.AgentCapabilities.SessionCapabilities.Resume) > 0 && string(h.AgentCapabilities.SessionCapabilities.Resume) != "null"
}
func startACP(cmd *exec.Cmd) (*acpClient, error) {
	prepare(cmd)
	cmd.WaitDelay = 2 * time.Second
	w, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	r, err := cmd.StdoutPipe()
	if err != nil {
		w.Close()
		return nil, err
	}
	if err = cmd.Start(); err != nil {
		return nil, err
	}
	release, err := supervise(cmd)
	if err != nil {
		cmd.Process.Kill()
		cmd.Wait()
		return nil, err
	}
	sc := bufio.NewScanner(r)
	sc.Buffer(nil, 8<<20)
	return &acpClient{proc: cmd, release: release, in: w, out: sc}, nil
}
func (c *acpClient) close() {
	c.in.Close()
	c.release()
	c.proc.Process.Kill()
	c.proc.Wait()
}
func (c *acpClient) send(m object) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	m["jsonrpc"] = "2.0"
	return json.NewEncoder(c.in).Encode(m)
}
func (c *acpClient) cancel(thread string) error {
	return c.send(object{"method": "session/cancel", "params": object{"sessionId": thread}})
}

type rpcFailure struct {
	Code int
	// For local classification only. Never forward server messages to the UI.
	Message string
}

func (e *rpcFailure) Error() string {
	return "协议请求未完成，请检查登录与模型（" + strconv.Itoa(e.Code) + "）"
}
func (c *acpClient) call(method string, p object, out any) error {
	c.serial++
	if err := c.send(object{"id": c.serial, "method": method, "params": p}); err != nil {
		return err
	}
	if method == "session/prompt" && c.promptSent != nil {
		c.promptSent()
	}
	return c.readReplies(func(id string, raw json.RawMessage, rpc *rpcFailure) (bool, error) {
		if id != strconv.Itoa(c.serial) {
			return false, nil
		}
		if rpc != nil {
			return true, rpc
		}
		if out != nil {
			return true, json.Unmarshal(raw, out)
		}
		return true, nil
	})
}

// One owner drains stdout, including while a second prompt is outstanding.
func (c *acpClient) readReplies(receive func(string, json.RawMessage, *rpcFailure) (bool, error)) error {
	for c.out.Scan() {
		var f struct {
			JSONRPC, Method    string
			ID, Params, Result json.RawMessage
			Error              *rpcFailure
		}
		if err := json.Unmarshal(c.out.Bytes(), &f); err != nil || f.JSONRPC != "2.0" {
			return errors.New("未识别的 ACP 消息")
		}
		if f.Method != "" {
			if c.onCommands != nil && f.Method == "session/update" {
				if id, rows := readCommandUpdate(f.Params); id != "" {
					c.onCommands(id, rows)
				}
			}
			var result any
			if c.event != nil {
				result = c.event(f.Method, f.ID, f.Params)
			}
			if len(f.ID) > 0 {
				m := object{"id": f.ID}
				if result == nil && f.Method == "session/request_permission" {
					result = object{"outcome": object{"outcome": "cancelled"}}
				}
				if result != nil {
					m["result"] = result
				} else {
					m["error"] = object{"code": -32601, "message": "unsupported"}
				}
				if err := c.send(m); err != nil {
					return err
				}
				if c.written != nil {
					c.written(string(f.ID))
				}
			}
			continue
		}
		if done, err := receive(string(f.ID), f.Result, f.Error); done || err != nil {
			return err
		}
	}
	if e := c.out.Err(); e != nil {
		return e
	}
	c.eof = true
	return io.ErrUnexpectedEOF
}
func (c *acpClient) initialize() (acpHello, error) {
	var h acpHello
	capabilities := object{"fs": object{"readTextFile": false, "writeTextFile": false}, "terminal": false}
	if c.forms {
		capabilities["elicitation"] = object{"form": object{}}
	}
	err := c.call("initialize", object{"protocolVersion": 1, "clientInfo": object{"name": "argus", "version": "0.6"}, "clientCapabilities": capabilities}, &h)
	if err == nil && h.ProtocolVersion != 1 {
		err = errors.New("未协商 ACP v1")
	}
	return h, err
}
func probeACP(ctx context.Context, cmd *exec.Cmd) (acpHello, error) {
	c, e := startACP(cmd)
	if e != nil {
		return acpHello{}, e
	}
	defer c.close()
	if ctx.Err() != nil {
		return acpHello{}, ctx.Err()
	}
	return c.initialize()
}
