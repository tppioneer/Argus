//go:build windows && argus_capture

// This fixture can initialise only a new, disposable Windows CI profile.
package main

import (
	"log"
	"os"
	"path/filepath"
	"strings"

	"argus.local/desktop/internal/live"
)

func check(err error) {
	if err != nil {
		log.Fatal("Could not prepare the synthetic conversation profile")
	}
}

func main() {
	home, err := os.UserHomeDir()
	check(err)
	if os.Getenv("GITHUB_ACTIONS") != "true" || !strings.EqualFold(filepath.Dir(home), filepath.Clean(os.Getenv("RUNNER_TEMP"))) || !strings.HasPrefix(filepath.Base(home), "Argus-") {
		log.Fatal("Requires a disposable profile")
	}
	if _, err := os.Stat(filepath.Join(home, ".argus")); !os.IsNotExist(err) {
		log.Fatal("Expected a fresh profile")
	}
	var folder string
	s, err := live.OpenWithStatus(func() (string, error) { return folder, nil })
	check(err)
	defer live.Close(s)
	for _, name := range []string{"Short", "Long"} {
		folder = filepath.Join(home, name)
		check(os.MkdirAll(folder, 0700))
		choice, err := s.PickProjectDirectory()
		check(err)
		_, err = s.CreateProject(choice.Token, name, "orbit")
		check(err)
	}
	prefs, err := s.Preferences()
	check(err)
	prefs.Index, prefs.Scope = true, "all"
	check(s.SavePreferences(prefs))
	count, err := s.ImportHistory("")
	check(err)
	if count != 4 {
		log.Fatal("Expected four synthetic histories")
	}
}
