package live

import "testing"

func TestChooseObservation(t *testing.T) {
	a := BotSubscription{Bot: "a", ID: "one", Priority: 8}
	b := BotSubscription{Bot: "b", ID: "two", Priority: 2}
	chosen, state := chooseSubscription([]BotSubscription{b, a})
	if chosen != "one" || state != "candidate" {
		t.Fatal(chosen, state)
	}
	b.Ticket = "existing"
	chosen, state = chooseSubscription([]BotSubscription{a, b})
	if chosen != "two" || state != "linked" {
		t.Fatal(chosen, state)
	}
}

func TestObserveTwoBots(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	p := useDefaultProject(t, s)
	v := EventSource{Instance: "sample", Enabled: true, Revision: 1, EventManifest: EventManifest{Account: "dev"}}
	if _, err = s.db.Exec("INSERT INTO event_sources VALUES(?,1,?,1,0)", v.Instance, string(encode(v))); err != nil {
		t.Fatal(err)
	}
	var candidates []BotSubscription
	for i := range 2 {
		b := ProjectBot{ID: uid(), Name: "巡检", ProjectID: p.ID, Revision: 1}
		if _, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", b.ID, p.ID, string(encode(b))); err != nil {
			t.Fatal(err)
		}
		c, err := s.InitialBotConversation(b.ID)
		if err != nil {
			t.Fatal(err)
		}
		x, err := s.SaveObservation(BotSubscription{Bot: b.ID, Project: p.ID, Topic: c.ID, Instance: v.Instance, SourceRevision: 1, Priority: i, Active: true})
		if err != nil {
			t.Fatal(err)
		}
		candidates = append(candidates, x)
	}
	prod := producer{v.Instance, v.Account, ""}
	_, err = prod.accept(s.db, []sourceEvent{{ID: "1", Resource: "dts/25761008", Revision: "1", Type: "dts", Actor: "dev"}}, []string{"observe"}, "", "")
	if err != nil {
		t.Fatal(err)
	}
	for _, x := range candidates {
		view, e := s.BotObservations(x.Bot)
		if e != nil || len(view.Recent) != 1 || view.Recent[0].Chosen != candidates[1].ID {
			t.Fatal(view, e)
		}
	}
}
