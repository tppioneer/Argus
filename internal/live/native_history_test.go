package live

import (
	"argus.local/desktop/internal/agent"
	"encoding/json"
	"testing"
)

func TestNativeHistoryLink(t *testing.T) {
	root := t.TempDir()
	s, e := open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	r := nativeRow{project: useDefaultProject(t, s), info: agent.Installation{Agent: "opencode-acp", Path: "fixture"}, namespace: "store", profile: "profile", thread: "native01", coverage: "full", title: "讨论", items: []Item{{ID: "one", Role: "user", Text: "继续", State: "recorded"}}}
	id, e := s.bindNative(r, "", 0)
	if e != nil {
		t.Fatal(e)
	}
	if e = s.DetachNative(id); e != nil {
		t.Fatal(e)
	}
	Close(s)
	s, e = open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	rows, e := s.ListDetachedNative()
	if e != nil || len(rows) != 1 || rows[0].ID != id || rows[0].Title != r.title || rows[0].Project != r.project.Directory || rows[0].Agent != r.info.Agent {
		t.Fatal(rows, e)
	}
	if preview, err := s.ArchivePreview(); err != nil || len(preview) != 0 {
		t.Fatal(preview, err)
	}
	r.items = append(r.items, Item{ID: "two", Role: "assistant", Text: "完成", State: "complete"})
	got, e := s.bindNative(r, id, s.sessions[id].seq)
	if e != nil || got != id || len(s.sessions[id].Items) != 2 || s.sessions[id].Detached {
		t.Fatal(got, e)
	}
	if rows, e = s.ListDetachedNative(); e != nil || len(rows) != 0 {
		t.Fatal(rows, e)
	}
}

// A native answered question is one ordinary user record, even when delivered in chunks.
func TestCodexRecordedReplyImportAndResume(t *testing.T) {
	row := nativeRow{project: Project{Directory: t.TempDir()}, thread: "thread", sourceID: "project", provider: "local", info: agent.Installation{Agent: "codex"}}
	start := "<send_user_message_question_reply>\n"
	body := `[{"question":"希望使用哪种展示方式？","answer":"列表","questionItemId":"q1"}]` + "\n</send_user_message_question_reply>"
	msg := nativeItem{ID: "message", Type: "userMessage", Content: []struct{ Type, Text string }{{"text", start}, {"text", body}}}
	turns := []turn{{ID: "turn", Status: "completed", Items: []nativeItem{msg}}}
	call := func(_ string, method string, _ object, out any) bool {
		thread := codexRecord{ID: row.thread, ProjectID: row.sourceID, Cwd: row.project.Directory, ModelProvider: row.provider, Turns: turns}
		return method == "thread/read" && json.Unmarshal(encode(object{"thread": thread}), out) == nil
	}
	if why := readCodex(call, &row); why != "" || len(row.items) != 1 {
		t.Fatal(why, row.items)
	}
	a := newSession()
	a.Thread = row.thread
	a.put(row.items[0])
	a.link = &link{recovery: &threadRecovery{}}
	if _, _, why := a.acceptHistory(turns, ""); why != "" {
		t.Fatal(why)
	}
	if len(a.Items) != 1 || a.Items[0].Role != "user" || a.Items[0].Text != start+body || a.Items[0].Turn != "turn" || a.waiting() || a.link.added {
		t.Fatal(a.Items)
	}
}
