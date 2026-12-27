package live

import "time"

// The ring stores positions, never copies of previous messages. A full
// session projection remains the recovery path after a restart or a gap.
type changeSpan struct {
	base, seq int64
	offset    int
}
type MessagePatch struct {
	Base          int64
	Offset, Total int
}

func (a *session) recordChanges(seq int64) {
	offset := len(a.Items)
	for i := range a.dirty {
		offset = min(offset, i)
	}
	if len(a.updates) == 64 {
		a.updates = a.updates[:copy(a.updates, a.updates[1:])]
	}
	a.updates = append(a.updates, changeSpan{a.seq, seq, offset})
}
func (a *session) patchFrom(cursor int64) *MessagePatch {
	if len(a.updates) == 0 || a.updates[0].base > cursor {
		return nil
	}
	p := MessagePatch{Offset: len(a.Items), Total: len(a.Items)}
	for j := len(a.updates) - 1; j >= 0; j-- {
		change := a.updates[j]
		if change.seq <= cursor {
			break
		}
		p.Base = change.base
		p.Offset = min(p.Offset, change.offset)
	}
	if p.Base == 0 || p.Offset == 0 {
		return nil
	}
	return &p
}

// Host-only. A hint carries no data. Never enter Wails with the storage
// mutex held. Bursts coalesce to one wakeup per frame.
func OnChanges(s *Service, emit func()) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.changed != nil || s.broken {
		return
	}
	ch := make(chan struct{}, 1)
	s.changed = ch
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		for range ch {
			emit()
			time.Sleep(16 * time.Millisecond)
		}
	}()
}
