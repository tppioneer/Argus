//go:build !windows

package live

import "os/exec"

func prepare(cmd *exec.Cmd)                   {}
func supervise(cmd *exec.Cmd) (func(), error) { return func() {}, nil }

func launchReference(value string, specific, web bool) error { return unavailable }
