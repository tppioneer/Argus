package performance

import (
	"sync"
	"time"
)

// No renderer-supplied strings, session identifiers or user content are accepted.
type Page struct {
	LoadedMessages, MountedMessages, CachedMessages, BackgroundSessions uint64
	Streaming                                                           bool
	Switched, HistoryLoads                                              uint64
	Detail                                                              *PageDetail
}
type PageDetail struct {
	Elements, CodeBlocks, Images, Tables, Diagrams       uint64
	HeapUsedBytes, HeapTotalBytes, LongTasks, LongTaskMS *uint64
}
type SystemMemory struct {
	AvailableBytes, PhysicalBytes, CommitBytes, CommitLimitBytes uint64
}
type GraphicsMemory struct {
	DedicatedBytes, SharedBytes uint64
}

type pageProbe struct {
	mu      sync.Mutex
	request func(uint32, bool)
	serial  uint32
	pending chan Page
}

// A late response cannot be attributed to a different sample.
func (s *Service) PageSample(serial uint32, page Page) {
	p := &s.page
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.pending != nil && serial == p.serial {
		select {
		case p.pending <- page:
		default:
		}
	}
}

func (p *pageProbe) sample(detail bool, stop <-chan struct{}) *Page {
	if p.request == nil {
		return nil
	}
	reply := make(chan Page, 1)
	p.mu.Lock()
	p.serial++
	serial := p.serial
	p.pending = reply
	p.mu.Unlock()
	defer func() {
		p.mu.Lock()
		p.pending = nil
		p.mu.Unlock()
	}()
	p.request(serial, detail)
	select {
	case page := <-reply:
		if !detail {
			page.Detail = nil
		}
		return &page
	case <-stop:
	case <-time.After(150 * time.Millisecond):
	}
	return nil
}
