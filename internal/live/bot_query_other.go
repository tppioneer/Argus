//go:build !windows

package live

func queryDirectory() string      { return "" }
func queryToken() (string, error) { return "", unavailable }
