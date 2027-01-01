package performance

import (
	"os"
	"strings"
	"sync"
	"unsafe"

	"golang.org/x/sys/windows"
)

// Only roots assigned to one of our process jobs are registered. A standalone
// CLI, explorer window or browser launched from a link does not qualify.
var managed sync.Map // identity -> Role

func creation(h windows.Handle) int64 {
	var start, exit, kernel, user windows.Filetime
	if windows.GetProcessTimes(h, &start, &exit, &kernel, &user) != nil {
		return 0
	}
	return int64(start.HighDateTime)<<32 | int64(start.LowDateTime)
}

func Track(pid int, role Role) func() {
	h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, uint32(pid))
	if err != nil {
		return func() {}
	}
	k := identity{uint32(pid), creation(h)}
	windows.CloseHandle(h)
	if k.created == 0 {
		return func() {}
	}
	managed.Store(k, role)
	return func() { managed.Delete(k) }
}

// Read only a verified WebView2 child's type flag. Never retain command lines.
func webRole(k identity) Role {
	h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, k.pid)
	if err != nil {
		return Other
	}
	defer windows.CloseHandle(h)
	if creation(h) != k.created {
		return Other
	}
	var size uint32
	windows.NtQueryInformationProcess(h, windows.ProcessCommandLineInformation, nil, 0, &size)
	if size < uint32(unsafe.Sizeof(windows.NTUnicodeString{})) || size > 128<<10 {
		return Other
	}
	buf := make([]byte, size)
	ptr := unsafe.Pointer(&buf[0])
	if windows.NtQueryInformationProcess(h, windows.ProcessCommandLineInformation, ptr, size, nil) != nil {
		return Other
	}
	for _, flag := range strings.Fields((*windows.NTUnicodeString)(ptr).String()) {
		switch flag {
		case "--type=renderer":
			return Renderer
		case "--type=gpu-process":
			return GPU
		default:
			if strings.HasPrefix(flag, "--type=") {
				return Other
			}
		}
	}
	return Browser
}

type collector struct {
	buffer []byte
	hwnd   windows.HWND
}

var isIconic = windows.NewLazySystemDLL("user32.dll").NewProc("IsIconic")

func (c *collector) window() string {
	if c.hwnd == 0 {
		return "unknown"
	}
	if minimized, _, _ := isIconic.Call(uintptr(c.hwnd)); minimized != 0 {
		return "minimized"
	}
	if windows.GetForegroundWindow() == c.hwnd {
		return "foreground"
	}
	return "background"
}

// One snapshot gives all counters and parent creation times without WMI,
// child commands or opening a process handle per metric.
func (c *collector) processes(previous map[identity]process) []process {
	if len(c.buffer) == 0 {
		c.buffer = make([]byte, 512<<10)
	}
	var size uint32
	for {
		err := windows.NtQuerySystemInformation(windows.SystemProcessInformation, unsafe.Pointer(&c.buffer[0]), uint32(len(c.buffer)), &size)
		if err == nil {
			break
		}
		if err != windows.STATUS_INFO_LENGTH_MISMATCH || size <= uint32(len(c.buffer)) || size > 32<<20 {
			return nil
		}
		c.buffer = make([]byte, size+65536)
	}
	byID := map[uint32]*windows.SYSTEM_PROCESS_INFORMATION{}
	children := map[uint32][]uint32{}
	for off := uint32(0); ; {
		if uint64(off)+uint64(unsafe.Sizeof(windows.SYSTEM_PROCESS_INFORMATION{})) > uint64(size) {
			return nil
		}
		p := (*windows.SYSTEM_PROCESS_INFORMATION)(unsafe.Pointer(&c.buffer[off]))
		id, parent := uint32(p.UniqueProcessID), uint32(p.InheritedFromUniqueProcessID)
		byID[id] = p
		children[parent] = append(children[parent], id)
		if p.NextEntryOffset == 0 {
			break
		}
		off += p.NextEntryOffset
	}
	var result []process
	seen := map[uint32]bool{}
	var visit func(uint32, Role)
	visit = func(id uint32, role Role) {
		p := byID[id]
		if p == nil || seen[id] {
			return
		}
		seen[id] = true
		k := identity{id, p.CreateTime}
		result = append(result, process{key: k, role: role, ticks: p.KernelTime + p.UserTime,
			counters: Counters{PrivateBytes: uint64(p.PrivatePageCount), WorkingSet: uint64(p.WorkingSetSize), Handles: uint64(p.HandleCount), Threads: uint64(p.NumberOfThreads)}})
		for _, child := range children[id] {
			sub := byID[child]
			if sub.CreateTime < p.CreateTime {
				continue
			}
			key := identity{child, sub.CreateTime}
			switch {
			case role == Agent || role == MCP:
				visit(child, role)
			case strings.EqualFold(sub.ImageName.String(), "msedgewebview2.exe"):
				if old, ok := previous[key]; ok {
					visit(child, old.role)
				} else {
					visit(child, webRole(key))
				}
			}
		}
	}
	visit(uint32(os.Getpid()), Host)
	managed.Range(func(key, value any) bool {
		k := key.(identity)
		if p := byID[k.pid]; p != nil && p.CreateTime == k.created && p.InheritedFromUniqueProcessID == uintptr(os.Getpid()) {
			visit(k.pid, value.(Role))
		}
		return true
	})
	// Retain already verified descendants if an intermediate launcher has exited.
	for k, p := range previous {
		if item := byID[k.pid]; item != nil && item.CreateTime == k.created {
			visit(k.pid, p.role)
		}
	}
	return result
}

func Start(s *Service, hwnd uintptr, request func(uint32, bool)) {
	s.page.request = request
	s.system = systemMemory
	s.graphics = graphicsMemory
	c := &collector{hwnd: windows.HWND(hwnd)}
	s.read = c.processes
	s.window = c.window
	s.sampler = newSampler(int(windows.GetActiveProcessorCount(windows.ALL_PROCESSOR_GROUPS)))
	s.reveal = func(path string) error {
		folder, err := windows.UTF16PtrFromString(path)
		if err != nil {
			return err
		}
		return windows.ShellExecute(0, nil, folder, nil, nil, windows.SW_SHOWNORMAL)
	}
	go start(s)
}
