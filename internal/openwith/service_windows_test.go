package openwith

import (
	"os"
	"path/filepath"
	"testing"
)

// These tests exercise filesystem checks only. No application should be launched.
func TestDocumentOnDisk(t *testing.T) {
	dir := t.TempDir()
	name := filepath.Join(dir, "测试 1.md")
	if err := checkFile(name); err != missingFile {
		t.Fatalf("missing document: %v", err)
	}
	if err := checkFile(dir); err != invalidTarget {
		t.Fatalf("directory: %v", err)
	}
	if err := os.WriteFile(name, []byte("# Test"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := checkFile(name); err != nil {
		t.Fatal(err)
	}
}
