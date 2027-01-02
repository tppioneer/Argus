package live

import (
	"context"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	"argus.local/desktop/internal/agent"
)

type probeFunc func(context.Context, agent.Installation) agent.Installation

// The host owns command validation, transactions, queues and dispatch.
// Only the protocol-specific command and turn drivers vary.
type sessionProvider struct {
	command   func(*Service, Command, *session, agent.Installation, *session, *Batch, string) (string, error)
	speak     func(*Service, context.Context, context.CancelFunc, *session, *nativeTurn) (string, error)
	appServer bool
}

func appServerSessions() sessionProvider {
	return sessionProvider{command: (*Service).codexCommand, appServer: true}
}
func runSessions() sessionProvider { return sessionProvider{command: (*Service).openCommand} }
func acpSessions() sessionProvider {
	return sessionProvider{command: (*Service).openCommand, speak: (*Service).speakACP}
}
func zSessions() sessionProvider {
	return sessionProvider{command: (*Service).openCommand, speak: (*Service).speakZ}
}

// Registrations are contributed at package initialization. Only the factories
// are shared. Each service owns its own book, catalog, processes and state.
type channelSpec struct {
	extensions                          extensionProvider
	bot                                 botProvider
	permission                          permissionProvider
	history                             nativeSource
	rename                              func(*Service, context.Context, renameTarget, string) RenameReceipt
	link                                linkedACP
	modelCatalog                        func(context.Context, *agent.Installation)
	modelBudget                         time.Duration
	sessions                            sessionProvider
	chatOrder                           int
	id, label, protocol, binary, manual string
	inspect                             probeFunc
	inspectPermission                   bool
}
type productSpec struct {
	settingsOrder           int
	id, name, vendor, guide string
	channels                []channelSpec
}
type agentRegistry struct {
	products []productSpec
	channels map[string]channelSpec
	owners   map[string]string
}

var contributions []productSpec

func registerProduct(p productSpec) {
	if frozen.channels != nil {
		panic("Agent directory already frozen")
	}
	p.channels = slices.Clone(p.channels)
	contributions = append(contributions, p)
}
func builtins() []productSpec {
	return []productSpec{
		{settingsOrder: 1, id: "codex", name: "Codex", vendor: "OpenAI",
			guide: "https://github.com/openai/codex#quickstart", channels: []channelSpec{
				{id: "codex", extensions: codexExtensions, bot: botProvider{worker: true, changes: true, controller: hostSupported},
					permission:   permissionProvider{defaults: []string{"full"}},
					history:      codexHistory,
					rename:       renameCodexThread,
					modelCatalog: codexModels, modelBudget: 10 * time.Second,
					sessions: appServerSessions(), chatOrder: 1,
					label: "Codex", protocol: "App Server · stdio", binary: "codex", manual: "codex.exe",
				},
			}},
		{settingsOrder: 5, id: "opencode", name: "OpenCode", vendor: "OpenCode",
			guide: "https://opencode.ai/docs/", channels: []channelSpec{
				{id: "opencode", extensions: openExtensions, bot: botProvider{worker: true},
					permission:   permissionProvider{defaults: []string{"auto"}, onChoice: clearPreset},
					rename:       renameOpenThread,
					modelCatalog: openModels, modelBudget: 15 * time.Second,
					sessions: runSessions(), chatOrder: 6,
					label: "OpenCode", protocol: "run · JSON", binary: "opencode",
					inspect: inspectOpen,
				},
				{id: "opencode-acp", extensions: openExtensions, bot: botProvider{worker: true, changes: true, controller: hostSupported, launch: openController, restrict: restrictOpenWorker},
					permission:   permissionProvider{defaults: []string{"auto"}, configure: openModes, onChoice: openChoice},
					history:      acpHistory,
					rename:       renameOpenThread,
					link:         linkedACP{"OpenCode", linkedOpen},
					modelCatalog: openModels, modelBudget: 15 * time.Second,
					sessions: acpSessions(), chatOrder: 5,
					label: "OpenCode ACP", protocol: "ACP", binary: "opencode", manual: "opencode.exe",
					inspect: inspectOpenACP, inspectPermission: true,
				},
			}},
		{settingsOrder: 3, id: "dsh", name: "DeepSeek Harness", vendor: "DeepSeek",
			guide: "https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md", channels: []channelSpec{
				{id: "dsh", extensions: dshExtensions, bot: botProvider{worker: true, changes: true, controller: hostSupported, launch: dshController, restrict: restrictDSHWorker},
					permission: permissionProvider{defaults: []string{"workspace-write", "danger-full-access"}, configure: dshModes, onChoice: clearPreset},
					history:    acpHistory,
					link:       linkedACP{"deepseek-harness-acp", linkedDSH},
					sessions:   acpSessions(), chatOrder: 4,
					label: "DeepSeek Harness", protocol: "ACP", binary: "dsh", manual: "dsh.exe",
					inspect: inspectDSH, inspectPermission: true,
				},
			}},
		{settingsOrder: 4, id: "agy", name: "Antigravity", vendor: "Google",
			guide: "https://antigravity.google/product/antigravity-cli", channels: []channelSpec{
				{id: "agy", extensions: agyExtensions, bot: botProvider{worker: true, contractChanges: true, controller: agyHostVersion, launch: agyController},
					permission: permissionProvider{defaults: []string{"default", "accept-edits", "auto", "plan", "yolo"}, keepDefault: true, onChoice: agyChoice},
					history:    acpHistory,
					link:       linkedACP{"Antigravity ACP Server", linkedAgy},
					sessions:   acpSessions(), chatOrder: 3,
					label: "Antigravity", protocol: "ACP", binary: "agy", manual: "agy.exe",
					inspect: inspectAgy, inspectPermission: true,
				},
			}},
		{settingsOrder: 2, id: "zcode", name: "ZCode", vendor: "Z.ai",
			guide: "https://github.com/zai-org/ZCode#readme", channels: []channelSpec{
				{id: "zcode", extensions: zcodeExtensions, bot: botProvider{worker: true, contractChanges: true, controller: zHostVersion},
					permission: permissionProvider{defaults: []string{"build", "guarded", "plan", "yolo"}, configure: zModes},
					history:    zHistory,
					rename:     (*Service).renameZCode,
					sessions:   zSessions(), chatOrder: 2,
					label: "ZCode", protocol: "ZCode Protocol", binary: "zcode", manual: "zcode.mjs",
					inspect: inspectZ, inspectPermission: true,
				},
			}},
	}
}

var registryOnce sync.Once
var frozen agentRegistry

func directory() *agentRegistry {
	registryOnce.Do(func() {
		extra := slices.Clone(contributions)
		slices.SortFunc(extra, func(a, b productSpec) int { return strings.Compare(a.id, b.id) })
		r := agentRegistry{products: append(builtins(), extra...), channels: map[string]channelSpec{}, owners: map[string]string{}}
		valid := regexp.MustCompile("^[a-z][a-z0-9-]{0,63}$")
		for _, p := range r.products {
			if len(p.channels) == 0 || p.channels[0].id != p.id || p.name == "" {
				panic("invalid product registration: " + p.id)
			}
			for _, ch := range p.channels {
				if !valid.MatchString(ch.id) || r.owners[ch.id] != "" || ch.binary == "" || ch.label == "" || ch.protocol == "" || ch.sessions.command == nil || ch.id != "codex" && ch.inspect == nil {
					panic("invalid or duplicate channel registration: " + ch.id)
				}
				r.channels[ch.id] = ch
				r.owners[ch.id] = p.id
			}
		}
		frozen = r
	})
	return &frozen
}
func channelFor(id string) channelSpec { return directory().channels[id] }
func (s *Service) AgentDirectory() agent.Directory {
	d := agent.Directory{SchemaVersion: 1}
	for index, p := range directory().products {
		order := p.settingsOrder
		if order == 0 {
			order = index + 10
		}
		out := agent.Product{SettingsOrder: order, ProductID: p.id, Name: p.name, Vendor: p.vendor, IconKey: p.id, Guide: p.guide}
		for _, ch := range p.channels {
			actions := []string{"chat"}
			if ch.bot.worker {
				actions = append(actions, "worker")
			}
			if ch.bot.changes {
				actions = append(actions, "changes")
			}
			if ch.bot.contractChanges {
				actions = append(actions, "contractChanges")
			}
			if ch.bot.controller != nil {
				actions = append(actions, "controller")
			}
			rank := ch.chatOrder
			if rank == 0 {
				rank = 100
			}
			if ch.manual != "" {
				actions = append(actions, "pick")
			}
			if ch.history != nil {
				actions = append(actions, "history")
			}
			if ch.extensions != nil {
				actions = append(actions, "extensions")
			}
			if ch.rename != nil {
				actions = append(actions, "rename")
			}
			if len(ch.permission.defaults) > 0 {
				actions = append(actions, "access")
			}
			out.Channels = append(out.Channels, agent.Channel{ChatOrder: rank, ChannelID: ch.id, Label: ch.label, Protocol: ch.protocol, Actions: actions})
		}
		d.Products = append(d.Products, out)
	}
	return d
}
