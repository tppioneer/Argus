// Package storage owns Argus's per-user SQLite database. No CLI or repository access.
package storage

import (
	"database/sql"
	_ "embed"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

//go:embed migrations/001.sql
var migration string

//go:embed migrations/002.sql
var extendSnapshot string

//go:embed migrations/003.sql
var addSummaryPreference string

// Keep database errors on the host. The startup dialog uses only these categories.
var (
	ErrBackup    = errors.New("cannot create Argus migration snapshot")
	ErrMigration = errors.New("cannot migrate Argus profile")
	ErrSchema    = errors.New("unsupported Argus schema")
)

type Service struct{ db *sql.DB }

type Preferences struct {
	ContinuousSummary bool   `json:"continuousSummary"`
	Theme             string `json:"theme"`
	SidebarCollapsed  bool   `json:"sidebarCollapsed"`
	LastProjectID     string `json:"lastProjectId"`
	LastSessionID     string `json:"lastSessionId"`
	LastModelID       string `json:"lastModelId"`
}

// Open is called by the desktop host, never with a directory supplied by the webview.
func Open() (*Service, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}
	return openAt(filepath.Join(home, ".argus"))
}

func openAt(root string) (*Service, error) {
	for _, sub := range []string{"db", "log"} {
		if err := os.MkdirAll(filepath.Join(root, sub), 0700); err != nil {
			return nil, err
		}
	}
	db, err := sql.Open("sqlite", filepath.Join(root, "db", "argus.db")+"?_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err = initialize(db, filepath.Join(root, "db")); err != nil {
		db.Close()
		return nil, err
	}
	// Logging is best-effort. No paths, prompts, identifiers, SQL or user data.
	if f, err := os.OpenFile(filepath.Join(root, "log", "argus.log"), os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600); err == nil {
		log.New(f, "", log.LstdFlags|log.LUTC).Print("storage ready · schema 3")
		f.Close()
	}
	return &Service{db: db}, nil
}

func initialize(db *sql.DB, dir string) error {
	// Reject incompatible databases before making persistent journal mode changes.
	var previous int
	if err := db.QueryRow("PRAGMA user_version").Scan(&previous); err != nil {
		return err
	}
	if previous < 0 || previous > 3 {
		return fmt.Errorf("%w: %d", ErrSchema, previous)
	}
	if _, err := db.Exec("PRAGMA journal_mode=WAL"); err != nil {
		return err
	}
	// Capture committed pages, including WAL contents, before migrating an existing profile.
	if previous == 1 || previous == 2 {
		if err := snapshotProfile(db, dir, previous); err != nil {
			return fmt.Errorf("%w: %w", ErrBackup, err)
		}
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var version int
	if err = tx.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	switch version {
	case 0:
		if _, err = tx.Exec(migration); err != nil {
			return fmt.Errorf("initialize Argus schema: %w", err)
		}
		fallthrough
	case 1:
		if _, err = tx.Exec(extendSnapshot); err != nil {
			return fmt.Errorf("%w: workspace sections: %w", ErrMigration, err)
		}
		fallthrough
	case 2:
		if _, err = tx.Exec(addSummaryPreference); err != nil {
			return fmt.Errorf("%w: reminder settings: %w", ErrMigration, err)
		}
	case 3:
	default:
		return fmt.Errorf("%w: %d", ErrSchema, version)
	}
	if err = tx.Commit(); err != nil && (version == 1 || version == 2) {
		return fmt.Errorf("%w: commit: %w", ErrMigration, err)
	}
	return err
}

func snapshotProfile(db *sql.DB, dir string, previous int) error {
	f, err := os.CreateTemp(dir, fmt.Sprintf("argus-v%d-*.db.partial", previous))
	if err != nil {
		return err
	}
	path := f.Name()
	defer os.Remove(path)
	if err = f.Close(); err != nil {
		return err
	}
	if _, err = db.Exec("VACUUM INTO ?", path); err != nil {
		return err
	}
	return os.Rename(path, path[:len(path)-len(".partial")])
}

func (s *Service) Close() error { return s.db.Close() }

// LoadPreferences reads the settings shared by the main window.
func (s *Service) LoadPreferences() (Preferences, error) {
	var p Preferences
	const query = `SELECT continuous_summary, theme, sidebar_collapsed, last_project_id, last_session_id, last_model_id
        FROM ui_settings WHERE id=1`
	err := s.db.QueryRow(query).Scan(
		&p.ContinuousSummary, &p.Theme, &p.SidebarCollapsed, &p.LastProjectID, &p.LastSessionID, &p.LastModelID,
	)
	return p, err
}

// SavePreferences updates the settings independently of the mock workspace.
func (s *Service) SavePreferences(p Preferences) error {
	return savePreferences(s.db, p)
}
func savePreferences(db interface {
	Exec(string, ...any) (sql.Result, error)
}, p Preferences) error {
	const query = `UPDATE ui_settings SET continuous_summary=?, theme=?, sidebar_collapsed=?, last_project_id=?,
        last_session_id=?, last_model_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=1`
	_, err := db.Exec(query, p.ContinuousSummary, p.Theme, p.SidebarCollapsed, p.LastProjectID, p.LastSessionID, p.LastModelID)
	return err
}

//go:embed load.sql
var readWorkspace string

//go:embed save.sql
var writeWorkspace string

// LoadWorkspace returns an empty string before the first committed checkpoint.
func (s *Service) LoadWorkspace() (string, error) {
	var data string
	err := s.db.QueryRow(readWorkspace).Scan(&data)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return data, err
}

// SaveWorkspace atomically replaces only mock data, never preferences.
func (s *Service) SaveWorkspace(checkpoint string) error {
	return s.saveCheckpoint(checkpoint, nil)
}

// saveCheckpoint also commits any pending UI edits from the settings dialog.
func (s *Service) saveCheckpoint(checkpoint string, prefs *Preferences) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	const incoming = `CREATE TEMP TABLE IF NOT EXISTS incoming(
        doc TEXT NOT NULL CHECK(json_valid(doc)
            AND json_extract(doc,'$.snapshot.mode') IS 'mock'
            AND json_extract(doc,'$.snapshot.version') IS 1)
    ) STRICT`
	if _, err = tx.Exec(incoming); err != nil {
		return err
	}
	if _, err = tx.Exec("INSERT INTO incoming(doc) VALUES(?)", checkpoint); err != nil {
		return err
	}
	if _, err = tx.Exec(writeWorkspace); err != nil {
		return fmt.Errorf("save Argus workspace: %w", err)
	}
	if prefs != nil {
		if err = savePreferences(tx, *prefs); err != nil {
			return err
		}
	}
	return tx.Commit()
}
