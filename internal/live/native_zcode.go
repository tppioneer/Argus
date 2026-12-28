package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

func init() { nativeSources["zcode"] = zHistory }
func linkedZ(ctx context.Context, path, dir string) (*exec.Cmd, string, error) {
	root := os.Getenv("ZCODE_DATA_BASE_DIR")
	if root == "" {
		var e error
		root, e = os.UserHomeDir()
		if e != nil {
			return nil, "", e
		}
	}
	if !localPath(root) {
		return nil, "", stale
	}
	cmd := zCommand(ctx, path, dir)
	cmd.Env = append(isolatedEnv("ZCODE_", "NODE_OPTIONS=", "NODE_PATH="), "ZCODE_DATA_BASE_DIR="+root)
	return cmd, digest(encode([]string{"zcode", filepath.Clean(root)})), nil
}

type zMessage struct {
	Info struct {
		Role, MessageID, SessionID string
		Semantics                  struct{ UIVisibility string }
		Metadata                   struct{ Visibility string }
	}
	Parts []struct {
		Type, Text         string
		Synthetic, Ignored bool
	}
}

func zHistory(ctx context.Context, i agent.Installation, scope []Project, target string) ([]nativeRow, error) {
	if zDesktopLayout(i.Path) {
		return zDesktopRows(ctx, i, scope, target)
	}
	if !zLayout(i.Path) {
		return nil, stale
	}
	dir, e := os.MkdirTemp("", "argus-index-")
	if e != nil {
		return nil, e
	}
	defer os.RemoveAll(dir)
	cmd, space, e := linkedZ(ctx, i.Path, dir)
	if e != nil {
		return nil, e
	}
	c, e := startACP(cmd)
	if e != nil {
		return nil, e
	}
	defer c.close()
	z := zPeer{pipe: c}
	rows := []nativeRow{}
	global := scope == nil && target == ""
	if global {
		scope = []Project{{}}
	}
	for _, p := range scope {
		var result struct {
			Sessions []struct {
				Archived                              *bool
				SessionID, Title, Status, SessionKind string
				UpdatedAt                             int64
				Workspace                             struct{ WorkspacePath string }
			}
		}
		params := object{"workspace": object{"workspacePath": p.Directory, "workspaceKey": digest([]byte(p.Directory))}, "limit": 10000}
		if target != "" {
			params["sessionIds"] = []string{target}
		}
		if global {
			delete(params, "workspace")
		}
		if e = z.call("session/list", params, &result); e != nil {
			return nil, e
		}
		for _, v := range result.Sessions {
			if global {
				p.Directory = v.Workspace.WorkspacePath
			}
			if v.SessionID == "" || target != "" && target != v.SessionID || v.SessionKind != "interactive" || !global && v.Status != "idle" || !samePath(v.Workspace.WorkspacePath, p.Directory) {
				continue
			}
			r := nativeRow{project: p, thread: v.SessionID, namespace: space, profile: space, title: v.Title, updated: time.UnixMilli(v.UpdatedAt).Local().Format(time.RFC3339Nano), coverage: "full"}
			r.archiveKnown, r.archived = archiveSignal(v.Archived, nil)
			if v.Status == "archived" {
				r.archiveKnown, r.archived = true, true
			}
			if r.archived && !global {
				continue
			}
			if target != "" {
				snap, e := z.connect(p.Directory, target, "", "")
				if e != nil {
					return nil, e
				}
				model := snap.Settings.Model.Current
				if model.ProviderID == "" || model.ModelID == "" {
					return nil, stale
				}
				r.info = snap.catalog()
				r.model = r.info.DefaultModel
				if r.model == "" {
					return nil, stale
				}
				r.provider = model.ProviderID
				for _, msg := range snap.Messages {
					meta := msg.Info
					if meta.SessionID != target || meta.MessageID == "" || meta.Role != "user" && meta.Role != "assistant" || meta.Semantics.UIVisibility == "hidden" || meta.Metadata.Visibility == "model-only" {
						continue
					}
					var text strings.Builder
					for _, part := range msg.Parts {
						if part.Type == "text" && !part.Synthetic && !part.Ignored {
							text.WriteString(part.Text)
						}
					}
					if text.Len() > 0 {
						r.items = append(r.items, Item{ID: "z/" + meta.MessageID, Native: meta.MessageID, Role: meta.Role, Text: text.String(), State: "complete"})
					}
				}
				if len(r.items) == 0 {
					r.coverage = "partial"
				}
			}
			rows = append(rows, r)
		}
	}
	return rows, nil
}
