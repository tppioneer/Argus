-- Only the reminder preference is durable. Current review markers stay in the window.
ALTER TABLE ui_settings ADD COLUMN continuous_summary INTEGER NOT NULL DEFAULT 0
    CHECK(continuous_summary IN (0, 1));
PRAGMA user_version=3;
