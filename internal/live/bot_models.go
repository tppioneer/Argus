package live

import (
	"errors"
	"slices"

	"argus.local/desktop/internal/agent"
)

var errBotModels = errors.New("请在 Bot 的模型设置中核对主控模型和子 Agent 轮询池")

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

func (s *Service) SaveBotModels(id string, revision int, model string, pools map[string][]string) (ProjectBot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ProjectBot{}, unavailable
	}
	bot, e := s.bot(id)
	if e != nil || revision != bot.Revision {
		return ProjectBot{}, stale
	}
	old := workRecipient(bot)
	bot.HostModel = model
	bot.WorkerPools = pools
	bot.Revision++
	if bot.validateModels() != nil || len(encode(bot)) > 64000 {
		return ProjectBot{}, errBotModels
	}
	tx, e := s.db.Begin()
	if e != nil {
		return ProjectBot{}, e
	}
	defer tx.Rollback()
	if old != workRecipient(bot) {
		if _, e = tx.Exec("UPDATE bot_policies SET state='review',revision=revision+1 WHERE bot=? AND state<>'revoked'", id); e != nil {
			return ProjectBot{}, e
		}
	}
	res, e := tx.Exec("UPDATE project_bots SET revision=?,data=? WHERE id=? AND revision=?", bot.Revision, string(encode(bot)), id, revision)
	if e != nil {
		return ProjectBot{}, e
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return ProjectBot{}, stale
	}
	if e = tx.Commit(); e != nil {
		return ProjectBot{}, e
	}
	_ = s.db.QueryRow("SELECT board FROM bot_boards WHERE bot=?", id).Scan(&bot.BoardID)
	return bot, nil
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
	load := usage.Products[id]
	load.Cursor = pref.Cursors[a.rotationKey]
	a.rotate(enabled, load, false)
	return nil
}
