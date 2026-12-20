package openwith

import (
	"strings"
	"testing"
)

func TestRoutes(t *testing.T) {
	for _, tc := range []struct {
		target string
		tools  []string
	}{
		{"http://127.0.0.1:5173", []string{"chrome", "system"}},
		{"http://localhost:8080/中文?q=1&y=2#test", []string{"chrome", "system"}},
		{"HTTPS://docs.example.org/start?q=top%20ten", []string{"chrome", "system"}},
		{`C:\Temp\首屏复测.MD`, []string{"vscode", "system"}},
		{`D:/My Project (2)/a&b.md`, []string{"vscode", "system"}},
	} {
		for _, tool := range tc.tools {
			got, err := validate(tc.target, tool)
			want := tc.target
			if drivePath.MatchString(want) {
				want = strings.ReplaceAll(want, "/", `\`)
			}
			if err != nil || got != want {
				t.Errorf("%s %q: got %q, %v", tool, tc.target, got, err)
			}
		}
	}
}

func TestRejectMismatchedTool(t *testing.T) {
	for _, tc := range [][2]string{
		{`C:\Temp\test.md`, "chrome"},
		{`C:\Temp\test.md`, "cmd.exe"},
		{"https://example.org", "vscode"},
		{"http://localhost", "chrome --debug"},
	} {
		if _, err := validate(tc[0], tc[1]); err != invalidTarget {
			t.Errorf("accepted %v", tc)
		}
	}
}

func TestRejectSourceFiles(t *testing.T) {
	for _, ext := range []string{"ps1", "py", "sh", "BAT", "cmd", "js", "ts", "tsx", "go", "md.ps1"} {
		for _, tool := range []string{"system", "chrome", "vscode"} {
			if _, err := validate(`C:\Temp\test.`+ext, tool); err != invalidTarget {
				t.Errorf("accepted .%s with %s", ext, tool)
			}
		}
	}
}

func TestRejectAmbiguousTargets(t *testing.T) {
	for _, target := range []string{
		"", "javascript:alert(1)", "file:///C:/a.md", "data:text/plain,hello", "vscode://file/a",
		"https://example.org/127.0.0.1:3000", "https://example.org/localhost:3000",
		"http://example.com:0", "http://user@localhost:5173", "http://127.1", "http://127.0.0.1:65536",
		"http://127.0.0.1:", "http://192.168.00.10:8000", "http://999.0.0.1", "http://localhost:80 --x",
		"https://example.org/\n", "https://example.org/\u202etest", `https://example.org\" --flag`,
		`C:\tmp\report.md.exe`, `C:\report.md.lnk`, `C:\tmp\report.md:alt.md`, `C:\tmp\a.txt`,
		`C:\tmp\..\a.md`, `C:\tmp.\a.md`, `C:\tmp\a.md `, `C:\\x.md`, `C:tmp\a.md`, `relative.md`,
		`C:\nul.md`, `C:\LPT¹\x.md`, `C:\con .md`, `\\server\share\a.md`, `\\?\C:\tmp\a.md`,
		`C:\tmp\a.md" --args "x.md`, "C:\\tmp\\a\x00.md", "C:\\tmp\\\u202ea.md",
	} {
		for _, tool := range []string{"system", "chrome", "vscode"} {
			if _, err := validate(target, tool); err != invalidTarget {
				t.Errorf("accepted %q with %s", target, tool)
			}
		}
	}
}
