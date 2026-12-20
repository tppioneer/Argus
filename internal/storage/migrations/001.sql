-- The singleton is shared by the Windows UI. Demo data has a separate namespace.
CREATE TABLE ui_settings (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    theme TEXT NOT NULL CHECK(theme IN ('system','light','dark')),
    sidebar_collapsed INTEGER NOT NULL CHECK(sidebar_collapsed IN (0,1)),
    last_project_id TEXT NOT NULL DEFAULT '',
    last_session_id TEXT NOT NULL DEFAULT '',
    last_model_id TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
INSERT INTO ui_settings(id, theme, sidebar_collapsed) VALUES(1, 'system', 0);

CREATE TABLE mock_runtime (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    seq INTEGER NOT NULL CHECK(seq >= 0),
    serial INTEGER NOT NULL CHECK(serial >= 0),
    codex TEXT NOT NULL CHECK(json_valid(codex)),
    clocks TEXT NOT NULL CHECK(json_valid(clocks)),
    saved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE TABLE mock_projects (
    id TEXT PRIMARY KEY,
    position INTEGER NOT NULL UNIQUE,
    data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
CREATE TABLE mock_sessions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES mock_projects(id) ON DELETE CASCADE,
    thread_id TEXT NOT NULL UNIQUE,
    position INTEGER NOT NULL UNIQUE,
    data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
CREATE INDEX mock_project_sessions ON mock_sessions(project_id,position);
CREATE TABLE mock_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES mock_sessions(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    data TEXT NOT NULL CHECK(json_valid(data)),
    UNIQUE(session_id,position)
) STRICT;
CREATE TABLE mock_reports (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES mock_sessions(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    data TEXT NOT NULL CHECK(json_valid(data)),
    UNIQUE(session_id,version)
) STRICT;
CREATE TABLE mock_outcomes (
    turn_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES mock_sessions(id) ON DELETE CASCADE,
    report_id TEXT NOT NULL REFERENCES mock_reports(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    data TEXT NOT NULL CHECK(json_valid(data)),
    UNIQUE(session_id,position)
) STRICT;
CREATE TABLE mock_receipts (
    command_id TEXT PRIMARY KEY,
    position INTEGER NOT NULL UNIQUE,
    data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
CREATE VIEW mock_pending AS
    SELECT id AS session_id, project_id, data -> '$.pending' AS request
    FROM mock_sessions WHERE data ->> '$.status' = 'waiting' AND json_type(data,'$.pending') = 'object';
PRAGMA user_version=1;
