use elahmed_engine::{Engine, Fault};
use rusqlite::Connection;
use std::path::PathBuf;
fn temp_dir() -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "elahmed-schema-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir(&dir).unwrap();
    dir
}
fn error_code<T>(result: Result<T, Fault>) -> String {
    match result {
        Ok(_) => panic!("operation unexpectedly succeeded"),
        Err(error) => error.code,
    }
}
#[test]
fn lost_financial_table_is_not_recreated_on_reopen() {
    let dir = temp_dir();
    let path = dir.join("damaged.sqlite");
    drop(Engine::open(&path).unwrap());
    {
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch("DROP TABLE payments").unwrap();
    }
    assert!(Engine::open(&path).is_err());
    let conn =
        Connection::open_with_flags(&path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY).unwrap();
    let found: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE name='payments'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(found, 0);
    drop(conn);
    std::fs::remove_dir_all(dir).unwrap();
}
#[test]
fn unmarked_nonempty_sqlite_with_no_tables_is_left_byte_identical() {
    let dir = temp_dir();
    let path = dir.join("unknown.sqlite");
    {
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch("PRAGMA user_version=123").unwrap();
    }
    let before = std::fs::read(&path).unwrap();
    assert!(before.len() > 16);
    assert!(Engine::open(&path).is_err());
    assert_eq!(before, std::fs::read(&path).unwrap());
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn preexisting_empty_file_is_not_adopted_or_mutated() {
    let dir = temp_dir();
    let path = dir.join("empty.sqlite");
    std::fs::write(&path, []).unwrap();
    assert_eq!(error_code(Engine::open(&path)), "invalid_database");
    assert_eq!(std::fs::read(&path).unwrap(), Vec::<u8>::new());
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn create_new_is_exclusive_and_open_existing_accepts_only_current_v2() {
    let dir = temp_dir();
    let path = dir.join("new.sqlite");
    let engine = Engine::create_new(&path).unwrap();
    drop(engine);
    assert_eq!(error_code(Engine::create_new(&path)), "database");
    let existing = Engine::open_existing(&path).unwrap();
    drop(existing);
    let sidecar_path = dir.join("with-sidecar.sqlite");
    std::fs::write(format!("{}-wal", sidecar_path.display()), []).unwrap();
    assert_eq!(error_code(Engine::create_new(&sidecar_path)), "invalid_database");
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn open_existing_rejects_canonical_v1_until_explicit_upgrade() {
    let dir = temp_dir();
    let path = dir.join("legacy-v1.sqlite");
    let conn = Connection::open(&path).unwrap();
    conn.execute_batch(
        "CREATE TABLE _engine_meta(
             key TEXT PRIMARY KEY NOT NULL,
             value TEXT NOT NULL
         ) STRICT;
         INSERT INTO _engine_meta(key, value) VALUES
             ('identity', 'elahmed-engine'),
             ('schema_version', '1');",
    )
    .unwrap();
    conn.execute_batch(include_str!("../migrations/0001_initial.sql"))
        .unwrap();
    drop(conn);
    assert_eq!(error_code(Engine::open_existing(&path)), "migration_required");
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn logical_status_corruption_is_rejected_even_when_foreign_keys_hold() {
    let dir = temp_dir();
    let path = dir.join("semantic.sqlite");
    let mut engine = Engine::open(&path).unwrap();
    engine
        .execute(elahmed_engine::Command::Purchase {
            op_id: "purchase-1".into(),
            supplier: "supplier".into(),
            sku: "sku".into(),
            imeis: vec!["490154203237518".into()],
            unit_cost: 10,
        })
        .unwrap();
    drop(engine);
    let conn = Connection::open(&path).unwrap();
    conn.execute("UPDATE units SET status='sold'", []).unwrap();
    drop(conn);
    assert_eq!(error_code(Engine::open(&path)), "integrity_error");
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn canonical_schema_comparison_preserves_check_literals() {
    let dir = temp_dir();
    let path = dir.join("literal.sqlite");
    drop(Engine::open(&path).unwrap());
    let conn = Connection::open(&path).unwrap();
    let sql: String = conn
        .query_row(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='units'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    let altered = sql.replace("'in_stock'", "'IN_STOCK'");
    assert_ne!(sql, altered);
    conn.execute_batch("PRAGMA writable_schema=ON").unwrap();
    conn.execute(
        "UPDATE sqlite_master SET sql=?1 WHERE type='table' AND name='units'",
        [&altered],
    )
    .unwrap();
    conn.execute_batch("PRAGMA writable_schema=OFF").unwrap();
    drop(conn);
    assert_eq!(error_code(Engine::open(&path)), "invalid_database");
    std::fs::remove_dir_all(dir).unwrap();
}
