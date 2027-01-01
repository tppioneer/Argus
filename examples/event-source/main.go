// Demonstrates the independent stdio producer contract. No Argus imports.
package main

import (
	"encoding/json"
	"os"
)

func main() {
	in, out := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
	var init struct {
		Method string
		ID     int
		Params struct{ Protocol int }
	}
	if in.Decode(&init) != nil || init.Method != "initialize" || init.Params.Protocol != 1 {
		return
	}
	if out.Encode(map[string]any{"jsonrpc": "2.0", "id": init.ID, "result": map[string]int{"protocol": 1}}) != nil {
		return
	}
	event := map[string]string{"eventId": "message-1", "revision": "1", "type": "mention", "actor": "example", "threadId": "dev/1", "resource": "im/dev/1", "summary": "请核对导出顺序", "occurredAt": "2027-01-01T09:00:00Z"}
	if out.Encode(map[string]any{"jsonrpc": "2.0", "method": "event", "id": 2, "params": event}) != nil {
		return
	}
	var reply struct {
		ID     int
		Result struct{ Receipt, Status string }
	}
	if in.Decode(&reply) != nil || reply.ID != 2 || reply.Result.Receipt == "" {
		return
	}
	// Replace this wait with an IM listener. Keep input available for shutdown.
	var msg json.RawMessage
	for in.Decode(&msg) == nil {
	}
}
