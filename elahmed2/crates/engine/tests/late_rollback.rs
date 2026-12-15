//! Abort the final receipt INSERT after every business write of each command.
use elahmed_engine::{Command, Engine};
use rusqlite::Connection;
use serde_json::{json, Value};
fn counts(db: &Connection) -> (i64, i64, i64, i64, i64, i64) {
    db.query_row("SELECT (SELECT COUNT(*) FROM purchases),(SELECT COUNT(*) FROM units),(SELECT COUNT(*) FROM purchase_units),(SELECT COUNT(*) FROM sales),(SELECT COUNT(*) FROM payments),(SELECT COUNT(*) FROM requests)",[],|r| Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?,r.get(5)?))).unwrap()
}
fn fail_then_retry(engine: &mut Engine, db: &Connection, value: Value) {
    let command: Command = serde_json::from_value(value.clone()).unwrap();
    let before = engine.snapshot().unwrap();
    let debt = engine.customer_balance("QA-buyer").unwrap();
    let n = counts(db);
    db.execute_batch("CREATE TRIGGER qa_stop_at_receipt BEFORE INSERT ON requests BEGIN SELECT RAISE(ABORT,'QA late failure'); END;").unwrap();
    let err = engine.execute(command.clone()).unwrap_err();
    assert_eq!(err.code, "database");
    assert!(err.message.contains("QA late failure"));
    assert_eq!(engine.snapshot().unwrap(), before);
    assert_eq!(engine.customer_balance("QA-buyer").unwrap(), debt);
    assert_eq!(counts(db), n);
    db.execute_batch("DROP TRIGGER qa_stop_at_receipt").unwrap();
    assert_eq!(
        engine.execute(command).unwrap().op_id,
        value["op_id"].as_str().unwrap()
    );
}
#[test]
fn receipt_write_failure_on_each_workflow_rolls_back_documents_cash_and_units() {
    let dir = std::env::temp_dir().join(format!(
        "elahmed2-fault-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir(&dir).unwrap();
    let path = dir.join("test.sqlite");
    {
        let mut e = Engine::open(&path).unwrap();
        let db = Connection::open(&path).unwrap();
        fail_then_retry(
            &mut e,
            &db,
            json!({"kind":"purchase","op_id":"p1","supplier":"QA","sku":"QA-1","imeis":["490154203237518"],"unit_cost":600000}),
        );
        assert_eq!(counts(&db), (1, 1, 1, 0, 0, 1));
        fail_then_retry(
            &mut e,
            &db,
            json!({"kind":"sale","op_id":"s1","imei":"490154203237518","customer":"QA-buyer","price":850025,"paid_now":250000}),
        );
        assert_eq!(counts(&db), (1, 1, 1, 1, 1, 2));
        assert_eq!(e.customer_balance("QA-buyer").unwrap(), 600025);
        fail_then_retry(
            &mut e,
            &db,
            json!({"kind":"collect","op_id":"c1","sale_id":"s1","amount":600025}),
        );
        assert_eq!(counts(&db), (1, 1, 1, 1, 2, 3));
        let s = e.snapshot().unwrap();
        assert_eq!(
            (s.cash, s.receivable, s.cogs, s.sold, s.available),
            (850025, 0, 600000, 1, 0)
        );
        assert_eq!(e.customer_balance("QA-buyer").unwrap(), 0);
    }
    std::fs::remove_dir_all(dir).unwrap(); // only our new test fixture
}
