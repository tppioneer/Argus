package live

import (
	"os"
	"path/filepath"
	"unsafe"

	"golang.org/x/sys/windows"
)

// The deployment directory must be administrator-owned. A project, plugin
// or environment variable cannot select the trust anchor or token path.
func queryDirectory() string {
	root, e := windows.KnownFolderPath(windows.FOLDERID_ProgramFiles, 0)
	if e != nil {
		return ""
	}
	return filepath.Join(root, "Argus", "policy")
}
func queryToken() (string, error) {
	root := queryDirectory()
	if root == "" {
		return "", unavailable
	}
	b, e := os.ReadFile(filepath.Join(root, "dts-user.dpapi"))
	if e != nil || len(b) == 0 || len(b) > 16384 {
		return "", unavailable
	}
	in := windows.DataBlob{Size: uint32(len(b)), Data: &b[0]}
	var out windows.DataBlob
	if windows.CryptUnprotectData(&in, nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out) != nil {
		return "", unavailable
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(out.Data)))
	raw := unsafe.Slice(out.Data, out.Size)
	defer clear(raw)
	return string(raw), nil
}
