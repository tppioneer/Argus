-- Optional snapshot sections, including Bot batch links and allocation state.
-- The original project/session projections and preferences remain intact.
ALTER TABLE mock_runtime ADD COLUMN extensions TEXT NOT NULL DEFAULT '{}'
  CHECK(json_valid(extensions) AND json_type(extensions)='object');
PRAGMA user_version=2;
