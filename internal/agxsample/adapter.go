//go:build agx_example

// Package agxsample demonstrates an additional chat-only ACP channel.
// No credentials, profile changes, tool grants or private dependencies.
package agxsample

import (
	"context"
	"os/exec"

	"argus.local/desktop/internal/agent"
)

const ID = "sample-acp"
const Name = "Sample ACP"

func Adapter() agent.ACPRegistration {
	return agent.ACPRegistration{
		ID: ID, Name: Name, Vendor: "Example", Binary: ID, ServerName: Name,
		Command: func(ctx context.Context, path, _, cwd string) (*exec.Cmd, string, error) {
			cmd := exec.CommandContext(ctx, path, "acp")
			cmd.Dir = cwd
			return cmd, "sample-local", nil
		},
	}
}
