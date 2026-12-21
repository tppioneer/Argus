package live

import (
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"testing"
	"time"
)

func TestACPConversation(t *testing.T) {
	if os.Getenv("ARGUS_ACP_FIXTURE") == "1" {
		dec := json.NewDecoder(os.Stdin)
		enc := json.NewEncoder(os.Stdout)
		for {
			var f struct {
				Method string
				ID     int
			}
			if dec.Decode(&f) != nil {
				os.Exit(0)
			}
			var r object
			switch f.Method {
			case "initialize":
				r = object{"protocolVersion": 1}
			case "session/new":
				r = object{"sessionId": "thread"}
			case "session/prompt":
				enc.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": "thread", "update": object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": "hello"}}}})
				var stop struct{ Method string }
				if dec.Decode(&stop) != nil || stop.Method != "session/cancel" {
					os.Exit(2)
				}
				r = object{"stopReason": "cancelled"}
			}
			enc.Encode(object{"jsonrpc": "2.0", "id": f.ID, "result": r})
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestACPConversation$")
	cmd.Env = append(os.Environ(), "ARGUS_ACP_FIXTURE=1")
	c, e := startACP(cmd)
	if e != nil {
		t.Fatal(e)
	}
	defer c.close()
	if _, e = c.initialize(); e != nil {
		t.Fatal(e)
	}
	var thread struct{ SessionID string }
	if e = c.call("session/new", object{"cwd": t.TempDir(), "mcpServers": []string{}}, &thread); e != nil {
		t.Fatal(e)
	}
	c.event = func(m string, _ json.RawMessage, p json.RawMessage) any {
		if m == "session/update" {
			if err := c.cancel(thread.SessionID); err != nil {
				t.Fatal(err)
			}
		}
		return nil
	}
	var result struct{ StopReason string }
	if e = c.call("session/prompt", object{"sessionId": thread.SessionID, "prompt": []object{{"type": "text", "text": "hi"}}}, &result); e != nil || result.StopReason != "cancelled" {
		t.Fatal(result, e)
	}
}
