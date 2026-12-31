package live

import (
	"bytes"
	"encoding/json"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	"github.com/pelletier/go-toml/v2"
	"github.com/tidwall/jsonc"
)

// Never send native configuration, command arguments or credentials to the renderer.
type mcpTransfer struct {
	URL          string
	Command      []string
	Headers, Env map[string]string
	BearerEnv    string
}

// A URL path may itself be a credential. Only display the origin.
func mcpOrigin(m map[string]any) string {
	for _, key := range []string{"url", "serverUrl"} {
		if v, ok := m[key].(string); ok && cleanEndpoint(v) {
			u, _ := url.Parse(v)
			return u.Scheme + "://" + u.Host
		}
	}
	return ""
}

func mcpGroup(name string, m map[string]any, fallback string) string {
	for _, k := range []string{"url", "serverUrl"} {
		if v, ok := m[k].(string); ok && cleanEndpoint(v) {
			return digest(encode([]string{name, v}))
		}
	}
	if cmd := mcpCommand(m); len(cmd) > 0 {
		return digest(encode([]any{name, cmd, m["cwd"]}))
	}
	return fallback
}

func mcpCommand(m map[string]any) []string {
	if exe, ok := m["command"].(string); ok && exe != "" {
		var args []string
		if m["args"] != nil && json.Unmarshal(encode(m["args"]), &args) != nil {
			return nil
		}
		return append([]string{exe}, args...)
	}
	var args []string
	if json.Unmarshal(encode(m["command"]), &args) != nil || m["args"] != nil {
		return nil
	}
	return args
}

func mcpFields(t ToolTarget) []string {
	switch t.Agent {
	case "opencode", "opencode-acp":
		return []string{"mcp"}
	case "codex":
		return []string{"mcp_servers"}
	case "zcode":
		return []string{"mcp", "servers"}
	default:
		return []string{"mcpServers"}
	}
}
func mcpEntries(m map[string]any, keys []string) map[string]any {
	for _, k := range keys {
		m = nativeMap(m[k])
	}
	return m
}

func transferableMCP(t ToolTarget, i NativeItem, auth bool) (mcpTransfer, error) {
	var out mcpTransfer
	cfg, e := nativeConfig(i.path)
	if e != nil {
		return out, unavailable
	}
	keys := mcpFields(t)
	if i.Provider == "兼容目录" {
		keys = []string{"mcpServers"}
	}
	m := nativeMap(mcpEntries(cfg, keys)[i.Name])
	// Do not silently lose access controls, working directories or other
	// transport-specific semantics when converting native formats.
	for k, v := range m {
		switch k {
		case "url", "serverUrl":
			if out.URL != "" {
				return out, unavailable
			}
			out.URL, _ = v.(string)
			if !cleanEndpoint(out.URL) {
				return out, unavailable
			}
		case "type":
			if v != "remote" && v != "local" && v != "http" && v != "stdio" && v != "streamable-http" {
				return out, unavailable
			}
		case "enabled", "disabled", "command", "args":
		case "headers", "http_headers", "environment", "env":
			if !auth {
				continue
			}
			var values map[string]string
			if json.Unmarshal(encode(v), &values) != nil {
				return out, unavailable
			}
			if k == "environment" || k == "env" {
				if out.Env != nil {
					return out, unavailable
				}
				out.Env = values
			} else {
				if out.Headers != nil {
					return out, unavailable
				}
				out.Headers = values
			}
		case "bearer_token_env_var":
			if auth {
				out.BearerEnv, _ = v.(string)
				if !toolName.MatchString(out.BearerEnv) {
					return out, unavailable
				}
			}
		default:
			return out, unavailable
		}
	}
	// Normalize OpenCode references without resolving their secret values.
	if strings.HasPrefix(t.Agent, "opencode") && len(out.Headers) == 1 {
		v := out.Headers["Authorization"]
		if strings.HasPrefix(v, "Bearer {env:") && strings.HasSuffix(v, "}") {
			name := strings.TrimSuffix(strings.TrimPrefix(v, "Bearer {env:"), "}")
			if toolName.MatchString(name) {
				out.BearerEnv = name
				out.Headers = nil
			}
		}
	}
	if m["enabled"] == false || m["disabled"] == true {
		return out, unavailable
	}
	out.Command = mcpCommand(m)
	if len(out.Command) == 0 && (m["command"] != nil || m["args"] != nil) {
		return out, unavailable
	}
	if len(out.Command) > 0 {
		// Arguments are opaque and may contain inline secrets. Do not carry them
		// across when credentials are excluded, except supported package commands.
		if !auth && !(len(out.Command) == 3 && out.Command[0] == "npx" && out.Command[1] == "-y" && fixedPackage.MatchString(out.Command[2])) {
			return out, unavailable
		}
		if out.URL != "" || len(out.Headers) > 0 || out.BearerEnv != "" || out.Command[0] == "" {
			return out, unavailable
		}
	} else if !cleanEndpoint(out.URL) || len(out.Env) > 0 {
		return out, unavailable
	}
	return out, nil
}

func (m mcpTransfer) native(t ToolTarget) (map[string]any, error) {
	oc := strings.HasPrefix(t.Agent, "opencode")
	v := map[string]any{}
	if m.URL != "" {
		key := "url"
		if t.Agent == "agy" {
			key = "serverUrl"
		}
		v[key] = m.URL
		if oc {
			v["type"] = "remote"
		}
		if len(m.Headers) > 0 {
			field := "headers"
			if t.Agent == "codex" {
				field = "http_headers"
			}
			v[field] = m.Headers
		}
		if m.BearerEnv != "" {
			switch {
			case t.Agent == "codex":
				v["bearer_token_env_var"] = m.BearerEnv
			case oc && len(m.Headers) == 0 && toolName.MatchString(m.BearerEnv):
				v["headers"] = map[string]string{"Authorization": "Bearer {env:" + m.BearerEnv + "}"}
			default:
				return nil, unavailable
			}
		}
	} else {
		if len(m.Command) == 0 {
			return nil, unavailable
		}
		env := "env"
		if oc {
			v["type"] = "local"
			v["command"] = m.Command
			env = "environment"
		} else {
			v["command"] = m.Command[0]
			v["args"] = m.Command[1:]
		}
		if len(m.Env) > 0 {
			v[env] = m.Env
		}
	}
	// Never reinterpret template directives from another client as local file reads.
	raw := string(encode(v))
	if strings.Contains(raw, "{file:") || strings.Contains(raw, "${") || strings.Contains(raw, "{env:") && !oc {
		return nil, unavailable
	}
	return v, nil
}

// Insert one member at the start of the deepest existing object. jsonc.ToJSON
// preserves offsets so comments, trailing commas and unrelated settings survive.
func insertJSON(raw []byte, keys []string, entry any) ([]byte, error) {
	clean := jsonc.ToJSON(raw)
	if !json.Valid(clean) {
		return nil, unavailable
	}
	dec := json.NewDecoder(bytes.NewReader(clean))
	for j, key := range keys {
		start, e := dec.Token()
		if e != nil || start != json.Delim('{') {
			return nil, unavailable
		}
		pos := dec.InputOffset()
		populated := dec.More()
		found := false
		for dec.More() {
			k, e := dec.Token()
			if e != nil {
				return nil, e
			}
			if k == key {
				found = true
				break
			}
			var skip json.RawMessage
			if dec.Decode(&skip) != nil {
				return nil, unavailable
			}
		}
		if found {
			continue
		}
		for n := len(keys) - 1; n > j; n-- {
			entry = map[string]any{keys[n]: entry}
		}
		member := append(encode(key), ':', ' ')
		member = append(member, encode(entry)...)
		if populated {
			member = append(member, ',')
		}
		return bytes.Join([][]byte{raw[:pos], member, raw[pos:]}, nil), nil
	}
	return nil, unavailable
}

func mcpPatch(t ToolTarget, name string, source mcpTransfer) ([]byte, error) {
	entry, e := source.native(t)
	if e != nil {
		return nil, e
	}
	raw, e := readNativeFile(t.Config)
	if os.IsNotExist(e) {
		raw = nil
	} else if e != nil {
		return nil, unavailable
	}
	keys := mcpFields(t)
	var check map[string]any
	if t.Agent == "codex" {
		b, e := toml.Marshal(map[string]any{"mcp_servers": map[string]any{name: entry}})
		if e != nil {
			return nil, unavailable
		}
		// Appending a parent table would redefine [mcp_servers] in existing files.
		b = bytes.TrimPrefix(b, []byte("[mcp_servers]\n"))
		raw = append(append(raw, '\n'), b...)
		e = toml.Unmarshal(raw, &check)
		if e != nil {
			return nil, unavailable
		}
	} else {
		if raw == nil {
			raw = []byte("{}\n")
		}
		raw, e = insertJSON(raw, append(keys, name), entry)
		if e != nil || json.Unmarshal(jsonc.ToJSON(raw), &check) != nil {
			return nil, unavailable
		}
	}
	if len(raw) > 4<<20 || !bytes.Equal(encode(mcpEntries(check, keys)[name]), encode(entry)) {
		return nil, unavailable
	}
	return raw, nil
}

func writeMCP(dest, before string, raw []byte) bool {
	root := filepath.Dir(dest)
	if !straightRoot(root) || os.MkdirAll(root, 0700) != nil {
		return false
	}
	tmp, e := os.CreateTemp(root, ".argus-mcp-*")
	if e != nil {
		return false
	}
	defer os.Remove(tmp.Name())
	_, e = tmp.Write(raw)
	if tmp.Close() != nil || e != nil || configStamp(dest) != before {
		return false
	}
	return os.Rename(tmp.Name(), dest) == nil && configStamp(dest) == digest(raw)
}
