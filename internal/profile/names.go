package profile

import (
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

const (
	Live        = "argus.db"
	Mock        = "mock.db"
	legacyLive  = "codex.db"
	LiveVersion = 29
	MockVersion = 4
)

// Open resolves old names before either service can initialize a new database.
// The historical argus.db belongs to Mock, even when Live has never run.
func Open(dir, name string) (*sql.DB, error) {
	if name != Live && name != Mock {
		return nil, ErrSchema
	}
	if err := prepareNames(dir, name); err != nil {
		return nil, err
	}
	path := filepath.Join(dir, name)
	found, err := exists(path)
	if err != nil {
		return nil, err
	}
	if !found {
		if err = noSidecars(path); err != nil {
			return nil, err
		}
	}
	opts := "?_pragma=busy_timeout(5000)"
	if name == Mock {
		opts += "&_pragma=foreign_keys(1)"
	}
	db, err := sql.Open("sqlite", path+opts)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	kind, err := identify(db)
	if err == nil && kind != "" && kind != name {
		err = ErrSchema
	}
	if err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

// Schema numbers overlap. Both sets of identifying tables go back to v1.
func identify(db *sql.DB) (string, error) {
	var live, mock, total int
	err := db.QueryRow(`SELECT count(*) FILTER (WHERE name IN ('live_sessions','live_items')),
 count(*) FILTER (WHERE name IN ('mock_runtime','ui_settings')), count(*)
 FROM sqlite_schema WHERE type='table'`).Scan(&live, &mock, &total)
	if err != nil {
		return "", err
	}
	switch {
	case total == 0:
		return "", nil
	case live == 2 && mock == 0:
		return Live, nil
	case mock == 2 && live == 0:
		return Mock, nil
	}
	return "", ErrSchema
}

func exists(path string) (bool, error) {
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if !info.Mode().IsRegular() {
		return false, ErrSchema
	}
	return true, nil
}

// Serialize the two renames across concurrent installer/portable launches.
// A SQLite lock is released by the OS even if the migrating process exits.
func prepareNames(dir, name string) error {
	guard, err := sql.Open("sqlite", filepath.Join(dir, ".layout.lock")+"?_pragma=busy_timeout(5000)")
	if err != nil {
		return err
	}
	defer guard.Close()
	guard.SetMaxOpenConns(1)
	if _, err = guard.Exec("BEGIN EXCLUSIVE"); err != nil {
		return err
	}
	defer guard.Exec("ROLLBACK")
	mock, err := exists(filepath.Join(dir, Mock))
	if err != nil {
		return err
	}
	if !mock {
		if err := moveLegacy(dir, Live, Mock, "mock"); err != nil {
			return err
		}
	}
	if name == Live {
		return moveLegacy(dir, legacyLive, Live, "live")
	}
	return nil
}

func moveLegacy(dir, old, name, base string) error {
	src, dst := filepath.Join(dir, old), filepath.Join(dir, name)
	found, err := exists(src)
	if err != nil {
		return err
	}
	if !found {
		return noSidecars(src)
	}
	db, err := sql.Open("sqlite", src+"?_pragma=busy_timeout(5000)")
	if err != nil {
		return err
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	kind, err := identify(db)
	if err != nil {
		return err
	}
	if old == Live && kind == Live {
		return nil
	}
	if kind != name {
		return ErrSchema
	}
	if occupied, err := exists(dst); err != nil {
		return err
	} else if occupied {
		return ErrSchema
	}
	if err := noSidecars(dst); err != nil {
		return err
	}
	var version int
	if err = db.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version < 1 || (name == Live && version > LiveVersion) || (name == Mock && version > MockVersion) {
		return ErrSchema
	}
	// Leaving WAL requires exclusive access and folds committed pages into
	// the main file. Never detach a database from live journal files.
	if _, err = db.Exec("PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE; COMMIT"); err != nil {
		return err
	}
	var mode string
	if err = db.QueryRow("PRAGMA journal_mode=DELETE").Scan(&mode); err != nil {
		return err
	}
	if mode != "delete" {
		return ErrMigration
	}
	if err = snapshot(db, dir, "before-rename-"+base, version); err != nil {
		return fmt.Errorf("%w: %w", ErrBackup, err)
	}
	if err = db.Close(); err != nil {
		return err
	}
	if err = noSidecars(src); err != nil {
		return err
	}
	return os.Rename(src, dst)
}

func noSidecars(path string) error {
	for _, suffix := range []string{"-wal", "-shm", "-journal"} {
		if found, err := exists(path + suffix); err != nil {
			return err
		} else if found {
			return ErrMigration
		}
	}
	return nil
}
