package performance

import (
	"runtime"
	"strconv"
	"strings"
	"unsafe"

	"golang.org/x/sys/windows"
)

var getPerformanceInfo = windows.NewLazySystemDLL("psapi.dll").NewProc("GetPerformanceInfo")

func systemMemory() *SystemMemory {
	// PERFORMANCE_INFORMATION returns counts in pages, not bytes.
	var info struct {
		Size                                            uint32
		Commit, Limit, Peak, Physical, Available, Cache uintptr
		Kernel, Paged, Nonpaged, PageSize               uintptr
		Handles, Processes, Threads                     uint32
	}
	info.Size = uint32(unsafe.Sizeof(info))
	ok, _, _ := getPerformanceInfo.Call(uintptr(unsafe.Pointer(&info)), uintptr(info.Size))
	if ok == 0 || info.PageSize == 0 {
		return nil
	}
	bytes := func(pages uintptr) uint64 { return uint64(pages) * uint64(info.PageSize) }
	return &SystemMemory{bytes(info.Available), bytes(info.Physical), bytes(info.Commit), bytes(info.Limit)}
}

var (
	pdh        = windows.NewLazySystemDLL("pdh.dll")
	openQuery  = pdh.NewProc("PdhOpenQueryW")
	addCounter = pdh.NewProc("PdhAddEnglishCounterW")
	collect    = pdh.NewProc("PdhCollectQueryData")
	getArray   = pdh.NewProc("PdhGetFormattedCounterArrayW")
	closeQuery = pdh.NewProc("PdhCloseQuery")
)

// PDH_FMT_COUNTERVALUE_ITEM_W on Windows x64/arm64. Instance names are
// ephemeral, used only to match the PID and deduplicate physical adapters.
type counterItem struct {
	Name   *uint16
	Status uint32
	Value  int64
}

func gpuBytes(counter uintptr, targets map[uint32]identity) (uint64, bool) {
	const formatLarge = 0x400
	const moreData = 0x800007d2
	var size, count uint32
	read := func(buf *byte) uint32 {
		r, _, _ := getArray.Call(counter, formatLarge, uintptr(unsafe.Pointer(&size)), uintptr(unsafe.Pointer(&count)), uintptr(unsafe.Pointer(buf)))
		return uint32(r)
	}
	if read(nil) != moreData || size == 0 || size > 4<<20 {
		return 0, false
	}
	data := make([]byte, size)
	if read(&data[0]) != 0 || uintptr(count) > uintptr(len(data))/unsafe.Sizeof(counterItem{}) {
		return 0, false
	}
	seen := map[string]bool{}
	found := map[uint32]bool{}
	var total uint64
	for _, v := range unsafe.Slice((*counterItem)(unsafe.Pointer(&data[0])), count) {
		instance, _, _ := strings.Cut(windows.UTF16PtrToString(v.Name), "#")
		pid, adapter, ok := strings.Cut(strings.TrimPrefix(instance, "pid_"), "_luid_")
		if !ok || adapter == "" || seen[instance] {
			continue
		}
		n, err := strconv.ParseUint(pid, 10, 32)
		if err != nil {
			continue
		}
		if _, ok := targets[uint32(n)]; !ok {
			continue
		}
		if v.Status > 1 || v.Value < 0 {
			return 0, false
		}
		seen[instance] = true
		found[uint32(n)] = true
		total += uint64(v.Value)
	}
	runtime.KeepAlive(data)
	return total, len(found) == len(targets)
}

func graphicsMemory(list []process) *GraphicsMemory {
	targets := map[uint32]identity{}
	for _, p := range list {
		if p.role == GPU {
			targets[p.key.pid] = p.key
		}
	}
	if len(targets) == 0 || addCounter.Find() != nil {
		return nil
	}
	var query uintptr
	if r, _, _ := openQuery.Call(0, 0, uintptr(unsafe.Pointer(&query))); r != 0 {
		return nil
	}
	defer closeQuery.Call(query)
	var counters [2]uintptr
	for i, kind := range []string{"Dedicated Usage", "Shared Usage"} {
		path, _ := windows.UTF16PtrFromString(`\GPU Process Memory(*)\` + kind)
		if r, _, _ := addCounter.Call(query, uintptr(unsafe.Pointer(path)), 0, uintptr(unsafe.Pointer(&counters[i]))); r != 0 {
			return nil
		}
	}
	if r, _, _ := collect.Call(query); r != 0 {
		return nil
	}
	dedicated, ok := gpuBytes(counters[0], targets)
	shared, complete := gpuBytes(counters[1], targets)
	if !ok || !complete {
		return nil
	}
	for pid, k := range targets {
		h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
		if err != nil {
			return nil
		}
		start := creation(h)
		windows.CloseHandle(h)
		if k.created != start {
			return nil
		}
	}
	return &GraphicsMemory{dedicated, shared}
}
