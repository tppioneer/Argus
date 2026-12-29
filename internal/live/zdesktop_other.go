//go:build !windows

package live

import (
	"errors"
	"os"
	"syscall"
)

func zDesktopPaths() []string       { return nil }
func zDesktopVersion(string) string { return "" }
func checkZProcess(pid int) error {
	p, err := os.FindProcess(pid)
	if err != nil {
		return zProcessFailure("process.open", err)
	}
	defer p.Release()
	err = p.Signal(syscall.Signal(0))
	switch {
	case errors.Is(err, os.ErrProcessDone), errors.Is(err, syscall.ESRCH):
		return nil
	case err != nil:
		return zProcessFailure("process.state", err)
	default:
		return errZBusy
	}
}
