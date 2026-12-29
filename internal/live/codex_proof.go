package live

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// A timestamp, byte count or last message alone cannot prove that an
// external client did not rewrite earlier turns. Re-hash the verified byte
// prefix, but only decode complete new turns. Never persist raw rollouts.
type rolloutProof struct {
	bytes        int64
	sum          [32]byte
	messages     int
	dialogueHash string
	model        string
}

func dialogueHash(items []Item) string {
	h := sha256.New()
	w := json.NewEncoder(h)
	for _, v := range items {
		_ = w.Encode([3]string{v.Turn, v.Role, v.Text})
	}
	return string(h.Sum(nil))
}

// This fast path is restricted to text turns with explicit completion records.
// Unknown, partial or edited histories must go back through native pagination.
func (r *threadRecovery) verifyRollout(s Session, items []Item, confirmCompaction func() bool) bool {
	if len(items) == 0 || !filepath.IsAbs(r.home) || digest([]byte(filepath.Clean(r.home))) != s.Namespace || !strings.HasSuffix(filepath.Base(r.path), "-"+s.Thread+".jsonl") {
		return false
	}
	rootName := filepath.Join(r.home, "sessions")
	rel, e := filepath.Rel(strings.TrimPrefix(rootName, `\\?\`), strings.TrimPrefix(r.path, `\\?\`))
	if e != nil || !filepath.IsLocal(rel) {
		return false
	}
	root, e := os.OpenRoot(rootName)
	if e != nil {
		return false
	}
	defer root.Close()
	f, e := root.Open(rel)
	if e != nil {
		return false
	}
	defer f.Close()
	before, e := f.Stat()
	if e != nil || !before.Mode().IsRegular() {
		return false
	}
	p := r.proof
	h := sha256.New()
	if p.bytes != 0 {
		if p.messages > len(items) || dialogueHash(items[:p.messages]) != p.dialogueHash {
			return false
		}
		if _, e := io.CopyN(h, f, p.bytes); e != nil || !bytes.Equal(h.Sum(nil), p.sum[:]) {
			return false
		}
	}
	stream := bufio.NewScanner(io.TeeReader(io.LimitReader(f, before.Size()-p.bytes), h))
	stream.Buffer(nil, 4<<20)
	stream.Split(func(data []byte, atEOF bool) (int, []byte, error) {
		if atEOF && len(data) > 0 && !bytes.Contains(data, []byte{'\n'}) {
			return 0, nil, io.ErrUnexpectedEOF
		}
		return bufio.ScanLines(data, atEOF)
	})
	var turnID string
	model := p.model
	var metadata = p.bytes > 0
	var seen, compacted, compactTurn bool
	pos := p.messages
	for stream.Scan() {
		line := stream.Bytes()
		var event struct {
			Type    string
			Payload struct {
				Type, ID, Cwd, Model string
				Turn                 string `json:"turn_id"`
				Provider             string `json:"model_provider"`
				Item                 struct {
					Type    string
					Content rolloutContent
				}
			}
		}
		if json.Unmarshal(line, &event) != nil {
			return false
		}
		v := event.Payload
		switch event.Type {
		case "session_meta":
			if metadata || v.ID != s.Thread || !samePath(v.Cwd, s.Directory) || v.Provider != s.Provider {
				return false
			}
			metadata = true
		case "turn_context":
			if v.Model != "" {
				model = v.Model
			}
		case "event_msg":
			switch v.Type {
			case "thread_settings_applied":
				if v.Model != "" {
					model = v.Model
				}
			case "task_started":
				if !metadata || turnID != "" || v.Turn == "" {
					return false
				}
				turnID = v.Turn
				seen, compactTurn = false, false
			case "item_completed":
				var role, text string
				switch strings.ToLower(v.Item.Type) {
				case "usermessage":
					role = "user"
					text = v.Item.Content.text("text")
				case "agentmessage":
					role = "assistant"
					text = v.Item.Content.text("text")
				default:
					continue
				}
				if turnID == "" || v.Turn != turnID || pos >= len(items) || turnID != items[pos].Turn || !sameMessage(items[pos], Item{Role: role, Text: text}) {
					return false
				}
				pos++
				seen = true
			case "task_complete":
				if (!seen && !compactTurn) || turnID == "" || turnID != v.Turn {
					return false
				}
				turnID = ""
			case "context_compacted":
				if v.Turn != "" && turnID != v.Turn {
					return false
				}
				compacted, compactTurn = true, true
			case "thread_rolled_back", "turn_aborted", "user_message", "agent_message":
				return false
			}
		case "compacted":
			// Compaction replaces model input. Reconcile the full visible thread
			// once before admitting these bytes into the verified prefix.
			if !metadata {
				return false
			}
			compacted, compactTurn = true, true
		}
	}
	if stream.Err() != nil || !metadata || turnID != "" || pos != len(items) || model != "" && s.Model != "" && model != s.Model {
		return false
	}
	if compacted && !confirmCompaction() {
		return false
	}
	after, e := root.Stat(rel)
	if e != nil || !os.SameFile(before, after) || after.Size() != before.Size() || !before.ModTime().Equal(after.ModTime()) {
		return false
	}
	r.proof = rolloutProof{model: model, bytes: before.Size(), messages: pos, dialogueHash: dialogueHash(items)}
	copy(r.proof.sum[:], h.Sum(nil))
	return true
}
