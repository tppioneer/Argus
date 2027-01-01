package live

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
)

func TestReviewReplyReadback(t *testing.T) {
	var writes atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var msg struct {
			Method, ID string
			Params     struct {
				Name      string
				Arguments map[string]string
			}
		}
		if json.NewDecoder(r.Body).Decode(&msg) != nil {
			w.WriteHeader(400)
			return
		}
		result := object{}
		switch msg.Method {
		case "initialize":
			result["protocolVersion"] = "2025-06-18"
		case "tools/list":
			result["tools"] = []object{{"name": "lookup", "x-argus-operation": "readback"}, {"name": "respond", "x-argus-operation": "reply"}}
		case "tools/call":
			args := msg.Params.Arguments
			if msg.Params.Name == "respond" && args["expectedRevision"] == "1" && args["message"] == "已复验" {
				writes.Add(1)
			}
			proof := businessProof{Revision: "1", Resource: args["resource"]}
			if writes.Load() > 0 {
				proof.Revision = "2"
				proof.Receipt = "reply-17"
				proof.Request = args["requestId"]
			}
			result["structuredContent"] = proof
		}
		json.NewEncoder(w).Encode(object{"jsonrpc": "2.0", "id": msg.ID, "result": result})
	}))
	defer srv.Close()
	peer, err := connectBotSource(t.Context(), botSource{BotToolService: BotToolService{Transport: "HTTP"}, config: object{"url": srv.URL}})
	if err != nil {
		t.Fatal(err)
	}
	defer peer.close()
	p := effectPlan{EffectReceipt: EffectReceipt{Kind: "reply", ID: uid(), Resource: "!12", Revision: "1", ReadTool: "lookup", WriteTool: "respond"}, input: EffectRequest{Message: "已复验"}, event: sourceEvent{ID: "comment-1"}}
	if r, err := readEffect(peer, p.EffectReceipt); err != nil || r.Revision != "1" {
		t.Fatal(err)
	}
	p.performWrite(peer)
	if writes.Load() != 1 || p.Proof != "reply-17" || p.State != "done" {
		t.Fatal(p.Proof)
	}
}
