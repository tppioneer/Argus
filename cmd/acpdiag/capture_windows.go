//go:build windows && argus_capture

package main

import (
	"log"
	"os"
	"path/filepath"
	"strconv"
)

// Only compiled into the throwaway CI executable. Wails ignores WebView2
// environment overrides and accepts these settings through WindowsOptions.
func init() {
	port, err := strconv.ParseUint(os.Getenv("ARGUS_CAPTURE_PORT"), 10, 16)
	if os.Getenv("GITHUB_ACTIONS") != "true" || err != nil || port < 1024 {
		log.Fatal("Expected a CI capture port")
	}
	windowsOptions.AdditionalBrowserArgs = []string{
		"--remote-debugging-address=127.0.0.1",
		"--remote-debugging-port=" + strconv.Itoa(int(port)),
	}
	windowsOptions.WebviewUserDataPath = filepath.Join(os.Getenv("USERPROFILE"), "Edge")
}
