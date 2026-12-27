package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
)

func TestDshWorker(t *testing.T) {
	bin := os.Getenv("ARGUS_TEST_DSH_BIN")
	if bin == "" {
		t.Skip("requires official DSH installation")
	}
	root := t.TempDir()
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
	exe := filepath.Join(bin, "..", "@deepseek-ai", "dsh", "lib", "bin.js")
	frame, e := os.ReadFile("testdata/dsh.sse")
	if e != nil {
		t.Fatal(e)
	}
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct{ Tools []struct{ Name string } }
		json.NewDecoder(r.Body).Decode(&req)
		w.Header().Set("Content-Type", "text/event-stream")
		if len(req.Tools) > 0 {
			n := calls.Add(1)
			if n == 1 {
				t.Log(req.Tools)
			}
			if n <= 5 || n == 7 {
				if n == 7 {
					n = 6
				}
				tool := []string{"repo_search", "repo_read", "repo_edit", "repo_edit", "repo_check", "repo_read"}[n-1]
				args := []object{{"query": "answer"}, {"path": "calc.go"}, {"path": "calc.go", "before": "answer = 1", "after": "answer = 2"}, {"path": "notes.txt", "after": "answer = 2", "before": ""}, {"path": "calc.go"}, {"path": "notes.txt"}}[n-1]
				for _, it := range req.Tools {
					if !strings.HasSuffix(it.Name, tool) {
						continue
					}
					emitDshCall(w, n, it.Name, args)
					return
				}
			}
		}
		fmt.Fprintln(w, string(frame))
	}))
	defer srv.Close()
	t.Setenv("DEEPSEEK_API_KEY", "local-only")
	t.Setenv("DEEPSEEK_BASE_URL", srv.URL)
	info := inspectDSH(context.Background(), agent.Installation{Agent: "dsh", Path: exe})
	if !info.Features.WorkerTools {
		t.Fatal(info.Version, info.Tools, info.Reason)
	}
	workerACPScenario(t, root, exe, info, srv.URL)
}

func emitDshCall(w http.ResponseWriter, n int32, name string, args object) {
	emit := func(o object) { fmt.Fprintf(w, "data: %s\n\n", encode(o)) }
	emit(object{"type": "message_start", "message": object{"id": fmt.Sprintf("msg_%d", n), "type": "message", "role": "assistant", "content": []object{}, "model": "deepseek-v4-flash", "usage": object{"input_tokens": 1, "output_tokens": 0}}})
	emit(object{"type": "content_block_start", "index": 0, "content_block": object{"type": "tool_use", "id": fmt.Sprintf("call_%d", n), "name": name, "input": object{}}})
	emit(object{"type": "content_block_delta", "index": 0, "delta": object{"type": "input_json_delta", "partial_json": string(encode(args))}})
	emit(object{"type": "content_block_stop", "index": 0})
	emit(object{"type": "message_delta", "delta": object{"stop_reason": "tool_use", "stop_sequence": nil}, "usage": object{"output_tokens": 2}})
	emit(object{"type": "message_stop"})
}
