//go:build windows

package main

import (
	"errors"

	"argus.local/desktop/internal/profile"
	"golang.org/x/sys/windows"
)

// Storage opens before the WebView exists. Never include paths, SQL or raw errors in the dialog.
func openProfile[T any](label string, open func() (*T, error)) *T {
	const idRetry = 4 // Win32 IDRETRY
	caption, _ := windows.UTF16PtrFromString("Argus · " + label)
	for {
		db, err := open()
		if err == nil {
			return db
		}
		message := "未能打开本地工作区。请关闭其他 Argus 窗口，检查磁盘空间和用户目录权限后重试。"
		buttons := uint32(windows.MB_RETRYCANCEL | windows.MB_DEFBUTTON2)
		switch {
		case errors.Is(err, profile.ErrSchema):
			message = "此版本的 Argus 无法读取当前数据库。请保留原有数据，使用匹配的客户端版本打开。"
			buttons = windows.MB_OK
		case errors.Is(err, profile.ErrBackup):
			message = "未能保存升级前的备份，数据升级尚未开始。请检查磁盘空间和用户目录权限后重试。"
		case errors.Is(err, profile.ErrMigration):
			message = "未能完成本地数据升级。请先退出 Argus，保留整个 %USERPROFILE%\\.argus\\db 目录和升级前的备份。请勿删除或覆盖原数据库。"
			buttons = windows.MB_OK
		}
		if db != nil {
			message += "\n本机会话暂不可用，仍可使用模拟工作区。"
		}
		body, _ := windows.UTF16PtrFromString(message)
		choice, dialogErr := windows.MessageBox(0, body, caption, buttons|windows.MB_ICONWARNING)
		if dialogErr != nil || choice != idRetry {
			return db
		}
	}
}
