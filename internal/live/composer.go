package live

import (
	"slices"
	"strings"
)

// Capture preferences at admission. Never mutate the exported command fields:
// the operation digest must still match an exact retry from the caller.
func (c *Command) capturePreferences(profile ProductModels) {
	c.steerOnEnter = profile.SteerOnEnter
	if c.Effort == "" {
		c.defaults = profile.Efforts
	}
}

func (it *Item) applyDefault(model string, defaults map[string]string) {
	if it.Effort == "" && model != "" && defaults[model] != "" {
		it.Effort, it.EffortModel = defaults[model], model
	}
}

// Queue changes run under Service.mu, preserving item identity, attachments,
// references and the effort captured when the message was originally sent.
func (a *session) changeQueued(c Command) error {
	index := func(id string) int {
		return slices.IndexFunc(a.Queue, func(it Item) bool { return it.ID == id && it.State == "queued" })
	}
	i := index(c.Target)
	if i < 0 {
		return stale
	}
	if c.Action == "editQueued" {
		if strings.TrimSpace(c.Text) == "" {
			return stale
		}
		a.Queue[i].Text = c.Text
		return nil
	}
	j := index(c.Destination)
	if j < 0 {
		return stale
	}
	for _, q := range a.Queue[min(i, j) : max(i, j)+1] {
		if q.State != "queued" {
			return stale
		}
	}
	it := a.Queue[i]
	a.Queue = slices.Insert(slices.Delete(a.Queue, i, i+1), j, it)
	return nil
}
