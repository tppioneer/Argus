// Package profile upgrades one per-user SQLite database at a time.
// Both Windows distributions use this code before opening the WebView.
package profile

import (
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	_ "modernc.org/sqlite"
)

var (
	ErrBackup    = errors.New("cannot create Argus migration snapshot")
	ErrMigration = errors.New("cannot migrate Argus profile")
	ErrSchema    = errors.New("unsupported Argus schema")
)

type reader interface{ QueryRow(string, ...any) *sql.Row }

func check(db reader, expected int) error {
	var version int
	if err := db.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version != expected {
		return ErrSchema
	}
	var result string
	if err := db.QueryRow("PRAGMA quick_check").Scan(&result); err != nil {
		return err
	}
	if result != "ok" {
		return errors.New("database check failed")
	}
	return nil
}

// Only a complete, independently readable file gets a .db name.
// VACUUM INTO captures committed WAL pages without copying sidecars.
func snapshot(db *sql.DB, dir, base string, version int) error {
	f, err := os.CreateTemp(dir, fmt.Sprintf("%s-v%d-*.db.partial", base, version))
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
	// This file has just been created and has no other connections or writes.
	file := filepath.ToSlash(path)
	if !strings.HasPrefix(file, "/") {
		file = "/" + file
	}
	uri := url.URL{Scheme: "file", Path: file, RawQuery: "mode=ro&immutable=1"}
	copyDB, err := sql.Open("sqlite", uri.String())
	if err != nil {
		return err
	}
	err = check(copyDB, version)
	closeErr := copyDB.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(path, strings.TrimSuffix(path, ".partial"))
}

// Upgrade returns the original version for any additional in-memory conversions.
func Upgrade(db *sql.DB, dir, base string, target int, apply func(*sql.Tx, int) error) (int, error) {
	var previous int
	if err := db.QueryRow("PRAGMA user_version").Scan(&previous); err != nil {
		return 0, err
	}
	if previous < 0 || previous > target {
		return previous, ErrSchema
	}
	if _, err := db.Exec("PRAGMA journal_mode=WAL"); err != nil {
		return previous, err
	}
	if previous == target {
		return previous, nil
	}
	if previous != 0 {
		if err := snapshot(db, dir, base, previous); err != nil {
			return previous, fmt.Errorf("%w: %w", ErrBackup, err)
		}
	}
	tx, err := db.Begin()
	if err != nil {
		return previous, err
	}
	defer tx.Rollback()
	var version int
	if err = tx.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return previous, err
	}
	if version != previous {
		return previous, ErrSchema
	}
	if err = apply(tx, previous); err == nil {
		err = check(tx, target)
	}
	if err == nil {
		err = tx.Commit()
	}
	if err != nil {
		return previous, fmt.Errorf("%w: %w", ErrMigration, err)
	}
	return previous, nil
}
