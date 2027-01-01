package attention

import (
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

var logMu sync.Mutex

// Events and states are constants from the native host. Never persist a
// notification payload, raw OS error or the token used to locate its source.
func diagnostic(event, kind string, focused, minimized bool) {
	switch kind {
	case "approval", "question", "bot", "system":
	default:
		kind = "other"
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return
	}
	dir := filepath.Join(home, ".argus", "log")
	logMu.Lock()
	defer logMu.Unlock()
	if os.MkdirAll(dir, 0700) != nil {
		return
	}
	path := filepath.Join(dir, "notifications.log")
	if st, err := os.Stat(path); err == nil && st.Size() >= 512*1024 {
		if os.Rename(path, path+".1") != nil {
			return
		}
	}
	f, err := os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600)
	if err != nil {
		return
	}
	defer f.Close()
	fmt.Fprintf(f, "%s event=%s kind=%s focused=%t minimized=%t\n", time.Now().UTC().Format(time.RFC3339Nano), event, kind, focused, minimized)
}
