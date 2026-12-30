package live

import (
	"strings"
	"testing"
	"time"
)

// A normal stream adds a reply, then extends it before the WebView reads.
func TestLiveStreamSuffix(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	notice := make(chan struct{}, 1)
	OnChanges(s, func() {
		select {
		case notice <- struct{}{}:
		default:
		}
	})
	a := newSession()
	a.Session = Session{ID: uid(), State: "ready", Directory: s.directory, ProjectID: useDefaultProject(t, s).ID}
	save := func() {
		if e := s.commit(a, nil); e != nil {
			t.Fatal(e)
		}
	}
	var cursor int64
	func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		s.sessions[a.ID] = a
		s.order = append(s.order, a.ID)
		for range 61 {
			turn := uid()
			a.put(Item{ID: uid(), Turn: turn, Role: "user", Text: "请汇报进展", State: "completed"})
			a.put(Item{ID: uid(), Turn: turn, Role: "assistant", Text: strings.Repeat("已核对会话记录。", 100), State: "completed"})
		}
		turn := uid()
		a.put(Item{ID: uid(), Turn: turn, Role: "user", Text: "继续", State: "completed"})
		save()
		cursor = s.seq
		reply := Item{ID: uid(), Turn: turn, Role: "assistant", Text: "已", State: "streaming"}
		a.put(reply)
		save()
		reply.Text = "已完成核对"
		a.put(reply)
		save()
	}()
	select {
	case <-notice:
	case <-time.After(3 * time.Second):
		t.Fatal("missing live notification")
	}
	delta, err := s.ReadChanges(cursor)
	if err != nil {
		t.Fatal(err)
	}
	full, err := s.ReadEvents(cursor)
	if err != nil {
		t.Fatal(err)
	}
	v := delta.Sessions[0]
	if v.Patch == nil || v.Patch.Base != cursor || v.Patch.Offset != 123 || v.Patch.Total != 124 || len(v.Messages) != 1 || v.Messages[0].Text != "已完成核对" || delta.Seq != full.Seq {
		t.Fatal("unexpected message patch")
	}
	t.Logf("full=%d bytes, incremental=%d bytes", len(encode(full)), len(encode(delta)))
}
