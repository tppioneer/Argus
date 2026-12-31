//go:build !windows

package acpdiag

import "os/exec"

func prepare(*exec.Cmd)                   {}
func supervise(*exec.Cmd) (func(), error) { return func() {}, nil }
