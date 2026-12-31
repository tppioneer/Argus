package live

import (
	"path/filepath"
	"strings"

	"argus.local/desktop/internal/agent"
)

// Called by an additional build-specific file in this package during init.
// Conversation support does not grant Bot roles, extension access or presets.
func registerACP(a agent.ACPRegistration) {
	if a.Command == nil || a.ServerName == "" || filepath.Base(a.Binary) != a.Binary || strings.ContainsAny(a.Binary, "/\\:") {
		panic("invalid ACP program: " + a.ID)
	}
	ch := channelSpec{id: a.ID, label: a.Name, protocol: "ACP", binary: a.Binary, manual: a.Binary + ".exe",
		inspect: a.Inspect, sessions: acpSessions(), link: linkedACP{a.ServerName, a.Command}}
	if a.History {
		ch.history = acpHistory
	}
	registerProduct(productSpec{id: a.ID, name: a.Name, vendor: a.Vendor, guide: a.Guide, channels: []channelSpec{ch}})
}
