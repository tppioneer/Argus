-- Display choices and normal window bounds have separate writers.
CREATE TABLE display_settings (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    style TEXT NOT NULL DEFAULT 'balanced' CHECK(style IN ('compact','balanced','large')),
    zoom INTEGER NOT NULL DEFAULT 100 CHECK(zoom IN (90,100,110,125)),
    rail INTEGER NOT NULL DEFAULT 0 CHECK(rail = 0 OR rail BETWEEN 200 AND 420),
    startup TEXT NOT NULL DEFAULT 'last' CHECK(startup IN ('last','fixed','max')),
    width INTEGER NOT NULL DEFAULT 1440 CHECK(width BETWEEN 1000 AND 2147483647),
    height INTEGER NOT NULL DEFAULT 900 CHECK(height BETWEEN 600 AND 2147483647),
    screen TEXT NOT NULL DEFAULT '',
    normal_x INTEGER NOT NULL DEFAULT 0,
    normal_y INTEGER NOT NULL DEFAULT 0,
    normal_width INTEGER NOT NULL DEFAULT 0,
    normal_height INTEGER NOT NULL DEFAULT 0,
    maximised INTEGER NOT NULL DEFAULT 0 CHECK(maximised IN (0,1))
) STRICT;
INSERT INTO display_settings(id) VALUES(1);
PRAGMA user_version=4;
