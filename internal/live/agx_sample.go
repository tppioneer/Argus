//go:build agx_example

package live

import (
	"argus.local/desktop/internal/agent"
	"argus.local/desktop/internal/agxsample"
	"context"
	"os"
)

func init() {
	a := agxsample.Adapter()
	a.Inspect = func(ctx context.Context, i agent.Installation) agent.Installation {
		i.Reason = "无法核对样例 ACP"
		dir, err := os.MkdirTemp("", "argus-sample-")
		if err != nil {
			return i
		}
		defer os.RemoveAll(dir)
		cmd, _, err := a.Command(ctx, i.Path, dir, dir)
		if err != nil {
			return i
		}
		h, err := probeACP(ctx, cmd)
		if err != nil || h.AgentInfo.Name != a.ServerName || !h.resume() {
			return i
		}
		i.Version = h.AgentInfo.Version
		i.Protocol = "ACP v1"
		i.Features = agent.Features{Text: true, Stream: true, Queue: true, ReadOnly: true, Resume: true}
		i.Models = []string{"sample-model"}
		i.DefaultModel = i.Models[0]
		i.Reason = ""
		return i
	}
	registerACP(a)
}
