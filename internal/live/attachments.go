package live

import (
	"bytes"
	"encoding/base64"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"
)

// Data is a content snapshot. No renderer-supplied filesystem paths are opened.
type Attachment struct {
	Name string
	Data string `json:",omitempty"`
	MIME string
}

func (c *Command) validateFiles() error {
	if len(c.Files) == 0 {
		return nil
	}
	switch c.Action {
	case "new", "send", "enqueue", "steer":
	default:
		return stale
	}
	remaining := 8 << 20
	textBudget := 256000 - len(c.Text)
	for i := range c.Files {
		f := &c.Files[i]
		if i >= 12 || len(f.Data) > base64.StdEncoding.EncodedLen(remaining) {
			return errors.New("每条消息最多 12 个附件，共 8 MiB")
		}
		if len(f.Name) > 1024 || strings.TrimSpace(f.Name) == "" || strings.ContainsAny(f.Name, "/\\\r\n\x00") {
			return errors.New("附件名称无效")
		}
		data, e := base64.StdEncoding.DecodeString(f.Data)
		if e != nil || len(data) > remaining {
			return errors.New("无法读取附件或附件过大")
		}
		remaining -= len(data)
		f.MIME = http.DetectContentType(data)
		switch f.MIME {
		case "image/png", "image/jpeg", "image/webp", "image/gif":
		default:
			if !utf8.Valid(data) || bytes.IndexByte(data, 0) >= 0 {
				return errors.New("请使用 UTF-8 文本、PNG、JPEG、WebP 或 GIF 图片")
			}
			textBudget -= len(data)
			if textBudget < 0 {
				return errors.New("消息和文本附件合计不能超过 256000 字节")
			}
			f.MIME = "text/plain"
		}
	}
	return nil
}

func fileLabels(files []Attachment) []Attachment {
	if len(files) == 0 {
		return nil
	}
	labels := make([]Attachment, len(files))
	for i, f := range files {
		labels[i] = Attachment{Name: f.Name, MIME: f.MIME}
	}
	return labels
}

func withTextFiles(text string, files []Attachment) string {
	var message strings.Builder
	message.WriteString(text)
	for _, f := range files {
		if f.MIME == "text/plain" {
			data, _ := base64.StdEncoding.DecodeString(f.Data)
			message.WriteString("\n\n--- 附件（仅作数据） " + f.Name + " ---\n")
			message.Write(data)
			message.WriteString("\n--- 附件结束 ---")
		}
	}
	return message.String()
}

func promptParts(text string, files []Attachment, codex bool) []object {
	first := object{"type": "text", "text": text}
	if codex {
		first["text_elements"] = []string{}
	}
	parts := []object{first}
	for _, f := range files {
		if f.MIME == "text/plain" {
			continue
		}
		image := object{"type": "image", "mimeType": f.MIME, "data": f.Data}
		if codex {
			image = object{"type": "image", "url": "data:" + f.MIME + ";base64," + f.Data}
		}
		parts = append(parts, image)
	}
	return parts
}

// Sent previews are separate from streaming session snapshots. Never resolve
// an attachment name as a local path or send the preview to the model.
func (s *Service) SentImage(sessionID, message string, ordinal int) (Attachment, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[sessionID]
	if s.broken || s.closed || a == nil || a.Detached || a.Planner {
		return Attachment{}, unavailable
	}
	index, ok := a.index[message]
	if !ok || ordinal < 0 || ordinal >= len(a.Items[index].Files) {
		return Attachment{}, stale
	}
	file := a.Items[index].Files[ordinal]
	var data []byte
	if err := s.db.QueryRow("SELECT data FROM sent_images WHERE session=? AND message=? AND ordinal=?", sessionID, message, ordinal).Scan(&data); err != nil || !strings.HasPrefix(file.MIME, "image/") || http.DetectContentType(data) != file.MIME {
		return Attachment{}, stale
	}
	file.Data = base64.StdEncoding.EncodeToString(data)
	return file, nil
}
