//go:build !windows

package live

func protectPair([]byte) ([]byte, error) { return nil, unavailable }
