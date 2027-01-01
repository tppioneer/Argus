package live

import (
	"database/sql"
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"
)

// This row is part of the receipt-offset transaction. A volatile timer is
// only a wakeup, never the sole record of work waiting for a model.
type pendingReview struct {
	Session, Execution string
	Revision           int64
}

func queueReview(tx *sql.Tx, project string, p pendingReview) error {
	_, err := tx.Exec("INSERT OR REPLACE INTO assistant_activity(project,id,data) VALUES(?,?,?)", project, "pending/"+p.Session, string(encode(p)))
	return err
}
func settleReview(tx *sql.Tx, project string, p pendingReview) error {
	_, err := tx.Exec("DELETE FROM assistant_activity WHERE project=? AND id=? AND data=?", project, "pending/"+p.Session, string(encode(p)))
	return err
}
func (s *Service) pendingReviews(id string, c AssistantConfig, subjects []*subjectEvidence) (map[string]string, error) {
	waiting := map[string]string{}
	if !c.contextEnabled() || c.Mode != "assist" {
		return waiting, nil
	}
	valid := map[string]string{}
	for _, x := range subjects {
		if x.result != "" && !x.Followed && x.answer != "" {
			valid[x.ID] = x.execution
		}
	}
	rows, e := s.db.Query("SELECT data FROM assistant_activity WHERE project=? AND id LIKE 'pending/%'", id)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	for rows.Next() {
		var raw []byte
		var p pendingReview
		if e = rows.Scan(&raw); e != nil {
			return nil, e
		}
		if json.Unmarshal(raw, &p) == nil && p.Revision == c.Revision && p.Execution != "" && valid[p.Session] == p.Execution {
			waiting[p.Session] = p.Execution
		}
	}
	return waiting, rows.Err()
}

// Only the user can resume a review following an interruption. Never send
// to the source thread or charge for an automatic retry on restart.
func (s *Service) RetryProjectReviews(id string, revision int64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, h, e := s.evidenceScope(id, revision)
	if e != nil || h.run != nil || h.timer != nil || len(h.completed) > 0 {
		return stale
	}
	waiting, e := s.pendingReviews(id, h.config, s.subjects(id))
	if e != nil || len(waiting) == 0 {
		return stale
	}
	h.completed = waiting
	_, e = s.beginAnalysis(id, h, "")
	if e != nil {
		h.completed = nil
	}
	return e
}

const toolCheckQuestion = "检查项目助手只读工具"

func (r *assistantRun) missingTool() string {
	hint := "本轮未验证只读工具。请检查 Agent 的 MCP 支持后重试。"
	if r.config.Agent == "codex" {
		path := filepath.Join(filepath.Dir(r.config.Program), "codex-code-mode-host")
		if strings.HasSuffix(strings.ToLower(r.config.Program), ".exe") {
			path += ".exe"
		}
		if st, e := os.Stat(path); e != nil || !st.Mode().IsRegular() {
			return "本轮未验证只读工具。未在 Codex 旁找到 codex-code-mode-host，使用代码模式时请安装完整 CLI 后重试。"
		}
	}
	return hint
}

// Skip only a standalone transformation of one explicitly quoted text.
// Free-form and mixed requests always go through the ordinary review.
var singleEdit = regexp.MustCompile(
	`(?i)^(?:(?:请|帮我|只|仅|麻烦|please|only|just)\s*)*` +
		`(?:润色|改写|翻译|校对|polish|translate|rephrase|proofread)\s*` +
		`(?:这句|下列|以下|下面的|这段|一下|this|the following)?\s*(?:使用提示|文案|提示语|文本|文字|句子|sentence|text)?` +
		`(?:[，,、 ]*(?:保留(?:原意|含义)|[0-9]{1,3}字以内|不超过[0-9]{1,3}字))*[。:： ]*` +
		`(?:「[^「」\n]+」|“[^“”\n]+”|"[^"\n]+")[。.!！ ,，]*` +
		`(?:(?:只|仅)(?:回复|给出|输出|返回)(?:润色后的|修改后的|翻译后的)?(?:文案|文本|结果|正文|译文|句子)|(?:return|output) (?:only the (?:text|result)|text only))?` +
		`(?:[，,。 ]*(?:不做其他操作|不要解释|无需解释|无需说明|不加说明))?[。.!！ ]*$`)

func localEdit(a *session, x *subjectEvidence) bool {
	if a == nil || len(a.Changes) > 0 || utf8.RuneCountInString(x.goal) > 240 || utf8.RuneCountInString(x.answer) > 160 || !singleEdit.MatchString(x.goal) {
		return false
	}
	users, replies := 0, 0
	for i := len(a.Items) - 1; i >= 0; i-- {
		it := &a.Items[i]
		if it.ExecutionID != x.execution {
			continue
		}
		if len(it.Files) > 0 || len(it.References) > 0 {
			return false
		}
		switch it.Role {
		case "user":
			if strings.TrimSpace(it.Text) != x.goal {
				return false
			}
			users++
		case "assistant":
			if strings.TrimSpace(it.Text) != x.answer {
				return false
			}
			replies++
		default:
			return false
		}
	}
	return users == 1 && replies == 1
}
func (s *Service) quietEdit(project string, x *subjectEvidence, rev int64) error {
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if e = logHelper(tx, project, AssistantActivity{ID: "quiet/" + x.execution, Session: x.ID, Kind: "review", Level: "quiet", Text: "简短文字编辑 · 本地跳过，未调用助手模型"}); e != nil {
		return e
	}
	if e = settleReview(tx, project, pendingReview{x.ID, x.execution, rev}); e != nil {
		return e
	}
	return tx.Commit()
}

type sourceSpan struct {
	path       string
	start, end int
}

var lineCitation = regexp.MustCompile(`([A-Za-z0-9_./-]+\.(?:go|tsx?|js|py|rs|md|css|java|cpp|cs))(?::|#L|\s*第\s*)([0-9]+)`)
var assistantTicket = regexp.MustCompile("\\b[A-Z][A-Z0-9]{1,9}-[0-9]+\\b|\\b[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+\\b")

func (r *assistantRun) verifyAttribution(f *Finding) {
	for _, match := range lineCitation.FindAllStringSubmatch(f.Text, -1) {
		line, _ := strconv.Atoi(match[2])
		ok := false
		for _, ref := range f.Refs {
			got := r.spans[ref.SessionID]
			if (got.path == match[1] || !strings.Contains(match[1], "/") && filepath.Base(got.path) == match[1]) && got.start <= line && line <= got.end {
				ok = true
				break
			}
		}
		if !ok {
			f.Kind = "inference"
			f.Text = "行号未在引用中核实 · " + f.Text
			return
		}
	}
	if f.Kind == "gap" {
		return
	}
	for _, tag := range assistantTicket.FindAllString(f.Text, -1) {
		found := false
		for _, ref := range f.Refs {
			if r.origins[ref.SessionID][tag] {
				found = true
				break
			}
		}
		if !found {
			f.Kind = "inference"
			f.Text = "版本归属未核实 · " + f.Text
			return
		}
	}
}

func excerptRunes(text string, limit int) string {
	if utf8.RuneCountInString(text) <= limit {
		return text
	}
	return string([]rune(text)[:limit]) + "…"
}

// A gap supported solely by a supplied receipt is not a tool verification.
func (r *assistantRun) receiptOnly(report citedReport) bool {
	if r.question == toolCheckQuestion || len(report.Findings) == 0 {
		return false
	}
	for _, f := range report.Findings {
		if f.Kind != "gap" || len(f.Refs) != 1 || f.Refs[0].ExecutionID == "" {
			return false
		}
	}
	return true
}
