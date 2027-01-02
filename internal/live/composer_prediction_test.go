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
	"testing"
	"time"
)

func TestComposerPrediction(t *testing.T) {
	a := newSession()
	a.ID, a.ProjectID = uid(), uid()
	a.Items = []Item{{Role: "user", State: "complete", Text: "修复支付回调"}, {Role: "assistant", State: "complete", Text: "已修复，测试通过"}}
	s := &Service{sessions: map[string]*session{a.ID: a}}
	for range 3 {
		other := newSession()
		other.ID, other.ProjectID = uid(), a.ProjectID
		other.learning = &habitSample{Stage: habitStage("测试通过"), Action: habitAction("创建 PR"), At: time.Now().Unix(), execution: "turn"}
		other.learn("turn")
		s.sessions[other.ID] = other
	}
	prompt := s.predictionPrompt(a, "verified")
	const answer = "请创建 PR"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Model    string
			Messages []struct{ Content string }
		}
		if r.Header.Get("Authorization") != "Bearer fixture" || r.URL.Path != "/v1/chat/completions" || json.NewDecoder(r.Body).Decode(&request) != nil || request.Model != "small" || len(request.Messages) != 1 || !strings.Contains(request.Messages[0].Content, "open PR") || !strings.Contains(request.Messages[0].Content, "已修复，测试通过") {
			t.Error("forecast request")
		}
		json.NewEncoder(w).Encode(object{"model": "small", "usage": object{"prompt_tokens": 10, "completion_tokens": 4, "total_tokens": 14}, "choices": []object{{"finish_reason": "stop", "message": object{"content": answer}}}})
	}))
	defer server.Close()
	t.Setenv("ARGUS_TEST_PREDICT", "fixture")
	target := predictionTarget{base: server.URL + "/v1", model: "small", env: "ARGUS_TEST_PREDICT"}
	var sample predictionAttempt
	if got := target.complete(context.Background(), prompt, &sample); got != answer {
		t.Fatal(got)
	}
	checkPredictionUsage(t, sample)
}

// Optional native run against a throwaway profile and a loopback provider.
func TestComposerPredictionOpenCode(t *testing.T) {
	path := os.Getenv("ARGUS_TEST_PREDICTION_OPENCODE")
	if path == "" {
		t.Skip("set ARGUS_TEST_PREDICTION_OPENCODE to a native OpenCode 1.x executable")
	}
	root := t.TempDir()
	for _, key := range []string{"HOME", "USERPROFILE", "XDG_DATA_HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "XDG_CACHE_HOME"} {
		t.Setenv(key, root)
	}
	t.Setenv("OPENCODE_CONFIG_CONTENT", "")
	t.Setenv("OPENCODE_CONFIG", "")
	t.Setenv("OPENCODE_CONFIG_DIR", "")
	data := filepath.Join(root, "opencode")
	if err := os.MkdirAll(data, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(data, "auth.json"), encode(object{"local": object{"type": "api", "key": "fixture"}}), 0600); err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Model string
			Tools []object
		}
		if r.Header.Get("Authorization") != "Bearer fixture" || json.NewDecoder(r.Body).Decode(&request) != nil || request.Model != "tiny" || len(request.Tools) > 0 {
			t.Error("native prediction request")
		}
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprint(w, "data: "+string(encode(object{"usage": object{"prompt_tokens": 10, "completion_tokens": 4, "total_tokens": 14}, "id": "fixture", "object": "chat.completion.chunk", "model": "tiny", "created": 12345, "choices": []object{{"index": 0, "delta": object{"role": "assistant", "content": "请运行测试"}, "finish_reason": "stop"}}}))+"\n\ndata: [DONE]\n\n")
	}))
	defer server.Close()
	cfg := object{"provider": object{"local": object{"npm": "@ai-sdk/openai-compatible", "options": object{"baseURL": server.URL + "/v1"}, "models": object{"tiny": object{}}}}}
	if err := os.WriteFile(filepath.Join(data, "opencode.json"), encode(cfg), 0600); err != nil {
		t.Fatal(err)
	}
	i := agent.Installation{Agent: "opencode-acp", Path: path, Version: "1.19.6"}
	target := predictionProvider(i, "local/tiny")
	target.installation = i
	if target.kind != "acp" {
		t.Fatal("prediction provider")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	var sample predictionAttempt
	if got := target.predictOpen(ctx, t.TempDir(), predictionPrompt+"已修复回调", &sample); got != "请运行测试" {
		t.Fatalf("received %q", got)
	}
	checkPredictionUsage(t, sample)
}

func TestComposerPredictionIndependentCodex(t *testing.T) {
	s, _, _, _ := assistantFixture(t)
	defer Close(s)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	var sample predictionAttempt
	got := isolatedCodex(ctx, os.Getenv("ARGUS_TEST_CODEX"), t.TempDir(), "argus", "gpt-5.4", predictionPrompt+"已在支付回调中加入幂等检查，还没有运行单元测试。", &sample)
	if got != "请运行支付回调的单元测试。" {
		t.Fatalf("independent Codex result %q", got)
	}
	checkPredictionUsage(t, sample)
}

func checkPredictionUsage(t *testing.T, p predictionAttempt) {
	t.Helper()
	if !p.replied || p.Input == nil || *p.Input != 10 || p.Output == nil || *p.Output != 4 || p.Total == nil || *p.Total != 14 {
		t.Fatalf("prediction receipt %s", encode(p.Prediction))
	}
}
