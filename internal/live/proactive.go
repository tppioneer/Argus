package live

const proactiveSchema = `
CREATE TABLE IF NOT EXISTS bot_actions(id TEXT PRIMARY KEY, ticket TEXT NOT NULL, binding TEXT NOT NULL, receipt TEXT NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bot_effects(id TEXT PRIMARY KEY,ticket TEXT NOT NULL,receipt TEXT NOT NULL,kind TEXT NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS bot_one_effect ON bot_effects(ticket) WHERE state='sending';
CREATE INDEX IF NOT EXISTS bot_effect_receipts ON bot_effects(receipt);
CREATE TABLE bot_policies(bot TEXT PRIMARY KEY,revision INTEGER NOT NULL,topic TEXT NOT NULL,state TEXT NOT NULL,due INTEGER NOT NULL,lease TEXT NOT NULL DEFAULT '',data TEXT NOT NULL);
CREATE TABLE bot_scopes(bot TEXT NOT NULL,revision INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(bot,revision));
CREATE TABLE bot_checks(id TEXT PRIMARY KEY,bot TEXT NOT NULL,revision INTEGER NOT NULL,started INTEGER NOT NULL,scope TEXT NOT NULL,finished INTEGER NOT NULL DEFAULT 0,state TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '');
CREATE INDEX check_history ON bot_checks(bot,started);
CREATE TABLE bot_seen(scope TEXT NOT NULL,resource TEXT NOT NULL,version TEXT NOT NULL,proof TEXT NOT NULL,PRIMARY KEY(scope,resource,version));
CREATE TABLE bot_ownership(resource TEXT PRIMARY KEY,bot TEXT NOT NULL,scope TEXT NOT NULL,batch TEXT NOT NULL UNIQUE,ticket TEXT NOT NULL,proof TEXT NOT NULL,state TEXT NOT NULL);
`

// A manual batch has its own mandate. A check can only launch its one
// recorded task, even when the user has paused discovery of new work.
func (s *Service) claimValid(b Batch) bool {
	if b.Claim == "" {
		return true
	}
	if len(b.Tasks) != 1 {
		return false
	}
	t := b.Tasks[0]
	if !b.permits(t) || t.Mandate == nil || t.Mandate.Source != "check" || t.Mandate.IntentRef != b.Authorization {
		return false
	}
	var one int
	return s.db.QueryRow(`SELECT 1 FROM bot_ownership o JOIN bot_policies p ON p.bot=o.bot
 JOIN bot_conversations c ON c.id=p.topic AND c.bot=p.bot AND c.removed=0
 WHERE o.resource=? AND o.bot=? AND o.batch=? AND p.topic=? AND json_extract(p.data,'$.Key')=o.scope AND p.state IN ('active','paused')`, b.Claim, b.BotID, b.ID, b.ConversationID).Scan(&one) == nil
}

func validContinuation(db dbReader, id string, b Batch, t Task) bool {
	if t.Ticket == nil || b.Claim == "" || !b.permits(t) {
		return false
	}
	var one int
	return db.QueryRow(`SELECT 1 FROM bot_actions a JOIN bot_ownership o ON o.ticket=a.ticket JOIN bot_policies p ON p.bot=o.bot
 WHERE a.id=? AND a.ticket=? AND a.binding=? AND o.batch=? AND o.scope=json_extract(p.data,'$.Key') AND p.state IN ('active','paused') AND a.state IN ('sending','sent','verified')`, id, t.Ticket.ID, followScope(b, t), b.ID).Scan(&one) == nil
}
