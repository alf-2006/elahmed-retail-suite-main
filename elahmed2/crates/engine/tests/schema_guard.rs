use elahmed_engine::Engine;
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
