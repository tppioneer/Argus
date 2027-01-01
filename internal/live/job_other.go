//go:build !windows

package live

import (
	"argus.local/desktop/internal/performance"

	"os/exec"
)

func prepare(cmd *exec.Cmd)                   {}
func supervise(cmd *exec.Cmd) (func(), error) { return func() {}, nil }

func launchReference(value string, specific, web bool) error { return unavailable }

func superviseAs(cmd *exec.Cmd, role performance.Role) (func(), error) { return supervise(cmd) }
