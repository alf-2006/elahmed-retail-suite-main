CREATE TABLE schema_migrations(
    version INTEGER PRIMARY KEY NOT NULL,
    applied_at TEXT NOT NULL
) STRICT;

INSERT INTO schema_migrations(version, applied_at) VALUES
    (1, '0001_initial.sql'),
    (2, '0002_schema_migrations.sql');

UPDATE _engine_meta
SET value = '2'
WHERE key = 'schema_version';
