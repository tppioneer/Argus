package live

import (
	"argus.local/desktop/internal/agent"
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"os"
	"os/exec"
	"testing"
)

func prepareAgyWorkerPeer(s *Service) {
	s.connection = func(ctx context.Context, n *nativeTurn) *exec.Cmd {
		cmd := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestAgyWorker$")
		cmd.Env = append(os.Environ(), "ARGUS_WORKER_PEER=1")
		cmd.Dir = n.root
		return cmd
	}
	s.catalog = agent.New(agyFixture{})
}

// Only the ACP peer is simulated. Exercise session/new to the real read
// endpoint, then verify that the per-turn receipt reaches the task.
func TestAgyWorker(t *testing.T) {
	if os.Getenv("ARGUS_WORKER_PEER") != "1" {
		root := t.TempDir()
		t.Setenv("HOME", root)
		t.Setenv("USERPROFILE", root)
		workerACPScenario(t, root, os.Args[0], agent.Installation{Agent: "agy", Path: os.Args[0]}, "")
		return
	}
	enc, dec := json.NewEncoder(os.Stdout), json.NewDecoder(os.Stdin)
	var msg struct {
		ID     int
		Method string
		Params struct {
			MCPServers []struct {
				URL     string
				Headers []struct{ Name, Value string }
			}
		}
	}
	read := func() {
		if dec.Decode(&msg) != nil {
			os.Exit(1)
		}
	}
	reply := func(result object) { enc.Encode(object{"jsonrpc": "2.0", "id": msg.ID, "result": result}) }
	read()
	reply(object{"protocolVersion": 1, "agentCapabilities": object{"mcpCapabilities": object{"http": true}}})
	read()
	server := msg.Params.MCPServers[0]
	reply(object{"sessionId": "thread", "configOptions": []object{{"id": "model", "currentValue": "fixture"}}})
	read()
	req, _ := http.NewRequest("POST", server.URL, bytes.NewReader(encode(object{"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": object{"name": "repo_read", "arguments": object{"path": "calc.go"}}})))
	for _, h := range server.Headers {
		req.Header.Set(h.Name, h.Value)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		os.Exit(1)
	}
	var receipt struct {
		Result struct{ StructuredContent object }
	}
	if json.NewDecoder(res.Body).Decode(&receipt) != nil || !bytes.Contains(encode(receipt.Result.StructuredContent), []byte("answer = 1")) {
		os.Exit(1)
	}
	res.Body.Close()
	enc.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": "thread", "update": object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": "calc.go 中的常量为 1。"}}}})
	reply(object{"stopReason": "end_turn"})
	os.Exit(0)
}
