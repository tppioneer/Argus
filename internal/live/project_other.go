//go:build !windows

package live

import (
	"fmt"
	"os"
	"syscall"
)

func directoryKey(f *os.File) (string, error) {
	info, err := f.Stat()
	if err != nil {
		return "", err
	}
	st := info.Sys().(*syscall.Stat_t)
	return fmt.Sprintf("%x:%x", st.Dev, st.Ino), nil
}
