//go:build !windows

package live

import (
	"errors"
	"os"
	"syscall"
)

func zDesktopPaths() []string       { return nil }
func zDesktopVersion(string) string { return "" }
func zProcessRunning(pid int) bool {
	p, e := os.FindProcess(pid)
	if e != nil {
		return true
	}
	err := p.Signal(syscall.Signal(0))
	return !errors.Is(err, os.ErrProcessDone) && !errors.Is(err, syscall.ESRCH)
}
