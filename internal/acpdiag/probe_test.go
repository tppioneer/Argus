package acpdiag

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// This stdio peer runs in a separate test process, with its own temporary
// workspace. Persist the first turn exactly as an external Agent would.
func TestDiagnosticPeer(t *testing.T) {
	if os.Getenv("ARGUS_DIAGNOSTIC_FIXTURE") != "1" {
		t.Skip("only started by the diagnostic walkthrough")
	}
	dec, enc := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
	const thread = "private-thread"
	for {
		var q struct {
			ID     int
			Method string
			Params struct {
				SessionID, Value string
				Prompt           []struct{ Text string }
			}
		}
		if dec.Decode(&q) != nil {
			os.Exit(0)
		}
		if trace := os.Getenv("ARGUS_DIAGNOSTIC_TRACE"); trace != "" {
			f, e := os.OpenFile(trace, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
			if e != nil {
				os.Exit(2)
			}
			f.WriteString(q.Method + "\n")
			f.Close()
		}
		model := "private-default"
		if q.Params.Value != "" {
			model = q.Params.Value
		}
		result := object{"sessionId": thread, "configOptions": []object{{"id": "model", "currentValue": model, "options": []object{{"value": "private-default"}, {"value": "private-alternate"}}}}}
		switch q.Method {
		case "initialize":
			result = object{"protocolVersion": 1, "agentInfo": object{"name": "private-machine", "version": "private-version"}, "agentCapabilities": object{"sessionCapabilities": object{"list": object{}, "resume": object{}}, "mcpCapabilities": object{"http": true}}}
		case "session/new", "session/resume", "session/set_config_option":
		case "session/list":
			result = object{"sessions": []object{{"sessionId": thread, "title": "private-title"}}}
		case "session/prompt":
			text := q.Params.Prompt[0].Text
			code := regexp.MustCompile("[0-9a-f]{12}").FindString(text)
			answer := "OK"
			if code != "" {
				if os.WriteFile("memory", []byte(code), 0600) != nil {
					os.Exit(2)
				}
			} else {
				saved, err := os.ReadFile("memory")
				if err != nil {
					os.Exit(2)
				}
				answer = string(saved)
			}
			for _, piece := range []string{answer[:1], answer[1:]} {
				enc.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": thread, "update": object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": piece}}}})
			}
			result = object{"stopReason": "end_turn"}
		default:
			os.Exit(3)
		}
		enc.Encode(object{"jsonrpc": "2.0", "id": q.ID, "result": result})
	}
}
func TestDiagnosticJourney(t *testing.T) {
	exe, e := os.Executable()
	if e != nil {
		t.Fatal(e)
	}
	trace := filepath.Join(t.TempDir(), "trace")
	t.Setenv("ARGUS_DIAGNOSTIC_FIXTURE", "1")
	t.Setenv("ARGUS_DIAGNOSTIC_TRACE", trace)
	o := Options{Exe: exe, Args: []string{"-test.run=^TestDiagnosticPeer$"}}
	r := Run(context.Background(), o, nil)
	methods, _ := os.ReadFile(trace)
	if r.Result != "completed" || r.Prompts != 0 || string(methods) != "initialize\n" {
		t.Fatal(r)
	}
	o.local = new(Local)
	o.Active = true
	o.SwitchTo = "private-alternate"
	r = Run(t.Context(), o, nil)
	data := string(r.JSON())
	reportFile := filepath.Join(t.TempDir(), "report.json")
	if ok, err := saveReport(reportFile, r.JSON()); err != nil || !ok {
		t.Fatal("save", err)
	}
	saved, err := os.ReadFile(reportFile)
	if err != nil || string(saved) != data || o.local.Name != "private-machine" || len(o.local.Models) != 2 {
		t.Fatal("report preview and local details")
	}

	if r.Result != "completed" || r.Prompts != 2 || strings.Contains(data, "private-") || strings.Contains(data, filepath.Base(exe)) || strings.Contains(data, "TestDiagnosticPeer") {
		t.Fatal("active report")
	}
	checked := map[string]string{}
	for _, c := range r.Checks {
		checked[c.Key] = c.Status
	}
	for _, key := range []string{"first", "second", "restore", "memory", "switch", "reset", "history"} {
		if checked[key] != "passed" {
			t.Fatal(key, checked[key])
		}
	}
	if checked["first_stream"] != "observed" || checked["second_stream"] != "observed" {
		t.Fatal("missing stream")
	}
	methods, _ = os.ReadFile(trace)
	if strings.Count(string(methods), "initialize\n") != 3 || strings.Count(string(methods), "session/prompt\n") != 2 {
		t.Fatal("unexpected number of requests")
	}
}
