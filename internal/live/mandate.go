package live

import (
	"regexp"
	"slices"
	"strings"
)

// TaskMandate is minted from an explicit user instruction, a card action, or a verified claim within a standing work scope.
// Copies in bot_revisions retain the original selection across later additions.
type TaskMandate struct {
	SyncTarget                                                                                   bool `json:",omitempty"`
	ID, IntentRef, Source, ProjectID, RepoKey, BotID, ConversationID, BatchID, TaskID            string
	SelectionDigest, GoalDigest, Worker, Installation, Outcome, Branch, Target, Origin, Baseline string
	PlanVersion, ScopeRevision, Budget                                                           int
}
type TaskContext struct {
	MandateID, Attempt, ExecutionID, SessionID, Agent, Model, Thread, Workspace, Baseline string
}

func (b Batch) grantTask(t *Task, ids []string, source, ref string) {
	if b.Contract != 1 || t.Mode == "" {
		return
	}
	selected := slices.Clone(ids)
	slices.Sort(selected)
	rev := 1
	if t.Mandate != nil {
		rev = t.Mandate.ScopeRevision + 1
	}
	outcome := map[string]string{"read": "analyze", "verify": "local", "commit": "commit", "push": "push", "mr": "review"}[t.Mode]
	m := TaskMandate{IntentRef: ref, Source: source, ProjectID: b.ProjectID, RepoKey: b.RepoKey, BotID: b.BotID, ConversationID: b.ConversationID, BatchID: b.ID, TaskID: t.ID, PlanVersion: b.Version, ScopeRevision: rev, SelectionDigest: digest(encode(selected)), GoalDigest: digest(encode([]any{t.Title, t.Sources, t.Checks, t.Requirement})), Worker: t.Agent, Installation: digest([]byte(t.Program)), Outcome: outcome, Budget: 2}
	if outcome != "analyze" {
		m.Branch = t.Branch
	}
	if automatic(t.Mode) {
		m.Baseline = b.Baseline
		if t.Mode != "commit" {
			m.Origin = b.Origin
			m.Target = t.Branch
		}
		if t.Mode == "mr" {
			m.Target = b.Target
			m.SyncTarget = b.SyncTarget
		}
	}
	m.ID = digest(encode(m))
	t.Mandate = &m
}
func (b Batch) permits(t Task) bool {
	if b.Contract == 0 {
		return true
	}
	if b.Contract != 1 || t.Mandate == nil {
		return false
	}
	m := *t.Mandate
	id := m.ID
	m.ID = ""
	if id != digest(encode(m)) || m.ProjectID != b.ProjectID || m.RepoKey != b.RepoKey || m.BotID != b.BotID || m.ConversationID != b.ConversationID || m.BatchID != b.ID || m.TaskID != t.ID || m.PlanVersion != b.Version || m.Worker != t.Agent || m.Installation != digest([]byte(t.Program)) {
		return false
	}
	if t.Mode == "read" {
		return m.Outcome == "analyze"
	}
	if m.Branch != t.Branch {
		return false
	}
	if t.Mode == "verify" {
		return m.Outcome == "local"
	}
	if m.Baseline == "" || m.Baseline != b.Baseline {
		return false
	}
	if t.Mode == "commit" {
		return m.Outcome == "commit"
	}
	if m.Origin == "" || m.Origin != b.Origin {
		return false
	}
	return t.Mode == "push" && m.Outcome == "push" && m.Target == t.Branch || t.Mode == "mr" && m.Outcome == "review" && m.Target == b.Target && m.SyncTarget == b.SyncTarget
}

// A literal list of ticket IDs has separate, addressable sources even when
// pasted on one line. Preserve the user's full instruction in bot_messages.
var ticketList = regexp.MustCompile(`[0-9]{4,}(?:[、,，\s]+[0-9]{4,})+`)

// Only detach an instruction when every remaining line identifies a ticket.
// The full text remains the authority for intent, scope and approval.
var batchInstruction = regexp.MustCompile(`(?i)派发|下发|分派|分工|逐[一项单]|每[张项单]|(?:以下|下列|这些).*(?:分析|处理|问题|任务)|\b(?:dispatch|assign|each ticket)\b`)
var ticketStart = regexp.MustCompile(`(?i)^(?:[-*•]\s*|\d{1,3}[.)、]\s*)?(?:(?:DTS|issue|问题单)\s*[-:：#]?\s*)?(?:[0-9]{4,}|#[0-9]+)(?:[^0-9]|$)`)

func hasTicketHeader(lines []string) bool {
	if len(lines) < 3 || issueNumber.MatchString(lines[0]) || !batchInstruction.MatchString(lines[0]) {
		return false
	}
	for _, line := range lines[1:] {
		if !ticketStart.MatchString(line) {
			return false
		}
	}
	return true
}

func botSources(text string) []string {
	lines := sourceLines(text)
	if hasTicketHeader(lines) {
		return lines[1:]
	}
	if len(lines) != 1 {
		return lines
	}
	span := ticketList.FindStringIndex(text)
	if span == nil || issueNumber.MatchString(text[:span[0]]+text[span[1]:]) {
		return lines
	}
	ids := issueNumber.FindAllString(text[span[0]:span[1]], -1)
	for i, id := range ids {
		ids[i] = strings.TrimSpace(text[:span[0]] + id + text[span[1]:])
	}
	return ids
}

var previewOnly = regexp.MustCompile(`(?i)(?:只|仅|先).{0,10}(?:分工|方案|规划|计划)|(?:暂时?|先|还)?(?:不|别|勿|无需|不要).{0,4}(?:执行|派发|下发|分派|动手|启动)|plan only|do not (?:dispatch|execute)`)

// The coordinator decides intent. This extra host check can only narrow
// a request for local edits. Remote actions require the scoped review card.
var localDirective = regexp.MustCompile(`(?i)^\s*(?:请|帮我|请帮我|麻烦|直接|现在|开始|在本地|本地|继续|并|把|将|这几项|这些问题|以下问题|这些|这两项|都|全部|一起|\s|[0-9、，,])*(?:修复|修好|修正|修改代码|改好|fix\b|implement\b)`)
var uncertainDirective = regexp.MustCompile(`(?i)不要|不用|暂不|不改|先别|别改|只分析|只读|只看|只需|是否|能否|如果|建议|方案|计划|等待|确认后|提交|推送|交付|[?？]|\b(?:mr|pr|push|commit|not|don't|only|plan)\b`)

func explicitLocal(text string) bool {
	return localDirective.MatchString(text) && !uncertainDirective.MatchString(text)
}
