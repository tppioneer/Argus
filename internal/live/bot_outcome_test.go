package live

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestTransferredGoal(t *testing.T) {
	task := Task{Sources: []int{1}, Handoff: &TaskTransfer{Stage: "transferred", Note: "请给出前三页的范围和交接编号。"}}
	b := Batch{Sources: []string{"分析分页遗漏原因。"}}
	goal := b.goal(task)
	if !strings.Contains(goal, task.Handoff.Note) || !strings.Contains(goal, b.Sources[0]) {
		t.Fatal(goal)
	}
}

func TestGoalReview(t *testing.T) {
	b := Batch{ID: "batch", ConversationID: "topic", Version: 1, Authorization: "approved", State: "done", Sources: []string{"分析 0.1 + 0.2 不等于 0.3 的原因，给出验证建议。"}}
	task := Task{ID: "amount", State: "analyzed", Mode: "read", Sources: []int{1}, SessionID: "worker", ExecutionID: "run", Attempt: "attempt", ResultID: "reply", Summary: "二进制浮点精度有限，可对照定点数验证。未覆盖所有情况。"}
	b.Tasks = []Task{task}
	w := synthesis{ids: []string{task.ID}, batch: b.ID, conversation: b.ConversationID}
	w.key = b.conditionKey(w.ids, "results", []string{task.ID, task.ExecutionID, task.receiptKey()})
	prompt := w.build(b)
	if !strings.Contains(prompt, b.Sources[0]) || !strings.Contains(prompt, task.Summary) {
		t.Fatal(prompt)
	}
	var result citedReport
	if json.Unmarshal([]byte(w.validate(`{"reviews":[{"index":1,"verdict":"noted","text":"可对照定点数核实浮点精度影响","note":"尚未运行"}]}`)), &result) != nil || len(result.Findings) != 1 || result.Findings[0].Refs[0].ResultID != task.ResultID {
		t.Fatal(result)
	}
	w.apply(&b)
	if !b.Tasks[0].satisfied() || len(w.actions) != 0 {
		t.Fatal(b.Tasks[0].Outcome)
	}
}

// Use all the source indexes on this particular wake, including subset wakes.
func reviewFixture(body []byte) string {
	var req struct {
		Input []struct{ Content []struct{ Text string } }
	}
	_ = json.Unmarshal(body, &req)
	var rows []object
	for _, in := range req.Input {
		for _, part := range in.Content {
			if !strings.Contains(part.Text, "ARGUS_EVIDENCE_V1") {
				continue
			}
			for _, line := range strings.Split(part.Text, "\n") {
				var refs []struct{ Index int }
				if strings.HasPrefix(line, "[{") && json.Unmarshal([]byte(line), &refs) == nil {
					for _, r := range refs {
						rows = append(rows, object{"index": r.Index, "verdict": "met", "text": "已核对任务依据", "note": ""})
					}
				}
			}
		}
	}
	return string(encode(object{"reviews": rows}))
}

// The fixture models a normal two-turn task. The second reply supplies the
// requested experiment in the original session, then the reviewer closes it.
func TestGoalSupplement(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_CODEX")
	if exe == "" {
		t.Skip("requires Codex CLI")
	}
	var turns, reviews atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/responses") {
			http.NotFound(w, r)
			return
		}
		raw, _ := io.ReadAll(r.Body)
		n := turns.Add(1)
		msg := "可能为二进制浮点表示误差。"
		if strings.Contains(string(raw), "ARGUS_EVIDENCE_V1") {
			if reviews.Add(1) == 1 {
				msg = `{"reviews":[{"index":1,"verdict":"missing","text":"已说明浮点误差","note":"请补充验证方法"}]}`
			} else {
				msg = reviewFixture(raw)
			}
		} else if strings.Contains(string(raw), "主控复核补充") {
			msg += "打印高精度结果，与定点计算对照。"
		}
		emitWorkerReply(w, n, "", nil, msg)
	}))
	defer srv.Close()
	home := t.TempDir()
	t.Setenv("CODEX_HOME", home)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("CODEX_API_KEY", "")
	cfg := fmt.Sprintf("model = \"gpt-5.4\"\nmodel_provider=\"local_fixture\"\n[model_providers.local_fixture]\nname=\"Argus\"\nbase_url=%q\nwire_api=\"responses\"\n", srv.URL+"/v1")
	if e := os.WriteFile(filepath.Join(home, "config.toml"), []byte(cfg), 0600); e != nil {
		t.Fatal(e)
	}
	s, e := open(t.TempDir(), []string{exe})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	bot := ProjectBot{ID: uid(), Name: "核对", ProjectID: useDefaultProject(t, s).ID, Program: exe, Revision: 1}
	if _, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,?,?)", bot.ID, bot.ProjectID, 1, string(encode(bot))); e != nil {
		t.Fatal(e)
	}
	c, e := s.OpenBotConversation(bot.ID)
	if e != nil {
		t.Fatal(e)
	}
	in := PlanIntent{ID: uid(), ConversationID: c.ID, BotID: bot.ID, Text: "请立即派发一项只读分析，仅根据材料解释 0.1+0.2 与 0.3 比较差异并给验证方法"}
	if _, e = s.db.Exec("INSERT INTO bot_messages(id,conversation,kind,body) VALUES(?,?,'user',?)", in.ID, c.ID, in.Text); e != nil {
		t.Fatal(e)
	}
	m := coordinator{input: in, host: s, bot: bot.ID, conversation: c.ID, project: bot.ProjectID, sources: botSources(in.Text), run: uid()}
	reply, e := m.createTasks(encode(object{"source": "current", "dispatchRead": object{"intentRef": in.ID}, "Tasks": []Task{{Title: "金额比较", Reason: "浮点数", Sources: []int{1}, Checks: []string{"解释差异并给验证方法"}}}}))
	if e != nil || reply["status"] != "accepted" {
		t.Fatal(e, reply)
	}
	for until := time.Now().Add(35 * time.Second); ; time.Sleep(40 * time.Millisecond) {
		rows, err := s.BotBatches(bot.ID)
		if err != nil {
			t.Fatal(err)
		}
		u := rows[0].Tasks[0]
		if u.satisfied() {
			if turns.Load() != 4 || reviews.Load() != 2 || len(u.Follows) != 1 || u.Follows[0].SessionID != u.SessionID || u.Follows[0].State != "review" || !strings.Contains(u.Summary, "定点") {
				t.Fatal(u)
			}
			var users int
			if err = s.db.QueryRow("SELECT count(*) FROM bot_messages WHERE conversation=? AND kind='user'", c.ID).Scan(&users); err != nil || users != 1 {
				t.Fatal(users, err)
			}
			return
		}
		if time.Now().After(until) {
			t.Fatal(u.State, u.Summary, u.Outcome, turns.Load(), rows[0].Notice)
		}
	}
}
