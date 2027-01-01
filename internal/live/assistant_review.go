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

var editOnly = regexp.MustCompile("(?i)^(请|麻烦|只|仅|帮我|please|just|only|\\s)*(润色|翻译|改写|校对|纠正错别字|polish|translate|rephrase|proofread)")
var engineeringWork = regexp.MustCompile("(?i)(修复|实现|提交|验证|测试|排查|部署|仓库|需求|升级|设计|重构|代码|核实|核对|分析|[{}]|https?://|\\b(test|fix|code|verify|deploy|review|repo|build|implement)\\b)")

func localEdit(goal, reply string) bool {
	return utf8.RuneCountInString(goal) <= 240 && utf8.RuneCountInString(reply) <= 160 &&
		editOnly.MatchString(strings.TrimSpace(goal)) && !engineeringWork.MatchString(goal+" "+reply)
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

var lineCitation = regexp.MustCompile(`([A-Za-z0-9_./-]+\.(?:go|tsx?|js|py|rs|md|css|java|cpp|cs))(?::|#L)([0-9]+)`)
var ticket = regexp.MustCompile("\\b[A-Z][A-Z0-9]{1,9}-[0-9]+\\b|\\b[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+\\b")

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
	for _, tag := range ticket.FindAllString(f.Text, -1) {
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
