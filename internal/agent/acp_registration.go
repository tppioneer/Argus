package agent

import (
	"context"
	"os/exec"
)

// ACPRegistration is the build-time seam for a standalone ACP executable.
// Binary is the PATH stem, ServerName is the ACP initialize identity.
// Inspect declares only verified capabilities. Command returns the native
// process and a stable, non-secret profile identifier for linked history.
type ACPRegistration struct {
	ID, Name, Vendor, Binary, ServerName, Guide string
	Inspect                                     func(context.Context, Installation) Installation
	Command                                     func(ctx context.Context, path, root, cwd string) (*exec.Cmd, string, error)
	History                                     bool
}
