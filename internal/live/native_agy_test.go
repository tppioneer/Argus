package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"testing"
	"time"
)

type agyHistoryFixture struct{ agyFixture }

func (agyHistoryFixture) Inspect(_ context.Context, i agent.Installation) agent.Installation {
	i.Version = "fixture"
	i.Protocol = "ACP v1"
	return i
}
func TestAgyHistory(t *testing.T) {
	if os.Getenv("ARGUS_HISTORY_ACP") == "1" {
		decoder, encoder := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
		for {
			var request struct {
				ID     int
				Method string
				Params struct{ Cwd, SessionID, Value string }
			}
			if decoder.Decode(&request) != nil {
				os.Exit(0)
			}
			event := func(role, text string) {
				encoder.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": "original", "update": object{"sessionUpdate": role + "_message_chunk", "content": object{"type": "text", "text": text}}}})
			}
			var data object
			switch request.Method {
			case "initialize":
				data = object{"protocolVersion": 1, "agentInfo": object{"name": "Antigravity ACP Server"}, "agentCapabilities": object{"loadSession": true, "sessionCapabilities": object{"list": object{}, "resume": object{}}}}
			case "session/list":
				data = object{"sessions": []object{{"sessionId": "original", "cwd": request.Params.Cwd, "title": "上次讨论"}}}
			case "session/load", "session/resume":
				if request.Params.SessionID != "original" {
					os.Exit(1)
				}
				if request.Method == "session/load" {
					event("user", "分析")
					event("agent", "初步结论")
				}
				data = object{"configOptions": []object{{"id": "model", "currentValue": "fixture", "options": []object{{"value": "fixture"}, {"value": "fixture-two"}}}}}
			case "session/set_config_option":
				data = object{"configOptions": []object{{"id": "model", "currentValue": request.Params.Value}}}
			case "session/prompt":
				if request.Params.SessionID != "original" {
					os.Exit(1)
				}
				event("agent", "接续结论")
				data = object{"stopReason": "end_turn"}
			default:
				os.Exit(1)
			}
			encoder.Encode(object{"jsonrpc": "2.0", "id": request.ID, "result": data})
		}
	}
	old := channelFor("agy")
	testChannel := old
	defer func() { directory().channels["agy"] = old }()
	testChannel.link = linkedACP{old.link.name, func(ctx context.Context, path, root, cwd string) (*exec.Cmd, string, error) {
		cmd := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestAgyHistory$")
		cmd.Env = append(os.Environ(), "ARGUS_HISTORY_ACP=1")
		cmd.Dir = root
		return cmd, "fixture", nil
	}}
	directory().channels["agy"] = testChannel
	s, err := open(t.TempDir(), []string{})
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	s.catalog = agent.New(agyHistoryFixture{})
	p := useDefaultProject(t, s)
	rows, e := s.DiscoverNative("agy", os.Args[0], p.ID)
	if e != nil || len(rows) != 1 {
		t.Fatal(e, rows)
	}
	id, e := s.LinkNative(rows[0].Token)
	if e != nil {
		t.Fatal(e)
	}
	if e = s.DetachNative(id); e != nil {
		t.Fatal(e)
	}
	if e = s.RestoreNative(id); e != nil {
		t.Fatal(e)
	}
	if a := s.sessions[id]; a.Detached || a.Thread != "original" || len(dialogue(a.Items)) != 2 || len(s.sessions) != 1 {
		t.Fatal("expected the original conversation and its two messages")
	}
	if e = s.SetSessionModel(id, "fixture-two"); e != nil {
		t.Fatal(e)
	}
	_, e = s.Dispatch(Command{Action: "send", ID: uid(), Agent: "agy", ProjectID: p.ID, Directory: p.Directory, Session: id, Program: os.Args[0], Text: "继续"})
	if e != nil {
		t.Fatal(e)
	}
	for end := time.Now().Add(12 * time.Second); time.Now().Before(end); {
		snap, _ := s.Snapshot()
		a := snap.Sessions[0]
		if a.State == "ready" && len(a.Messages) == 4 && a.Messages[3].Text == "接续结论" && a.Thread == "original" && a.Messages[3].Model == "fixture-two" {
			return
		}
		time.Sleep(30 * time.Millisecond)
	}
	t.Fatal("await original ACP receipt")
}
