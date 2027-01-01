package live

import (
	"testing"
	"time"
)

func assignmentInbox(t *testing.T, paths ...string) (*Service, producer, ProjectBot, string) {
	t.Helper()
	s, v, bot, topic := sampleInbox(t, paths...)
	v.Mapping = &SourceMapping{Kind: "dts", Service: SourceTool{Server: "tracker", Source: "sample"}, Fields: map[string]string{"status": "state", "assignee": "owner", "actor": "reporter", "time": "assigned", "repo": "repo", "summary": "title"}}
	if _, err := s.db.Exec("UPDATE event_sources SET manifest=? WHERE id=?", string(encode(v)), v.Instance); err != nil {
		t.Fatal(err)
	}
	p := producer{v.Instance, v.Account, ""}
	prior := assigned("25761007")
	prior.OccurredAt = time.Now().Add(-time.Hour).Format(time.RFC3339)
	if _, err := p.accept(s.db, []sourceEvent{prior}, []string{"observe"}, "", ""); err != nil {
		t.Fatal(err)
	}
	for i := range 2 {
		other := bot
		id := topic
		if i == 0 {
			other.ID = uid()
		}
		other.Program = "codex-sample"
		if len(paths) > 0 {
			other.Program = paths[0]
		}
		other.Limit = 3
		if _, err := s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data", other.ID, other.ProjectID, string(encode(other))); err != nil {
			t.Fatal(err)
		}
		if i == 0 {
			c, err := s.InitialBotConversation(other.ID)
			if err != nil {
				t.Fatal(err)
			}
			id = c.ID
		}
		_, err := s.SaveObservation(BotSubscription{Bot: other.ID, BotRevision: 1, Project: other.ProjectID, Topic: id, Instance: v.Instance, SourceRevision: 1, Actor: "lead", Assignee: "dev", Repo: "repo", Priority: i + 1, Active: true, Auto: "new", Worker: "codex", Budget: 10})
		if err != nil {
			t.Fatal(err)
		}
	}
	return s, p, bot, topic
}
func assigned(id string) sourceEvent {
	return sourceEvent{ID: id, Revision: "1", Resource: id, Summary: "排查导出", Repo: "repo", Actor: "lead", Assignee: "dev", Status: "assigned", Type: "dts", OccurredAt: time.Now().Add(time.Second).Format(time.RFC3339Nano)}
}
func TestAssignedTask(t *testing.T) {
	s, p, bot, topic := assignmentInbox(t)
	if _, err := p.accept(s.db, []sourceEvent{assigned("25761008")}, []string{"observe"}, "", "p1"); err != nil {
		t.Fatal(err)
	}
	b, c, ok := s.nextLocked()
	if !ok || b.BotID != bot.ID || b.ConversationID != topic || b.Mode != "read" || b.Tasks[0].Mandate.Source != "subscription" || c.Agent != "codex" {
		t.Fatal(ok, b.ID, c.Agent)
	}
}
