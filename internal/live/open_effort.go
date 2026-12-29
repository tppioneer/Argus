package live

import (
	"argus.local/desktop/internal/agent"
	"bytes"
	"context"
	"encoding/json"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

// models --verbose interleaves one provider/model line with one JSON object.
// Retain only public capability fields, never headers, URLs or credentials.
func openDetails(raw []byte, i *agent.Installation) {
	for len(raw) > 0 {
		line, rest, found := bytes.Cut(raw, []byte("\n"))
		raw = rest
		model := strings.TrimSpace(string(line))
		if !found || !modelID.MatchString(model) || !strings.Contains(model, "/") {
			continue
		}
		var entry struct {
			ID, ProviderID string
			Limit          struct{ Context int64 }
			Variants       json.RawMessage
		}
		d := json.NewDecoder(bytes.NewReader(rest))
		if d.Decode(&entry) != nil {
			continue
		}
		raw = rest[d.InputOffset():]
		if entry.ProviderID+"/"+entry.ID != model {
			continue
		}
		if !slices.Contains(i.Models, model) {
			i.Models = append(i.Models, model)
		}
		setWindow(i, model, entry.Limit.Context)
		variants := json.NewDecoder(bytes.NewReader(entry.Variants))
		if tok, _ := variants.Token(); tok != json.Delim('{') {
			continue
		}
		var levels []string
		for variants.More() {
			name, e := variants.Token()
			var variant struct{ Disabled bool }
			if e != nil || variants.Decode(&variant) != nil {
				break
			}
			if v, ok := name.(string); ok && !variant.Disabled && modelID.MatchString(v) {
				levels = append(levels, v)
			}
		}
		setLevels(i, model, levels)
	}
}

func openCatalog(ctx context.Context, i *agent.Installation, root string, cmd *exec.Cmd) error {
	discovery := agentCommand(ctx, i.Path, "models", "--verbose")
	discovery.Dir = root
	discovery.Env = cmd.Env
	discovery.WaitDelay = time.Second
	prepare(discovery)
	if raw, err := discovery.Output(); err == nil {
		openDetails(raw, i)
		if len(i.Models) > 0 {
			return nil
		}
	}
	return openModelNames(i, cmd)
}

func openModelNames(i *agent.Installation, cmd *exec.Cmd) error {
	cmd.WaitDelay = time.Second
	prepare(cmd)
	data, err := cmd.Output()
	if err != nil {
		return err
	}
	for _, line := range strings.Split(string(data), "\n") {
		m := strings.TrimSpace(line)
		if strings.Contains(m, "/") && modelID.MatchString(m) && !slices.Contains(i.Models, m) {
			i.Models = append(i.Models, m)
		}
	}
	return nil
}

// OpenCode 2 exposes variants via its ACP catalog instead of models --verbose.
func openACPCatalog(cmd *exec.Cmd, root string, i *agent.Installation) {
	cmd.Env = append(cmd.Env, "XDG_DATA_HOME="+filepath.Join(root, "data"), "XDG_STATE_HOME="+filepath.Join(root, "state"))
	c, e := startACP(cmd)
	if e != nil {
		return
	}
	defer c.close()
	h, e := c.initialize()
	if e != nil || !strings.EqualFold(h.AgentInfo.Name, "OpenCode") {
		return
	}
	var data acpSession
	if c.call("session/new", object{"cwd": root, "mcpServers": []object{}}, &data) != nil {
		return
	}
	_, current, _ := data.model()
	if !slices.Contains(i.Models, current) {
		return
	}
	i.DefaultModel = current
	probeACPEfforts(c, data, i, nil)
}

type openTokens struct {
	Input *int64
	Cache struct{ Read, Write int64 }
}

func (a *session) openUsage(t openTokens) {
	if t.Input == nil {
		return
	}
	// OpenCode 1.x ACP contextTokens includes cached input but excludes generated output.
	used := *t.Input + t.Cache.Read + t.Cache.Write
	a.setUsage(&used, a.Installation.ContextWindows[a.Model])
}
