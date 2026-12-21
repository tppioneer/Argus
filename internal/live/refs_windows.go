package live

import (
	"errors"
	"golang.org/x/sys/windows"
	"os"
	"os/exec"
	"path/filepath"
)

func launchReference(value string, specific, web bool) error {
	if !specific {
		f, e := windows.UTF16PtrFromString(value)
		if e == nil && windows.ShellExecute(0, nil, f, nil, nil, windows.SW_SHOWNORMAL) == nil {
			return nil
		}
	} else {
		suffix := "Microsoft VS Code/Code.exe"
		if web {
			suffix = "Google/Chrome/Application/chrome.exe"
		}
		for _, root := range []string{os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), filepath.Join(os.Getenv("LOCALAPPDATA"), "Programs"), os.Getenv("LOCALAPPDATA")} {
			if !filepath.IsAbs(root) {
				continue
			}
			cmd := exec.Command(filepath.Join(root, suffix), value)
			if cmd.Start() == nil {
				go cmd.Wait()
				return nil
			}
		}
	}
	return errors.New("未能启动打开工具，请在常规设置中检查默认应用")
}
