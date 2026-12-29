package live

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

// Hold one handle for both checks. A PID from a previous desktop
// instance may now refer to a completely different Windows program.
func checkZProcess(pid int) error {
	h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, uint32(pid))
	if err == windows.ERROR_INVALID_PARAMETER {
		return nil
	}
	if err != nil {
		return zProcessFailure("process.open", err)
	}
	defer windows.CloseHandle(h)
	// SYNCHRONIZE is unnecessary for GetExitCodeProcess and may be denied
	// even when the runtime permits the limited query access we actually need.
	const stillActive = 259
	var exit uint32
	if err = windows.GetExitCodeProcess(h, &exit); err != nil {
		return zProcessFailure("process.state", err)
	}
	if exit != stillActive {
		return nil
	}
	var buf [32768]uint16
	size := uint32(len(buf))
	err = windows.QueryFullProcessImageName(h, 0, &buf[0], &size)
	// A runtime may exit between the state check and the image query.
	if again := windows.GetExitCodeProcess(h, &exit); again == nil && exit != stillActive {
		return nil
	}
	if err != nil || size == 0 {
		return zProcessFailure("process.image", err)
	}
	image := strings.ToLower(filepath.Base(windows.UTF16ToString(buf[:size])))
	// Retain the exclusion for all supported native hosts, including
	// installations outside the directory of the selected desktop.
	switch image {
	case "node.exe", "nodejs.exe", "electron.exe", "bun.exe", "deno.exe":
		return errZBusy
	}
	if strings.Contains(image, "zcode") {
		return errZBusy
	}
	return nil
}

func zRunningPaths(add func(string)) {
	h, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return
	}
	defer windows.CloseHandle(h)
	var p windows.ProcessEntry32
	p.Size = uint32(unsafe.Sizeof(p))
	for e := windows.Process32First(h, &p); e == nil; e = windows.Process32Next(h, &p) {
		if !strings.EqualFold(windows.UTF16ToString(p.ExeFile[:]), "ZCode.exe") {
			continue
		}
		f, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, p.ProcessID)
		if err != nil {
			continue
		}
		var buf [32768]uint16
		n := uint32(len(buf))
		if windows.QueryFullProcessImageName(f, 0, &buf[0], &n) == nil {
			add(windows.UTF16ToString(buf[:n]))
		}
		windows.CloseHandle(f)
	}
}
func zDesktopVersion(path string) string {
	size, e := windows.GetFileVersionInfoSize(path, nil)
	if e != nil || size < 1 || size > 8<<20 {
		return ""
	}
	buf := make([]byte, size)
	if windows.GetFileVersionInfo(path, 0, size, unsafe.Pointer(&buf[0])) != nil {
		return ""
	}
	var v *windows.VS_FIXEDFILEINFO
	var n uint32
	if windows.VerQueryValue(unsafe.Pointer(&buf[0]), "\\", unsafe.Pointer(&v), &n) != nil || v == nil || n < uint32(unsafe.Sizeof(*v)) || v.Signature != 0xfeef04bd {
		return ""
	}
	return fmt.Sprintf("%d.%d.%d", v.ProductVersionMS>>16, v.ProductVersionMS&65535, v.ProductVersionLS>>16)
}

func zDesktopPaths() []string {
	var all []string
	seen := map[string]bool{}
	add := func(s string) {
		s = strings.TrimSpace(s)
		if j := strings.LastIndex(strings.ToLower(s), ".exe"); j >= 0 {
			s = s[:j+4]
		}
		s = strings.Trim(s, "\"")
		if t, e := registry.ExpandString(s); e == nil {
			s = t
		}
		if !localPath(s) {
			return
		}
		s = filepath.Clean(s)
		if !strings.EqualFold(filepath.Ext(s), ".exe") {
			s = filepath.Join(s, "ZCode.exe")
		}
		if !strings.EqualFold(filepath.Base(s), "ZCode.exe") || !zDesktopLayout(s) {
			return
		}
		k := strings.ToLower(s)
		if seen[k] {
			return
		}
		seen[k] = true

		all = append(all, s)
	}
	zRunningPaths(add)
	for _, root := range []registry.Key{registry.CURRENT_USER, registry.LOCAL_MACHINE} {
		for _, view := range []uint32{registry.WOW64_64KEY, registry.WOW64_32KEY} {
			if k, e := registry.OpenKey(root, `Software\Microsoft\Windows\CurrentVersion\App Paths\ZCode.exe`, registry.READ|view); e == nil {
				v, _, _ := k.GetStringValue("")
				k.Close()
				add(v)
			}
			u, e := registry.OpenKey(root, `Software\Microsoft\Windows\CurrentVersion\Uninstall`, registry.READ|view)
			if e != nil {
				continue
			}
			names, _ := u.ReadSubKeyNames(-1)
			for _, n := range names {
				k, e := registry.OpenKey(u, n, registry.QUERY_VALUE|view)
				if e != nil {
					continue
				}
				v, _, _ := k.GetStringValue("DisplayName")
				if strings.HasPrefix(strings.ToLower(v), "zcode") {
					for _, name := range []string{"InstallLocation", "DisplayIcon"} {
						p, _, _ := k.GetStringValue(name)
						add(p)
					}
				}
				k.Close()
			}
			u.Close()
		}
	}
	for _, root := range []string{"LOCALAPPDATA", "ProgramFiles", "ProgramFiles(x86)"} {
		if v := os.Getenv(root); v != "" {
			for _, d := range []string{"Programs", ""} {
				add(filepath.Join(v, d, "ZCode"))
			}
		}
	}
	return all
}
