package live

import "golang.org/x/sys/windows/registry"

// Read only the installation hints we need. Do not import registry values into
// the host process or the environment passed to an Agent.
func installedEnvironments() []func(string) string {
	var envs []func(string) string
	for _, entry := range []struct {
		root registry.Key
		path string
	}{
		{registry.CURRENT_USER, `Environment`},
		{registry.LOCAL_MACHINE, `SYSTEM\CurrentControlSet\Control\Session Manager\Environment`},
	} {
		k, err := registry.OpenKey(entry.root, entry.path, registry.QUERY_VALUE)
		if err != nil {
			continue
		}
		m := map[string]string{}
		for _, name := range []string{"PATH", "NPM_CONFIG_PREFIX", "NVM_SYMLINK", "CODEX_HOME", "CODEX_INSTALL_DIR"} {
			if v, _, err := k.GetStringValue(name); err == nil {
				m[name], _ = registry.ExpandString(v)
			}
		}
		k.Close()
		envs = append(envs, func(name string) string { return m[name] })
	}
	return envs
}
