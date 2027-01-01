package attention

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestPendingDeliveryTrace(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	diagnostic("initialized", "system", false, false)
	diagnostic("submitted_banner_unknown", "approval", false, true)
	diagnostic("click_located", "system", true, false)
	b, err := os.ReadFile(filepath.Join(home, ".argus", "log", "notifications.log"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), "event=submitted_banner_unknown kind=approval focused=false minimized=true") || !strings.Contains(string(b), "event=click_located") {
		t.Fatal("incomplete trace")
	}
}
