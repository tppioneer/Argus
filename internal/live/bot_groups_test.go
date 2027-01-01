package live

import (
	"argus.local/desktop/internal/agent"
	"sync"
	"testing"
)

// Three local result producers, two Bots and two batches per Bot. This
// exercises persistence and lookup without scheduling external model calls.
func TestBotGroupMembers(t *testing.T) {
	root := t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if s != nil {
			Close(s)
		}
	}()
	p := useDefaultProject(t, s)
	agents := []string{"codex", "opencode-acp", "dsh", "agy", "zcode"}
	type job struct {
		batch  *Batch
		member *session
	}
	var jobs []job
	for range 2 {
		b := ProjectBot{ID: uid(), Name: "巡检", ProjectID: p.ID, Revision: 1}
		if _, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", b.ID, p.ID, string(encode(b))); err != nil {
			t.Fatal(err)
		}
		for _, size := range []int{12, 13} {
			batch := &Batch{ID: uid(), BotID: b.ID, ConversationID: uid(), ProjectID: p.ID, State: "done", Revision: 1}
			for i := range size {
				a := newSession()
				ag := agents[i%len(agents)]
				a.Session = Session{ID: uid(), TaskID: uid(), BatchID: batch.ID, Thread: uid(), Profile: ag, ProjectID: p.ID, Directory: p.Directory, State: "offline", Title: "巡检回执", Installation: agent.Installation{Agent: ag}}
				batch.Tasks = append(batch.Tasks, Task{ID: a.TaskID, SessionID: a.ID, State: "analyzed"})
				jobs = append(jobs, job{batch, a})
			}
			if _, err = s.db.Exec("INSERT INTO bot_batches VALUES(?,?,1,?)", batch.ID, b.ID, string(encode(batch))); err != nil {
				t.Fatal(err)
			}
		}
	}
	var producers sync.WaitGroup
	for n := range 3 {
		producers.Go(func() {
			for i := n; i < len(jobs); i += 3 {
				j := jobs[i]
				s.mu.Lock()
				s.bindBotGroup(j.member, j.batch)
				s.sessions[j.member.ID] = j.member
				s.order = append(s.order, j.member.ID)
				e := s.commit(j.member, nil)
				s.mu.Unlock()
				if e != nil {
					t.Error(e)
					return
				}
			}
		})
	}
	producers.Wait()
	Close(s)
	s, err = open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	owned, err := s.groupedThreads()
	if err != nil || len(owned) != 50 {
		t.Fatal(err, len(owned))
	}
	totals := map[string]int{}
	for _, j := range jobs {
		a := s.sessions[j.member.ID]
		if a == nil || a.Thread != j.member.Thread || a.BotOwner != j.batch.BotID || a.GroupState != "local" || a.Directory != p.Directory || !owned[productID(a.Installation.Agent)+"/"+a.Thread] {
			t.Fatal("member binding", j.member.ID)
		}
		totals[a.BotOwner]++
	}
	if len(totals) != 2 || totals[jobs[0].batch.BotID] != 25 {
		t.Fatal(totals)
	}
	hits, e := s.SearchCatalog("巡检回执")
	if e != nil || len(hits) != 50 {
		t.Fatal(e, len(hits))
	}
}

// Construct the already-enrolled fixture used by the native resume test.
func (s *Service) setBotGrouping(id string, revision int, enabled bool) (ProjectBot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ProjectBot{}, unavailable
	}
	bot, e := s.bot(id)
	if e != nil || bot.Revision != revision {
		return ProjectBot{}, stale
	}
	bot.NativeGroup = enabled
	bot.Revision++
	res, e := s.db.Exec("UPDATE project_bots SET revision=?,data=? WHERE id=? AND revision=?", bot.Revision, string(encode(bot)), id, revision)
	if e != nil {
		return ProjectBot{}, e
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return ProjectBot{}, stale
	}
	_ = s.db.QueryRow("SELECT board FROM bot_boards WHERE bot=?", id).Scan(&bot.BoardID)
	return bot, nil
}
