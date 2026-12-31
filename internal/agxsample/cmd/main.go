//go:build agx_example

// A local, text-only ACP fixture with one stable thread. Two chunks per
// response allow the caller to check the actual streaming event ordering.
package main

import (
	"encoding/json"
	"os"
	"time"

	"argus.local/desktop/internal/agxsample"
)

type object = map[string]any

const thread = "sample-thread"

func main() {
	if len(os.Args) != 2 || os.Args[1] != "acp" {
		return
	}
	in, out := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
	var resumed bool
	for {
		var req struct {
			ID     int
			Method string
			Params struct{ SessionID string }
		}
		if in.Decode(&req) != nil {
			return
		}
		var result object
		switch req.Method {
		case "initialize":
			result = object{"protocolVersion": 1, "agentInfo": object{"name": agxsample.Name, "version": "1.0.0"}, "agentCapabilities": object{"sessionCapabilities": object{"resume": object{}}}}
		case "session/new", "session/resume":
			resumed = req.Method == "session/resume"
			if resumed && req.Params.SessionID != thread {
				return
			}
			result = object{"sessionId": thread, "models": object{"currentModelId": "sample-model"}}
		case "session/prompt":
			if req.Params.SessionID != thread {
				return
			}
			suffix := "first"
			if resumed {
				suffix = "resumed"
			}
			for _, text := range []string{"sample ", suffix} {
				out.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": thread, "update": object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": text}}}})
				if text == "sample " {
					time.Sleep(300 * time.Millisecond)
				}
			}
			result = object{"stopReason": "end_turn"}
		default:
			return
		}
		out.Encode(object{"jsonrpc": "2.0", "id": req.ID, "result": result})
	}
}
