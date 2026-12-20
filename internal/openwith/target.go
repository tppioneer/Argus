// Package openwith limits the Windows handoff to supported browser or editor targets.
package openwith

import (
	"errors"
	"net/netip"
	"net/url"
	"path"
	"regexp"
	"strconv"
	"strings"
	"unicode"
)

var (
	invalidTarget = errors.New("invalid_target")
	drivePath     = regexp.MustCompile(`^[a-zA-Z]:[\\/]`)
	deviceName    = regexp.MustCompile(`(?i)^(con|prn|aux|nul|conin\$|conout\$|(com|lpt)[0-9¹²³]) *(\.|$)`)
	localHostPath = regexp.MustCompile(`(?i)^/(localhost|([0-9]{1,3}\.){3}[0-9]{1,3}):[0-9]+`)
	domain        = regexp.MustCompile(`^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$`)
)

// The UI recognizer is not a trust boundary. Reject unknown applications,
// ambiguous Windows paths and scripts passed to the system shell.
func validate(target, tool string) (string, error) {
	if len(target) > 32767 || strings.IndexFunc(target, func(c rune) bool {
		return unicode.IsControl(c) || unicode.Is(unicode.Bidi_Control, c)
	}) != -1 {
		return "", invalidTarget
	}
	if !drivePath.MatchString(target) {
		if (tool == "chrome" || tool == "system") && webURL(target) {
			return target, nil
		}
		return "", invalidTarget
	}
	target = strings.ReplaceAll(target, "/", `\`)
	for _, part := range strings.Split(target[3:], `\`) {
		if part == "" || strings.ContainsAny(part, `<>:"|?*`) || strings.HasSuffix(part, " ") ||
			strings.HasSuffix(part, ".") || deviceName.MatchString(part) {
			return "", invalidTarget
		}
	}
	switch strings.ToLower(path.Ext(target)) {
	case ".md":
		if tool == "system" || tool == "vscode" {
			return target, nil
		}
	case ".ps1", ".py", ".sh", ".bat", ".cmd", ".js":
		if tool == "vscode" {
			return target, nil
		}
	}
	return "", invalidTarget
}

func webURL(target string) bool {
	if strings.ContainsAny(target, `\<>"`) || strings.IndexFunc(target, unicode.IsSpace) != -1 {
		return false
	}
	u, err := url.Parse(target)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil ||
		strings.HasSuffix(u.Host, ":") || strings.ContainsAny(u.Host, "[]") {
		return false
	}
	if port := u.Port(); port != "" {
		if number, err := strconv.ParseUint(port, 10, 16); err != nil || number == 0 || len(port) > 5 {
			return false
		}
	}
	host := strings.ToLower(u.Hostname())
	ip, err := netip.ParseAddr(host)
	if host == "localhost" || (err == nil && ip.Is4()) {
		return true
	}
	return len(host) <= 253 && domain.MatchString(host) && !localHostPath.MatchString(u.Path)
}
