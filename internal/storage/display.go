package storage

type Display struct {
	Style  string `json:"style"`
	Zoom   int    `json:"zoom"`
	Rail   int    `json:"rail"`
	Open   string `json:"open"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
}

// WindowPosition is managed exclusively by the native host, in work-area DIPs.
type WindowPosition struct {
	Screen              string
	X, Y, Width, Height int
	Maximised           bool
}

func (l *LocalData) LoadDisplay() (Display, error) {
	var d Display
	err := l.store.db.QueryRow("SELECT style,zoom,rail,startup,width,height FROM display_settings WHERE id=1").Scan(&d.Style, &d.Zoom, &d.Rail, &d.Open, &d.Width, &d.Height)
	return d, err
}

func (l *LocalData) SaveDisplay(d Display) error {
	_, err := l.store.db.Exec("UPDATE display_settings SET style=?,zoom=?,rail=?,startup=?,width=?,height=? WHERE id=1", d.Style, d.Zoom, d.Rail, d.Open, d.Width, d.Height)
	return err
}

func (s *Service) WindowPosition() (WindowPosition, error) {
	var p WindowPosition
	err := s.db.QueryRow("SELECT screen,normal_x,normal_y,normal_width,normal_height,maximised FROM display_settings WHERE id=1").Scan(&p.Screen, &p.X, &p.Y, &p.Width, &p.Height, &p.Maximised)
	return p, err
}

func (s *Service) SaveWindowPosition(p WindowPosition) error {
	_, err := s.db.Exec("UPDATE display_settings SET screen=?,normal_x=?,normal_y=?,normal_width=?,normal_height=?,maximised=? WHERE id=1", p.Screen, p.X, p.Y, p.Width, p.Height, p.Maximised)
	return err
}
