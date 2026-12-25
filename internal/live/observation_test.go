package live

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestOriginalBoardFeed(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	p := s.projects[0]
	v := sourceScope{SubscriptionSource: SubscriptionSource{Token: uid(), Agent: "opencode-acp", Selected: true}, Namespace: uid()}
	id := indexKey(v.Agent, v.Namespace, "thread")
	row := indexRecord{IndexItem: IndexItem{ID: id, Agent: v.Agent, Title: "接口确认"}, Source: v.Token, Namespace: v.Namespace, Thread: "thread"}
	prefs, err := s.preferences()
	if err != nil {
		t.Fatal(err)
	}
	if err = s.persistPlans([]*catalogPlan{{p: p, cfg: subscription{Auto: true, Sources: []sourceScope{v}}, rows: []indexRecord{row}}}, prefs, true); err != nil {
		t.Fatal(err)
	}
	b, err := s.SaveBoard(Board{Name: "研发", View: "auto", Members: []string{"i/" + id}})
	if err != nil {
		t.Fatal(err)
	}
	second, err := s.SaveBoard(Board{Name: "发布", View: "auto", Members: b.Members})
	if err != nil {
		t.Fatal(err)
	}
	sources, err := s.ObservationSources()
	if err != nil || len(sources) != 1 || sources[0].Count != 1 {
		t.Fatal(sources, err)
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/event":
			w.Header().Set("Content-Type", "text/event-stream")
			fmt.Fprint(w, "data: {\"type\":\"server.connected\"}\n\n")
			w.(http.Flusher).Flush()
			<-r.Context().Done()
		case "/session":
			_ = json.NewEncoder(w).Encode([]object{{"id": "thread", "directory": p.Directory}})
		case "/session/status":
			fmt.Fprint(w, `{"thread":{"type":"busy"}}`)
		case "/question":
			fmt.Fprint(w, `[{"id":"ask","sessionID":"thread"}]`)
		case "/permission":
			fmt.Fprint(w, "[]")
		}
	}))
	defer srv.Close()
	port, _ := strconv.Atoi(strings.Split(srv.URL, ":")[2])
	if err = s.SetObservation(v.Token, port, "", true); err != nil {
		t.Fatal(err)
	}
	defer s.SetObservation(v.Token, 0, "", false)
	until := time.Now().Add(5 * time.Second)
	for {
		d, err := s.ReadBoard(b.ID, "")
		if err != nil {
			t.Fatal(err)
		}
		if len(d.Upserts) == 1 && d.Upserts[0].Group == "wait" && d.Upserts[0].Source == "remote" && d.Upserts[0].Observed > 0 && d.Upserts[0].Request == "" {
			break
		}
		if time.Now().After(until) {
			t.Fatal(d)
		}
		time.Sleep(15 * time.Millisecond)
	}
	counts, err := s.BoardCounts()
	if err != nil || counts[second.ID]["wait"] != 1 {
		t.Fatal(counts, err)
	}
}

func TestOriginalActivitySignals(t *testing.T) {
	cache := t.TempDir()
	t.Setenv("LOCALAPPDATA", cache)
	t.Setenv("XDG_CACHE_HOME", cache)
	for _, ag := range []string{"agy", "zcode"} {
		v := observationScope{ObservationSource: ObservationSource{Directory: cache, Token: digest([]byte(uid())), Agent: ag}}
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		feed, snippet, err := hookFeed(v, func() []string { return []string{"thread"} })
		if err != nil || !json.Valid([]byte(snippet)) {
			cancel()
			t.Fatal(err)
		}
		done := make(chan bool, 1)
		go func() {
			defer close(done)
			feed(ctx, func(b samples, _ string, _ int64) {
				if len(b) == 0 {
					folder, _ := hookFolder(ag, v.Token)
					if _, err := os.Stat(filepath.Join(folder, hookKey(cache, "thread"), "lease")); err != nil {
						return
					}
					payload := object{"cwd": cache, "conversationId": "thread", "hookEventName": "PreInvocation"}
					if ag == "zcode" {
						payload = object{"cwd": cache, "session_id": "thread", "hook_event_name": "UserPromptSubmit"}
					}
					ObserveHook([]string{ag, v.Token}, bytes.NewReader(encode(payload)))
				} else {
					done <- b["thread"].group == "run"
					cancel()
				}
			})
		}()
		ok := <-done
		cancel()
		if !ok {
			t.Fatal(ag)
		}
	}
}

func TestOriginalHostSnapshot(t *testing.T) {
	dir := t.TempDir()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/connect":
			if r.URL.Query().Get("interactions") != "none" || r.URL.Query().Get("token") != "demo" {
				t.Error("launch grant")
			}
			http.SetCookie(w, &http.Cookie{Name: "host", Value: "sample", Path: "/"})
			w.WriteHeader(http.StatusFound)
		case "/api/session/list":
			var request struct{ RpcID, Method string }
			_, e := r.Cookie("host")
			if e != nil || json.NewDecoder(r.Body).Decode(&request) != nil || request.Method != "session/list" {
				t.Error("list")
			}
			rows := []object{{"cwd": dir, "sessionId": "sample", "running": true, "agentAvailable": true}}
			_ = json.NewEncoder(w).Encode(object{"type": "server-response", "rpcId": request.RpcID, "result": object{"ok": true, "value": object{"items": rows}}})
		}
	}))
	defer srv.Close()
	port, _ := strconv.Atoi(strings.Split(srv.URL, ":")[2])
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var observed sample
	feed := newServiceFeed(observationScope{ObservationSource: ObservationSource{Directory: dir, Agent: "dsh"}}, port, "demo")
	feed(ctx, func(b samples, _ string, _ int64) { observed = b["sample"]; cancel() })
	if observed.group != "run" {
		t.Fatal(observed)
	}
}

func TestOriginalCodexSnapshot(t *testing.T) {
	dir := t.TempDir()
	scope := observationScope{ObservationSource: ObservationSource{Directory: dir}, namespace: "home", profile: digest(encode([]string{"home", "chatgpt", "local"}))}
	batch := codexSnapshot(context.Background(), scope, func(_ context.Context, method string, _ object, out any) bool {
		if method == "account/read" {
			return json.Unmarshal([]byte(`{"account":{"type":"chatgpt"},"userId":"local"}`), out) == nil
		}
		if method != "thread/list" {
			t.Fatal(method)
		}
		status := object{"type": "active", "activeFlags": []string{"waitingOnApproval"}}
		return json.Unmarshal(encode(object{"data": []object{{"id": "thread", "cwd": dir, "status": status}}}), out) == nil
	})
	if batch["thread"].phase != "等待审批" {
		t.Fatal(batch)
	}
}
