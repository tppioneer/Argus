package live

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"
)

// Locally generated codes and counts only. Never log protocol payloads.
func (s *Service) eventLog(format string, args ...any) {
	if s.directory == "" {
		return
	}
	dir := filepath.Join(filepath.Dir(s.directory), "log")
	if os.MkdirAll(dir, 0700) != nil {
		return
	}
	if f, e := os.OpenFile(filepath.Join(dir, "argus.log"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600); e == nil {
		defer f.Close()
		log.New(f, "", log.LstdFlags|log.LUTC).Printf(format, args...)
	}
}

// A status update replaces the same tool record even if more text has
// arrived in the meantime. Only a new tool opens a segment boundary.
type acpTool struct {
	item          Item
	title, status string
}

type acpTools map[string]*acpTool

func (tools acpTools) update(id, title, status string) (*Item, bool) {
	it, known := tools[id]
	if !known {
		it = &acpTool{item: Item{ID: uid(), Role: "tool", State: "recorded", Native: id}}
		tools[id] = it
	}
	if title != "" {
		it.title = title
	}
	if status != "" {
		it.status = status
	}
	it.item.Text = strings.TrimSpace(it.title + " " + it.status)
	return &it.item, !known
}

// An ACP message ends at a tool boundary. Metadata and usage updates do
// not break a text stream. Only the current segment is updated in place.
type acpText struct {
	id, message string
	text        strings.Builder
	count       int
}

func (p *acpText) finish(a *session) {
	if p.id == "" {
		return
	}
	it := a.Items[a.index[p.id]]
	it.State = "complete"
	a.put(it)
	p.id, p.message = "", ""
	p.text.Reset()
}
func (p *acpText) append(a *session, id, value string) {
	if value == "" {
		return
	}
	if id != "" && p.message != "" && id != p.message {
		p.finish(a)
	}
	if p.id == "" {
		p.id = uid()
		p.count++
	}
	if id != "" {
		p.message = id
	}
	p.text.WriteString(value)
	a.put(Item{ID: p.id, Native: p.message, Role: "assistant", Turn: a.Turn, Text: p.text.String(), State: "streaming"})
}

func acpOrder(items []Item, tools map[int][]*Item) string {
	var b strings.Builder
	for i, it := range items {
		for range tools[i] {
			b.WriteByte('T')
		}
		switch it.Role {
		case "user", "guide":
			b.WriteByte('U')
		case "tool":
			b.WriteByte('T')
		case "answer":
			b.WriteByte('P')
		case "assistant":
			b.WriteByte('A')
		default:
			b.WriteByte('-')
		}
	}
	for range tools[len(items)] {
		b.WriteByte('T')
	}
	order := b.String()
	return order[max(0, len(order)-72):]
}

// Rebuild only an exact old merged answer using the native text boundaries
// and matching tool runs from the same execution. The owner replaces the
// suffix only after the entire local prefix has been checked.
func alignACP(items, native []Item, breaks map[int][]*Item) ([]Item, int, string) {
	var result []Item
	cursor, j := 0, 0
	for i, it := range items {
		if it.State == "rejected" || it.State == "unsent" || it.Role != "user" && it.Role != "guide" && it.Role != "assistant" {
			continue
		}
		if j >= len(native) {
			return nil, j, "short"
		}
		if sameMessage(it, native[j]) {
			j++
			continue
		}
		if it.Role != "assistant" || it.State != "complete" || it.ExecutionID == "" || native[j].Role != "assistant" || it.NativeTextHash != "" {
			return nil, j, "content"
		}
		end := i + 1
		var tools []int
		for ; end < len(items); end++ {
			v := items[end]
			if v.Role == "user" || v.Role == "guide" || v.Role == "assistant" || v.ExecutionID != "" && v.ExecutionID != it.ExecutionID {
				break
			}
			if v.Role == "tool" && v.ExecutionID == it.ExecutionID && v.Turn == it.Turn {
				tools = append(tools, end)
			}
		}
		if len(tools) == 0 {
			return nil, j, "no_tool"
		}
		result = append(result, items[cursor:i]...)
		left := strings.TrimSpace(it.Text)
		start := j
		for {
			if j >= len(native) || native[j].Role != "assistant" {
				return nil, j, "role"
			}
			piece := strings.TrimSpace(native[j].Text)
			if piece == "" || !strings.HasPrefix(left, piece) {
				return nil, j, "content"
			}
			segment := it
			if j > start {
				if len(breaks[j]) == 0 || len(breaks[j]) > len(tools) {
					return nil, j, "tool_boundary"
				}
				tools = tools[len(breaks[j]):]
				until := end
				if len(tools) > 0 {
					until = tools[0]
				}
				result = append(result, items[cursor:until]...)
				cursor = until
				segment.ID = uid()

			} else {
				cursor = i + 1
			}
			segment.Native = native[j].Native
			segment.Text = native[j].Text
			result = append(result, segment)
			left = strings.TrimPrefix(left, piece)
			j++
			if left == "" {
				break
			}
			if strings.HasPrefix(left, "\r\n\r\n") {
				left = left[4:]
			} else {
				left = strings.TrimPrefix(left, "\n\n")
			}
			if left == "" {
				return nil, j, "separator"
			}
		}
		if len(tools) > 0 {
			return nil, j, "tool_count"
		}
	}
	if result == nil {
		return nil, j, "same"
	}
	return append(result, items[cursor:]...), j, "rebuilt"
}
func (s *Service) reconcileACP(a *session, r nativeRow) error {
	items, n, reason := alignACP(a.Items, r.items, r.acpTools)
	if reason == "same" {
		if len(r.acpTools) > 0 {
			s.eventLog("acp.history replay=%d boundaries=%d matched=%d order=%s", len(r.items), len(r.acpTools), n, acpOrder(a.Items, nil))
		}
		return nil
	}
	s.eventLog("acp.history local=%d replay=%d position=%d reason=%s order=%s native=%s", len(dialogue(a.Items)), len(r.items), n+1, reason, acpOrder(a.Items, nil), acpOrder(r.items, r.acpTools))
	if items == nil {
		detail := "正文不一致"
		switch reason {
		case "short":
			detail = "原端尚未返回对应内容"
		case "no_tool", "tool_boundary", "tool_count":
			detail = "无法核对工具顺序"
		case "role":
			detail = "消息角色不一致"
		}
		return fmt.Errorf("原端历史有变化，第 %d 段%s，已保留原记录", n+1, detail)
	}
	a.acpSplits += len(items) - len(a.Items)
	a.Items = items
	clear(a.index)
	for i, it := range items {
		a.remember(it, i)
		a.dirty[i] = true
	}
	return nil
}
