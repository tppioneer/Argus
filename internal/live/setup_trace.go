package live

import (
	"argus.local/desktop/internal/product"
	"slices"
)

var setupLaunch = uid()

// Never accept display text, paths, exceptions or command output in setup logs.
type SetupEvent struct {
	Flow, Operation, Millis, Count, Code int64
	Stage, Result, Agent                 string
}

func (s *Service) SetupTrace(e SetupEvent) {
	if !slices.Contains([]string{"agents", "back", "discover", "preview", "access", "next", "scan", "model", "permission", "validate", "confirm", "preferences", "save", "route", "projects", "workspace", "retry"}, e.Stage) ||
		!slices.Contains([]string{"start", "ok", "waiting", "error", "login", "empty", "missing", "configured", "local", "unavailable", "supported", "unsupported", "enabled", "blocked", "skipped", "shown", "cancelled", "accepted", "disabled", "unknown", "not_configured"}, e.Result) {
		return
	}
	if _, ok := directory().channels[e.Agent]; !ok {
		e.Agent = "-"
	}
	s.eventLog("setup version=%s launch=%s flow=%d op=%d stage=%s result=%s agent=%s count=%d elapsed_ms=%d code=%d", product.Version, setupLaunch, e.Flow, e.Operation, e.Stage, e.Result, e.Agent, e.Count, e.Millis, e.Code)
}
