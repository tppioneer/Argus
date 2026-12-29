package live

import (
	"encoding/json"
	"errors"
	"net/url"
	"path/filepath"
	"strings"
)

// IDs locate a saved message. Paths and task ownership are never taken from
// the currently selected project or the active batch in the desktop UI.
type BotReference struct {
	BotID, ConversationID, MessageID, Part, SessionID, Ref string
	Index                                                  int
}

func (s *Service) OpenBotReference(q BotReference) (Reference, error) {
	s.mu.Lock()
	ref, root, p, err := s.botReference(q)
	s.mu.Unlock()
	if err != nil {
		return Reference{}, err
	}
	return openReference(ref, p, root, root != "")
}

func (s *Service) botReference(q BotReference) (string, string, AgentPreferences, error) {
	var prefs AgentPreferences
	if s.closed || s.broken || q.Ref == "" || len(q.Ref) > 4096 || q.Index < 0 {
		return "", "", prefs, stale
	}
	var m BotMessage
	var project, report string
	err := s.db.QueryRow(`SELECT b.project,m.kind,m.body,m.ref,coalesce(w.summary,'')
 FROM bot_messages m JOIN bot_conversations c ON c.id=m.conversation
 JOIN project_bots b ON b.id=c.bot
 LEFT JOIN bot_wakes w ON w.id=m.id AND w.conversation=c.id AND w.batch=m.ref
 WHERE c.bot=? AND c.id=? AND c.removed=0 AND m.id=? AND coalesce(json_extract(b.data,'$.Removed'),0)=0`,
		q.BotID, q.ConversationID, q.MessageID).Scan(&project, &m.Kind, &m.Body, &m.Ref, &report)
	if err != nil {
		return "", "", prefs, errors.New("无法核对原对话，请重新打开 Bot")
	}
	m.readFindings(report)
	var text, heading string
	var sources []Evidence
	switch {
	case q.Part == "body" && (m.Kind == "discussion" || m.Kind == "user" || m.Kind == "query" && !strings.HasPrefix(m.Body, "项目任务记录 · ")):
		text = m.Body
	case q.Part == "receipt" && (m.Kind == "summary" || m.Kind == "query"):
		rows := strings.Split(m.Body, "\n• ")[1:]
		if q.Index >= len(rows) {
			return "", "", prefs, stale
		}
		heading, text, _ = strings.Cut(rows[q.Index], "\n")
		if q.Index < len(m.Sources) {
			sources = m.Sources[q.Index : q.Index+1]
		}
	case q.Part == "finding" && m.Kind == "summary" && q.Index < len(m.Findings):
		f := m.Findings[q.Index]
		text, sources = f.Text, f.Refs
	default:
		return "", "", prefs, stale
	}
	ref := q.Ref
	// Markdown may percent-encode Unicode or spaces in a destination. Accept
	// the decoded spelling only when it too is present in this exact passage.
	decoded, e := url.PathUnescape(ref)
	if !strings.Contains(text, ref) && (e != nil || !strings.Contains(text, decoded)) {
		return "", "", prefs, errors.New("无法在这条 Bot 消息中核对原始链接")
	}
	prefs, err = s.preferences()
	if err != nil {
		return "", "", prefs, errors.New("无法读取链接打开设置")
	}
	if rawAddress.MatchString(ref) || strings.HasPrefix(strings.ToLower(ref), "https://") || strings.HasPrefix(strings.ToLower(ref), "http://") {
		return ref, "", prefs, nil
	}
	if e == nil {
		ref = decoded
	}
	// Markdown producers sometimes prefix a Windows drive with a slash.
	if strings.HasPrefix(ref, "/") && filepath.IsAbs(ref[1:]) && len(filepath.VolumeName(ref[1:])) == 2 {
		ref = ref[1:]
	}
	if q.Part == "body" {
		p, e := s.botProject(project)
		if e != nil {
			return "", "", prefs, e
		}
		return ref, p.Directory, prefs, nil
	}
	// Old receipts can predate cited reports. Match their saved excerpt and
	// title only within this conversation, never by path or list position.
	if len(sources) == 0 && q.Part == "receipt" {
		sources = s.receiptSources(q, m.Ref, heading, text)
	}
	var owner *session
	for _, src := range sources {
		if q.SessionID != "" && src.SessionID != q.SessionID {
			continue
		}
		a := s.sessions[src.SessionID]
		if a == nil || a.Planner || a.Removed || a.Cleaned || a.TaskID == "" || a.TaskID != src.TaskID || (m.Kind == "summary" && a.BatchID != m.Ref) {
			return "", "", prefs, stale
		}
		if owner != nil && owner != a {
			return "", "", prefs, errors.New("有多个来源，请从对应子会话打开文件")
		}
		owner = a
	}
	if owner == nil {
		return "", "", prefs, errors.New("未能核对文件来源，请打开对应子会话查看")
	}
	var ok int
	if s.db.QueryRow("SELECT 1 FROM bot_links WHERE conversation=? AND batch=?", q.ConversationID, owner.BatchID).Scan(&ok) != nil {
		return "", "", prefs, stale
	}
	if _, err = s.bind(owner.ProjectID, owner.Directory); err != nil {
		return "", "", prefs, err
	}
	if !owner.validTree() {
		return "", "", prefs, errors.New("子任务工作区或分支已变化，请核对原目录")
	}
	return ref, owner.writeDir(), prefs, nil
}

func (s *Service) receiptSources(q BotReference, batch, heading, text string) []Evidence {
	rows, e := s.db.Query(`SELECT b.data FROM bot_batches b JOIN bot_links l ON l.batch=b.id
 WHERE b.bot=? AND l.conversation=? AND (?='' OR b.id=?)`, q.BotID, q.ConversationID, batch, batch)
	if e != nil {
		return nil
	}
	defer rows.Close()
	var matches []Evidence
	for rows.Next() {
		var data []byte
		var b Batch
		if rows.Scan(&data) != nil || json.Unmarshal(data, &b) != nil {
			return nil
		}
		for _, t := range b.Tasks {
			title := strings.Join(strings.Fields(t.Title), " ")
			if title != "" && strings.HasPrefix(heading, title+" ") && text == taskBrief(t.Summary) && t.SessionID != "" {
				matches = append(matches, Evidence{SessionID: t.SessionID, TaskID: t.ID})
			}
		}
	}
	if rows.Err() != nil {
		return nil
	}
	return matches
}
