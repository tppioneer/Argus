package storage

// LocalData is the entire window-facing API. The desktop host alone owns Close.
type LocalData struct{ store *Service }

func (s *Service) Bindings() *LocalData { return &LocalData{store: s} }

func (l *LocalData) LoadPreferences() (Preferences, error) { return l.store.LoadPreferences() }
func (l *LocalData) SavePreferences(p Preferences) error   { return l.store.SavePreferences(p) }
func (l *LocalData) LoadWorkspace() (string, error)        { return l.store.LoadWorkspace() }
func (l *LocalData) SaveWorkspace(data string) error       { return l.store.SaveWorkspace(data) }

func (l *LocalData) SaveSettings(p Preferences, checkpoint string) error {
	return l.store.saveCheckpoint(checkpoint, &p)
}
