package live

import (
	"argus.local/desktop/internal/agent"
	"maps"
	"slices"
	"strings"
)

// Read the preference recorded at admission, never the current composer.
// Called under Service.mu before launching the independent native process.
func (a *session) turnPreference() string {
	if a.ExecutionID == "" {
		return ""
	}
	for j := len(a.Items) - 1; j >= 0; j-- {
		it := a.Items[j]
		if it.ExecutionID == a.ExecutionID && it.Role == "user" {
			return a.preference(it)
		}
	}
	return ""
}

func (a *session) preference(it Item) string {
	if a.TaskID != "" || a.Planner || a.BatchID != "" || a.Model == "" {
		return ""
	}
	if it.EffortModel == a.Model || it.EffortModel == "auto" && a.Automatic {
		return it.Effort
	}
	return ""
}

func (a *session) declaredEffort(want string) string {
	if a.Installation.Features.Effort && slices.Contains(a.Installation.Reasoning[a.Model], want) {
		return want
	}
	return ""
}

// A missing capacity is not a zero percent reading. A new event replaces the
// last sample even when compaction has reduced the current context.
func (a *session) setUsage(used *int64, size int64) bool {
	if used == nil || *used < 0 || size <= 0 {
		return false
	}
	a.usage = &ContextUsage{Used: *used, Capacity: size}
	return true
}

// Installation maps may be shared with catalog snapshots. Always publish a
// replacement and keep native values (including unknown future variants).
func setLevels(i *agent.Installation, model string, values []string) {
	if model == "" {
		return
	}
	levels := []string{}
	for _, raw := range values {
		v := strings.TrimSpace(raw)
		if v != "" && !slices.Contains(levels, v) {
			levels = append(levels, v)
		}
	}
	next := maps.Clone(i.Reasoning)
	if len(levels) > 0 {
		if next == nil {
			next = map[string][]string{}
		}
		next[model] = levels
	} else {
		delete(next, model)
	}
	i.Reasoning = next
	i.Features.Effort = len(next) > 0
}

func setWindow(i *agent.Installation, model string, size int64) {
	if model == "" || size <= 0 {
		return
	}
	if i.ContextWindows == nil {
		i.ContextWindows = map[string]int64{}
	}
	i.ContextWindows[model] = size
}

func applyCapabilities(i *agent.Installation, b agent.Installation) {
	i.ContextWindows = b.ContextWindows
	i.Reasoning = b.Reasoning
	i.Features.Effort = len(i.Reasoning) > 0
}
