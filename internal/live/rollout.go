package live

import (
	"bufio"
	"encoding/json"
	"io"
	"strings"
)

type rolloutContent []struct{ Type, Text string }

func (parts rolloutContent) text(kind string) string {
	var text strings.Builder
	for _, part := range parts {
		if strings.EqualFold(part.Type, kind) {
			text.WriteString(part.Text)
		}
	}
	return text.String()
}

// Codex also uses the user role for injected context in raw Responses input.
// Completed UI events are authoritative for what the user actually typed.
func injectedContext(text string) bool {
	text = strings.ToLower(strings.TrimSpace(text))
	for _, prefix := range []string{"# agents.md instructions", "<user_instructions>", "<environment_context>", "<permissions instructions>", "<turn_aborted>", "<user_shell_command>", "<skill>", "<collaboration_mode>", "<subagent_notification>", "<system-reminder>", "<app-context>", "<developer_instructions>", "<instructions>"} {
		if strings.HasPrefix(text, prefix) {
			return true
		}
	}
	return false
}

type rolloutEntry struct {
	Type    string
	Payload struct {
		ID, Cwd, Type, Message, Role string
		Content                      rolloutContent
		Item                         struct {
			Type    string
			Content rolloutContent
		}
	}
}

func (e rolloutEntry) visible() (role, text string, source int) {
	p := e.Payload
	switch e.Type {
	case "event_msg":
		switch p.Type {
		case "user_message":
			return "user", p.Message, 1
		case "agent_message":
			return "assistant", p.Message, 1
		case "item_completed":
			switch strings.ToLower(p.Item.Type) {
			case "usermessage":
				return "user", p.Item.Content.text("text"), 2
			case "agentmessage":
				return "assistant", p.Item.Content.text("text"), 2
			}
		}
	case "response_item":
		if p.Type == "message" {
			switch p.Role {
			case "user":
				if body := p.Content.text("input_text"); !injectedContext(body) {
					return "user", body, 4
				}
			case "assistant":
				return "assistant", p.Content.text("output_text"), 4
			}
		}
	}
	return "", "", 0
}

func readRollout(f io.Reader) (sid, cwd string, items []Item, err error) {
	input := bufio.NewScanner(f)
	input.Buffer(nil, 4<<20)
	seen := 0
	for input.Scan() {
		var event rolloutEntry
		if json.Unmarshal(input.Bytes(), &event) != nil {
			continue
		}
		if event.Type == "session_meta" {
			sid, cwd = event.Payload.ID, event.Payload.Cwd
			continue
		}
		role, text, source := event.visible()
		if strings.TrimSpace(text) == "" {
			continue
		}
		// Merge adjacent representations, never deduplicate by text across turns.
		if n := len(items); n > 0 && seen&source == 0 && items[n-1].Role == role && items[n-1].Text == text {
			seen |= source
			continue
		}
		seen = source
		items = append(items, Item{ID: uid(), Role: role, State: "complete", Text: text})
	}
	return sid, cwd, items, input.Err()
}
