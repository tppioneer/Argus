package live

import (
	"slices"
	"testing"
)

func TestCommunityDirectory(t *testing.T) {
	d := new(Service).AgentDirectory()
	if len(d.Products) != len(builtins())+len(contributions) {
		t.Fatal("registration count")
	}
	d.Products = d.Products[:len(builtins())]
	var products, channels []string
	for _, p := range d.Products {
		products = append(products, p.ProductID)
		for _, c := range p.Channels {
			if productID(c.ChannelID) != p.ProductID || !slices.Contains(c.Actions, "chat") {
				t.Fatal(c)
			}
			channels = append(channels, c.ChannelID)
		}
	}
	if d.SchemaVersion != 1 || !slices.Equal(products, []string{"codex", "opencode", "dsh", "agy", "zcode"}) || !slices.Equal(channels, []string{"codex", "opencode", "opencode-acp", "dsh", "agy", "zcode"}) {
		t.Fatal(d)
	}
}

func TestOpenCodeSharedLoad(t *testing.T) {
	s, err := open(t.TempDir(), []string{})
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	for _, id := range []string{"opencode", "opencode-acp"} {
		a := newSession()
		a.ID, a.ExecutionID, a.State = uid(), uid(), "running"
		a.Installation.Agent, a.Model = id, "local/common"
		s.sessions[a.ID] = a
	}
	p, err := s.pool()
	if err != nil || len(p.Products) != len(directory().products) || p.Products["opencode"].Loads["local/common"] != 2 {
		t.Fatal(p.Products, err)
	}
}
