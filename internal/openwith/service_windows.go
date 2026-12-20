package openwith

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	"golang.org/x/sys/windows"
)

type Service struct{}

var (
	missingFile = errors.New("missing_file")
	unavailable = errors.New("tool_unavailable")
	openFailed  = errors.New("open_failed")
)

// Resolve fixed installation paths, never a name from PATH or the conversation.
func application(tool string) string {
	for _, folder := range []*windows.KNOWNFOLDERID{
		windows.FOLDERID_ProgramFiles, windows.FOLDERID_ProgramFilesX86, windows.FOLDERID_LocalAppData,
	} {
		base, err := windows.KnownFolderPath(folder, 0)
		if err != nil {
			continue
		}
		var app string
		switch tool {
		case "chrome":
			app = filepath.Join(base, `Google\Chrome\Application\chrome.exe`)
		case "vscode":
			if folder == windows.FOLDERID_LocalAppData {
				base = filepath.Join(base, "Programs")
			}
			app = filepath.Join(base, `Microsoft VS Code\Code.exe`)
		default:
			return ""
		}
		if info, err := os.Stat(app); err == nil && info.Mode().IsRegular() {
			return app
		}
	}
	return ""
}

func (*Service) Available() []string {
	tools := []string{}
	for _, tool := range []string{"chrome", "vscode"} {
		if application(tool) != "" {
			tools = append(tools, tool)
		}
	}
	return tools
}

// A drive letter can designate a network share. Do not follow junctions or
// symlinks to another drive, or let a link change the document's extension.
func checkFile(path string) error {
	root, err := windows.UTF16PtrFromString(path[:3])
	if err != nil {
		return invalidTarget
	}
	switch windows.GetDriveType(root) {
	case windows.DRIVE_FIXED, windows.DRIVE_REMOVABLE, windows.DRIVE_RAMDISK:
	default:
		return invalidTarget
	}
	current := path[:3]
	for _, part := range strings.Split(path[3:], `\`) {
		current = filepath.Join(current, part)
		name, err := windows.UTF16PtrFromString(current)
		if err != nil {
			return invalidTarget
		}
		attr, err := windows.GetFileAttributes(name)
		if err != nil {
			if os.IsNotExist(err) {
				return missingFile
			}
			return openFailed
		}
		if attr&windows.FILE_ATTRIBUTE_REPARSE_POINT != 0 ||
			(current == path && attr&windows.FILE_ATTRIBUTE_DIRECTORY != 0) {
			return invalidTarget
		}
	}
	return nil
}

func (*Service) Open(target, tool string) error {
	value, err := validate(target, tool)
	if err != nil {
		return err
	}
	if drivePath.MatchString(value) {
		if err := checkFile(value); err != nil {
			return err
		}
	}
	if tool == "system" {
		return openDefault(value)
	}
	app := application(tool)
	if app == "" {
		return unavailable
	}
	// Pass a single document or URL argument. Never invoke a command interpreter.
	cmd := exec.Command(app, value)
	if err := cmd.Start(); err != nil {
		return openFailed
	}
	_ = cmd.Process.Release()
	return nil
}

func openDefault(value string) error {
	target, err := windows.UTF16PtrFromString(value)
	if err != nil {
		return invalidTarget
	}
	// Shell extensions may require COM on the invoking thread.
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	err = windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED|windows.COINIT_DISABLE_OLE1DDE)
	if err != nil && err != windows.Errno(windows.S_FALSE) {
		return openFailed
	}
	defer windows.CoUninitialize()
	verb, _ := windows.UTF16PtrFromString("open")
	if err := windows.ShellExecute(0, verb, target, nil, nil, windows.SW_SHOWNORMAL); err != nil {
		return openFailed
	}
	return nil
}
