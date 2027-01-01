package live

import (
	"errors"
	"slices"

	"argus.local/desktop/internal/agent"
)

var errBotModels = errors.New("请在 Bot 的执行配置中核对主控模型、执行者和模型策略")

func validBotModel(id string) bool {
	return modelID.MatchString(id) && id != "auto" && id != "default"
}
func (b ProjectBot) validateModels() error {
	if b.HostModel != "" && !validBotModel(b.HostModel) {
		return errBotModels
	}
	for product, models := range b.WorkerPools {
		if productID(product) != product || !channelFor(product).bot.worker || len(models) == 0 {
			return errBotModels
		}
		seen := map[string]bool{}
		for _, m := range models {
			if !validBotModel(m) || seen[m] {
				return errBotModels
			}
			seen[m] = true
		}
	}
	return nil
}

// Probe only the chosen transport. Workers without a pinned program use its preferred installation.
func (s *Service) BotModelChoices(id, path string) ([]string, error) {
	if b := channelFor(id).bot; !b.worker && b.controller == nil {
		return nil, stale
	}
	if s.catalog == nil {
		return nil, unavailable
	}
	var i agent.Installation
	if path == "" {
		if available := s.catalog.Preferred(func(agentID string) bool { return agentID == id }); len(available) > 0 {
			i = available[0]
		}
	} else {
		i = s.catalog.Inspect(id, path, false)
	}
	if !i.Usable() {
		return nil, errors.New("请在 Agent 与模型中检查接入状态")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	pref, e := s.preferences()
	if e != nil {
		return nil, e
	}
	if pref.Products[productID(id)].Disconnected {
		return nil, errBotModels
	}
	p, e := s.pool()
	if e != nil {
		return nil, e
	}
	active, _ := candidates(i, pref, p.Models)
	return slices.DeleteFunc(active, func(m string) bool { return !validBotModel(m) }), nil
}

func (s *Service) allocateNew(a *session, request string, info agent.Installation, b *Batch) error {
	if b == nil || b.BotID == "" {
		return s.allocate(a, request, info, b != nil)
	}
	bot, e := s.bot(b.BotID)
	if e != nil {
		return stale
	}
	if b.launch == 0 {
		if bot.HostModel != "" {
			if bot.hostID() != info.Agent {
				return errBotModels
			}
			request = bot.HostModel
		}
		return s.allocate(a, request, info, true)
	}
	id := productID(info.Agent)
	pool := bot.WorkerPools[id]
	if b.launch > 0 && b.launch <= len(b.Tasks) {
		t := b.Tasks[b.launch-1]
		if route := t.Routing; route != nil {
			if route.Agent != info.Agent || route.Program != t.Program {
				return errBotModels
			}
			if route.Fixed != "" {
				return s.allocate(a, route.Fixed, info, true)
			}
			pool = route.Models
		}
	}
	if len(pool) == 0 {
		return s.allocate(a, request, info, true)
	}
	pref, e := s.preferences()
	if e != nil {
		return e
	}
	usage, e := s.pool()
	if e != nil {
		return e
	}
	active, _ := candidates(info, pref, usage.Models)
	var enabled []string
	for _, m := range pool {
		if slices.Contains(active, m) {
			enabled = append(enabled, m)
		}
	}
	if pref.Products[id].Disconnected || len(enabled) == 0 {
		return errBotModels
	}
	a.rotationKey = "bot/" + bot.ID + "/" + id
	if b.launch > 0 && b.launch <= len(b.Tasks) {
		t := b.Tasks[b.launch-1]
		if t.Once != nil && t.Once.Confirmed {
			a.rotationKey = "once/" + bot.ID + "/" + id
		}
	}
	load := usage.Products[id]
	load.Cursor = pref.Cursors[a.rotationKey]
	a.rotate(enabled, load, false)
	return nil
}
