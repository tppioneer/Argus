package live

import (
	"errors"
	"golang.org/x/sys/windows"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

func prepare(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: windows.CREATE_NO_WINDOW}
}
func supervise(cmd *exec.Cmd) (func(), error) {
	j, e := windows.CreateJobObject(nil, nil)
	if e != nil {
		return nil, e
	}
	release := func() { windows.CloseHandle(j) }
	var v windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION
	v.BasicLimitInformation.LimitFlags = windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
	_, e = windows.SetInformationJobObject(j, windows.JobObjectExtendedLimitInformation, uintptr(unsafe.Pointer(&v)), uint32(unsafe.Sizeof(v)))
	if e == nil {
		var p windows.Handle
		p, e = windows.OpenProcess(windows.PROCESS_SET_QUOTA|windows.PROCESS_TERMINATE, false, uint32(cmd.Process.Pid))
		if e == nil {
			e = windows.AssignProcessToJobObject(j, p)
			windows.CloseHandle(p)
		}
	}
	if e != nil {
		release()
		return nil, e
	}
	return release, nil
}

// Only a currently discovered local install folder may be revealed in Explorer.
func (s *Service) RevealAgent(id, path string) error {
	for _, candidate := range s.DiscoverAgents() {
		if candidate.Agent == id && candidate.Path == path {
			folder, e := windows.UTF16PtrFromString(filepath.Dir(candidate.Path))
			if e == nil && windows.ShellExecute(0, nil, folder, nil, nil, windows.SW_SHOWNORMAL) == nil {
				return nil
			}
			break
		}
	}
	return errors.New("无法打开安装位置，请重新检测")
}
