package live

import (
	"bufio"
	"context"
	"encoding/json"
	"io"
	"slices"
	"time"
)

func (s *Service) pluginRPC(ctx context.Context, v EventSource, p *sourceProcess, in io.Writer, out io.Reader) {
	enc := json.NewEncoder(in)
	scan := bufio.NewScanner(out)
	scan.Buffer(nil, 256<<10)
	if enc.Encode(object{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": object{"protocol": 1, "account": v.Account, "events": v.Events}}) != nil {
		return
	}
	timer := time.AfterFunc(15*time.Second, p.cancel)
	defer timer.Stop()
	if !scan.Scan() {
		return
	}
	var init struct {
		ID     int
		Result struct{ Protocol int }
	}
	if json.Unmarshal(scan.Bytes(), &init) != nil || init.ID != 1 || init.Result.Protocol != 1 {
		return
	}
	timer.Stop()
	s.mu.Lock()
	p.health = "观察中"
	s.mu.Unlock()
	for scan.Scan() {
		var msg struct {
			ID     json.RawMessage
			Method string
			Params sourceEvent
		}
		if json.Unmarshal(scan.Bytes(), &msg) != nil || len(msg.ID) == 0 {
			return
		}
		if msg.Method == "health" {
			if enc.Encode(object{"jsonrpc": "2.0", "id": msg.ID, "result": "ok"}) != nil {
				return
			}
			continue
		}
		if msg.Method != "event" {
			return
		}
		ack, err := s.acceptSource(ctx, v, p, msg.Params)
		if err != nil || enc.Encode(object{"jsonrpc": "2.0", "id": msg.ID, "result": ack}) != nil {
			return
		}
	}
}
func (s *Service) acceptSource(ctx context.Context, v EventSource, p *sourceProcess, e sourceEvent, auth ...string) (intakeAck, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if (v.Runtime == "bridge" && (len(auth) != 1 || auth[0] != p.token)) || ctx.Err() != nil || s.closed || s.producers[v.Instance] != p || !slices.Contains(v.Events, e.Type) {
		return intakeAck{}, stale
	}
	acks, err := (producer{v.Instance, v.Account, ""}).accept(s.db, []sourceEvent{e}, []string{"observe"}, "", "")
	if err != nil {
		return intakeAck{}, err
	}
	s.wake()
	p.health = "观察中 · 最近接收 " + time.Now().Format("15:04:05")
	return acks[0], nil
}
