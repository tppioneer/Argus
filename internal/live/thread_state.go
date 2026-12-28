package live

import (
	"encoding/json"
	"path/filepath"
	"strings"
)

func (a *session) nativeUnavailable(reason string) string {
	msg := a.nativeStatus("unavailable")
	a.NativeReason = reason
	return msg
}

// Local archive membership is independent of the native thread lifecycle.
func (a *session) nativeStatus(status string) string {
	a.NativeReason = ""
	a.NativeState = status
	switch status {
	case "archived":
		return "已在 Codex 归档，请先在 Codex 取消归档"
	case "deleted":
		return "原会话已删除，仅保留 Argus 本地历史"
	default:
		return "原会话暂不可用，已保留 Argus 本地历史。请核对账号和配置目录后重试。"
	}
}

func (a *session) nativeError(raw json.RawMessage) string {
	var rpc struct{ Message string }
	if json.Unmarshal(raw, &rpc) != nil {
		return a.nativeStatus("unavailable")
	}
	message := strings.ToLower(strings.TrimSpace(rpc.Message))
	id := strings.ToLower(a.Thread)
	if id == "" {
		return a.nativeStatus("unavailable")
	}
	for _, prefix := range []string{"session " + id, "thread " + id} {
		if strings.HasPrefix(message, prefix+" is archived.") || message == prefix+" is archived" {
			return a.nativeStatus("archived")
		}
		if message == prefix+" has been deleted" || message == prefix+" has been deleted." {
			return a.nativeStatus("deleted")
		}
	}
	if message == "thread not loaded: "+id || message == "thread not found: "+id {
		return a.nativeStatus("missing")
	}
	return a.nativeStatus("unavailable")
}

func (a *session) isArchivedRollout(path string) bool {
	// Match the directory and the exact ID, not a project name or arbitrary path.
	return filepath.Base(filepath.Dir(path)) == "archived_sessions" && strings.HasSuffix(filepath.Base(path), "-"+a.Thread+".jsonl")
}

// Some App Server versions return the same error for an unloaded thread and a
// deleted thread. Only the owner can confirm a deletion in that case.
func (s *Service) ConfirmCodexDeletion(id, thread string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if s.broken || s.closed || a == nil || a.Archived || a.Imported || a.State != "offline" || a.NativeState != "missing" || thread == "" || thread != a.Thread || external(a.Installation.Agent) {
		return stale
	}
	a.Notice = a.nativeStatus("deleted")
	return s.commit(a, nil)
}
