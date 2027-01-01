package live

import (
	"context"
	"encoding/json"
	"time"
)

// Versioned MCP action contract. Unsupported services stay observation-only.
// Native definitions control transport. Each write has a single explicit operation.
type businessProof struct {
	Resource string `json:"resource"`
	Revision string `json:"revision"`
	Request  string `json:"requestId"`
	Receipt  string `json:"receipt"`
}

func readEffect(peer *botPeer, p EffectReceipt) (businessProof, error) {
	var raw struct {
		IsError           bool
		StructuredContent businessProof
	}
	err := peer.call("tools/call", object{"name": p.ReadTool, "arguments": object{"resource": p.Resource, "requestId": p.ID}}, &raw)
	result := raw.StructuredContent
	if err != nil || raw.IsError || result.Resource != p.Resource || result.Revision == "" {
		return businessProof{}, needProof
	}
	return result, nil
}
func (s *Service) prepareWrite(ctx context.Context, p *effectPlan) (*botPeer, error) {
	src, e := s.resolveSource(p.src.Mapping.Service)
	if e != nil || !src.permits(p.ReadTool) || !src.permits(p.WriteTool) {
		return nil, needTools
	}
	peer, e := connectBotSource(ctx, src)
	if e != nil {
		return nil, e
	}
	read, write := peer.tools[p.ReadTool], peer.tools[p.WriteTool]
	if read == nil || write == nil || digest(encode([]any{peer.tools[p.src.Mapping.Tool], src.config})) != p.src.Hash {
		return peer, needTools
	}
	// The worker adapter accepts only explicitly declared operation names.
	if write["x-argus-operation"] != p.Kind || read["x-argus-operation"] != "readback" {
		return peer, needTools
	}
	proof, e := readEffect(peer, p.EffectReceipt)
	if e != nil || proof.Revision != p.Revision || proof.Request == p.ID {
		return peer, needProof
	}
	p.pin(digest(encode([]any{read, write, src.config})))
	return peer, nil
}
func (p *effectPlan) performWrite(peer *botPeer) {
	args := object{"requestId": p.ID, "resource": p.Resource, "expectedRevision": p.Revision, "eventId": p.event.ID, "message": p.input.Message}
	var raw json.RawMessage
	// Even a lost transport response may have committed. Only the read proves success.
	_ = peer.call("tools/call", object{"name": p.WriteTool, "arguments": args}, &raw)
	if result, err := readEffect(peer, p.EffectReceipt); err == nil {
		p.confirm(result)
	}
}
func (p *effectPlan) confirm(r businessProof) {
	if r.Resource == p.Resource && r.Request == p.ID && r.Receipt != "" && len(r.Receipt) <= 512 {
		p.Proof, p.State, p.Note = r.Receipt, "done", "已回读确认"
	}
}

// A restart can only initiate another read. The durable row prevents replay.
func (s *Service) RecheckBotEffect(id string) (EffectReceipt, error) {
	s.mu.Lock()
	var p effectPlan
	var raw []byte
	if s.closed || s.broken || s.db.QueryRow("SELECT data FROM bot_effects WHERE id=? AND state='unknown'", id).Scan(&raw) != nil || json.Unmarshal(raw, &p.EffectReceipt) != nil {
		s.mu.Unlock()
		return EffectReceipt{}, stale
	}
	b, t, err := readTicketTask(s.db, p.Ticket)
	v, e, ev := observedEvent(s.db, p.Receipt)
	if err != nil || ev != nil || !v.Enabled || v.Mapping == nil || v.Account != p.Account || v.Mapping.Service.Server != p.Server || e.Resource != p.Resource || t.ExecutionID != p.Execution {
		s.mu.Unlock()
		return EffectReceipt{}, needProof
	}
	s.wg.Add(1)
	s.mu.Unlock()
	defer s.wg.Done()
	if p.Kind == "push" {
		origin, _ := remoteInfo(t.Workspace)
		if p.After == "" || origin != b.Origin || origin == "" || p.Branch != t.Branch {
			return EffectReceipt{}, needProof
		}
		if sha, err := remoteHead(t.Workspace, p.Branch); err == nil && sha == p.After {
			p.action = t.Continuation
			p.State, p.Proof, p.Note = "done", sha, "已回读远端提交"
		}
	} else {
		src, err := s.resolveSource(v.Mapping.Service)
		if err != nil || !src.permits(p.ReadTool) {
			return EffectReceipt{}, needTools
		}
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		peer, err := connectBotSource(ctx, src)
		if err != nil {
			return EffectReceipt{}, err
		}
		defer peer.close()
		if peer.tools[p.ReadTool]["x-argus-operation"] != "readback" || digest(encode([]any{peer.tools[v.Mapping.Tool], src.config})) != v.Hash {
			return EffectReceipt{}, needTools
		}
		r, err := readEffect(peer, p.EffectReceipt)
		if err != nil {
			return EffectReceipt{}, err
		}
		p.confirm(r)
	}
	if p.State != "done" {
		return p.EffectReceipt, needProof
	}
	return p.EffectReceipt, s.recordEffect(p)
}

type EffectTools struct{ Kind, ReadTool, WriteTool string }

func (s *Service) BotEffectTools(receipt string) ([]EffectTools, error) {
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return nil, unavailable
	}
	v, e, err := observedEvent(s.db, receipt)
	s.mu.Unlock()
	if err != nil || !v.Enabled || v.Mapping == nil {
		return nil, needTools
	}
	src, err := s.resolveSource(v.Mapping.Service)
	if err != nil {
		return nil, needTools
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	peer, err := connectBotSource(ctx, src)
	if err != nil {
		return nil, err
	}
	defer peer.close()
	out := []EffectTools{}
	for name, spec := range peer.tools {
		kind, _ := spec["x-argus-operation"].(string)
		if !businessOperation(e.Type, kind) {
			continue
		}
		for read, r := range peer.tools {
			if r["x-argus-operation"] == "readback" {
				out = append(out, EffectTools{kind, read, name})
			}
		}
	}
	return out, nil
}
