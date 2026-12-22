//go:build !windows

package live

func installedEnvironments() []func(string) string { return nil }
