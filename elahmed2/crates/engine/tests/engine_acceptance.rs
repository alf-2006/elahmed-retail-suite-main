use elahmed_engine::{Engine, Fault, Receipt, Snapshot};
use rusqlite::Connection;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Barrier};
use std::thread;

static NEXT_DB: AtomicU64 = AtomicU64::new(0);

struct TestDb {
    dir: PathBuf,
    path: PathBuf,
}

impl TestDb {
    fn new() -> Self {
        let sequence = NEXT_DB.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!(
            "elahmed-engine-test-{}-{}-{}",
            std::process::id(),
            sequence,
            std::thread::current().name().unwrap_or("test")
        ));
        fs::create_dir_all(&dir).expect("create isolated test directory");
        let path = dir.join("ledger.db");
        Self { dir, path }
    }

    fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for TestDb {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.dir);
    }
}

fn open(db: &TestDb) -> Engine {
    Engine::open(db.path()).expect("open isolated engine database")
}

fn execute_json(engine: &mut Engine, command: Value) -> Result<Receipt, Fault> {
    let request = serde_json::from_value(command).map_err(Fault::from)?;
    engine.execute(request)
}

fn purchase(op_id: &str, supplier: &str, sku: &str, imeis: &[String], unit_cost: i64) -> Value {
    json!({
        "kind": "purchase",
        "op_id": op_id,
        "supplier": supplier,
        "sku": sku,
        "imeis": imeis,
        "unit_cost": unit_cost,
    })
}

fn sale(op_id: &str, imei: &str, customer: Option<&str>, price: i64, paid_now: i64) -> Value {
    json!({
        "kind": "sale",
        "op_id": op_id,
        "imei": imei,
        "customer": customer,
        "price": price,
        "paid_now": paid_now,
    })
}

fn collect(op_id: &str, sale_id: &str, amount: i64) -> Value {
    json!({
        "kind": "collect",
        "op_id": op_id,
        "sale_id": sale_id,
        "amount": amount,
    })
}

fn fault(result: Result<Receipt, Fault>) -> Fault {
    result.expect_err("command should be rejected")
}

fn assert_fault(result: Result<Receipt, Fault>) {
    let error = fault(result);
    assert!(
        !error.code.is_empty(),
        "fault code must identify the rejection"
    );
    assert!(
        !error.message.is_empty(),
        "fault message must explain the rejection"
    );
}

fn assert_any_fault<T>(result: Result<T, Fault>) {
    let error = match result {
        Ok(_) => panic!("operation should be rejected"),
        Err(error) => error,
    };
    assert!(
        !error.code.is_empty(),
        "fault code must identify the rejection"
    );
    assert!(
        !error.message.is_empty(),
        "fault message must explain the rejection"
    );
}

fn assert_receipt(receipt: &Receipt, op_id: &str, kind: &str) {
    assert_eq!(receipt.op_id, op_id);
    assert_eq!(receipt.kind, kind);
}

fn assert_snapshot(
    snapshot: &Snapshot,
    cash: i64,
    receivable: i64,
    payable: i64,
    available: i64,
    sold: i64,
    purchases: i64,
    sales: i64,
    payments: i64,
    cogs: i64,
) {
    assert_eq!(snapshot.cash, cash, "cash");
    assert_eq!(snapshot.receivable, receivable, "receivable");
    assert_eq!(snapshot.payable, payable, "payable");
    assert_eq!(snapshot.available, available, "available");
    assert_eq!(snapshot.sold, sold, "sold");
    assert_eq!(snapshot.purchases, purchases, "purchases");
    assert_eq!(snapshot.sales, sales, "sales");
    assert_eq!(snapshot.payments, payments, "payments");
    assert_eq!(snapshot.cogs, cogs, "cogs");
}

// The check digit is calculated over the first fourteen digits using the IMEI Luhn rule.
fn valid_imei(serial: u32) -> String {
    let body = format!("356938035{:05}", serial % 100_000);
    assert_eq!(body.len(), 14);
    let sum: u32 = body
        .bytes()
        .rev()
        .enumerate()
        .map(|(index, byte)| {
            let mut digit = u32::from(byte - b'0');
            if index % 2 == 0 {
                digit *= 2;
                if digit > 9 {
                    digit -= 9;
                }
            }
            digit
        })
        .sum();
    format!("{}{}", body, (10 - (sum % 10)) % 10)
}

#[test]
fn full_cash_credit_downpayment_collections_and_cogs_oracle() {
    let db = TestDb::new();
    let imei_cash = valid_imei(10001);
    let imei_credit = valid_imei(10002);
    let mut engine = open(&db);

    let receipt = execute_json(
        &mut engine,
        purchase(
            "purchase-1",
            "supplier-a",
            "phone",
            &[imei_cash.clone(), imei_credit.clone()],
            1_000,
        ),
    )
    .expect("purchase succeeds");
    assert_receipt(&receipt, "purchase-1", "purchase");
    assert_snapshot(&engine.snapshot().unwrap(), 0, 0, 2_000, 2, 0, 1, 0, 0, 0);

    let receipt = execute_json(
        &mut engine,
        sale("sale-cash", &imei_cash, None, 2_500, 2_500),
    )
    .expect("cash sale succeeds");
    assert_receipt(&receipt, "sale-cash", "sale");
    assert_snapshot(
        &engine.snapshot().unwrap(),
        2_500,
        0,
        2_000,
        1,
        1,
        1,
        1,
        1,
        1_000,
    );

    let receipt = execute_json(
        &mut engine,
        sale("sale-credit", &imei_credit, Some("customer-a"), 3_000, 500),
    )
    .expect("credit sale with downpayment succeeds");
    assert_receipt(&receipt, "sale-credit", "sale");
    assert_snapshot(
        &engine.snapshot().unwrap(),
        3_000,
        2_500,
        2_000,
        0,
        2,
        1,
        2,
        2,
        2_000,
    );
    assert_eq!(engine.customer_balance("customer-a").unwrap(), 2_500);

    execute_json(&mut engine, collect("collect-1", "sale-credit", 1_000))
        .expect("partial collection succeeds");
    assert_snapshot(
        &engine.snapshot().unwrap(),
        4_000,
        1_500,
        2_000,
        0,
        2,
        1,
        2,
        3,
        2_000,
    );
    assert_eq!(engine.customer_balance("customer-a").unwrap(), 1_500);

    execute_json(&mut engine, collect("collect-2", "sale-credit", 1_500))
        .expect("final collection succeeds");
    assert_snapshot(
        &engine.snapshot().unwrap(),
        5_500,
        0,
        2_000,
        0,
        2,
        1,
        2,
        4,
        2_000,
    );
    assert_eq!(engine.customer_balance("customer-a").unwrap(), 0);
}

#[test]
fn customer_debts_are_isolated_and_cannot_cross() {
    let db = TestDb::new();
    let imei_a = valid_imei(11001);
    let imei_b = valid_imei(11002);
    let mut engine = open(&db);
    execute_json(
        &mut engine,
        purchase(
            "purchase-customers",
            "supplier-a",
            "phone",
            &[imei_a.clone(), imei_b.clone()],
            500,
        ),
    )
    .unwrap();
    execute_json(
        &mut engine,
        sale("sale-a", &imei_a, Some("customer-a"), 1_000, 0),
    )
    .unwrap();
    execute_json(
        &mut engine,
        sale("sale-b", &imei_b, Some("customer-b"), 1_500, 0),
    )
    .unwrap();

    execute_json(&mut engine, collect("collect-b-1", "sale-b", 500)).unwrap();
    assert_eq!(engine.customer_balance("customer-a").unwrap(), 1_000);
    assert_eq!(engine.customer_balance("customer-b").unwrap(), 1_000);

    assert_fault(execute_json(
        &mut engine,
        collect("wrong-sale", "missing-sale", 500),
    ));
    assert_eq!(engine.customer_balance("customer-a").unwrap(), 1_000);
    assert_eq!(engine.customer_balance("customer-b").unwrap(), 1_000);

    execute_json(&mut engine, collect("collect-b-2", "sale-b", 1_000)).unwrap();
    assert_eq!(engine.customer_balance("customer-a").unwrap(), 1_000);
    assert_eq!(engine.customer_balance("customer-b").unwrap(), 0);
    assert_snapshot(
        &engine.snapshot().unwrap(),
        1_500,
        1_000,
        1_000,
        0,
        2,
        1,
        2,
        2,
        1_000,
    );
}

#[test]
fn unpaid_credit_requires_a_nonblank_customer() {
    let db = TestDb::new();
    let imei_null = valid_imei(11501);
    let imei_blank = valid_imei(11502);
    let mut engine = open(&db);
    execute_json(
        &mut engine,
        purchase(
            "purchase-null-customer",
            "supplier-a",
            "phone",
            &[imei_null.clone(), imei_blank.clone()],
            500,
        ),
    )
    .unwrap();

    assert_fault(execute_json(
        &mut engine,
        sale("sale-null-customer", &imei_null, None, 1_000, 0),
    ));
    assert_eq!(engine.customer_balance("unrelated-customer").unwrap(), 0);
    assert_snapshot(&engine.snapshot().unwrap(), 0, 0, 1_000, 2, 0, 1, 0, 0, 0);

    assert_fault(execute_json(
        &mut engine,
        sale("sale-blank-customer", &imei_blank, Some(""), 1_000, 0),
    ));
    assert_any_fault(engine.customer_balance(""));
    assert_eq!(engine.snapshot().unwrap().available, 2);
}

#[test]
fn zero_collection_is_rejected_without_reserving_the_operation_key() {
    let db = TestDb::new();
    let imei = valid_imei(11601);
    let mut engine = open(&db);
    execute_json(
        &mut engine,
        purchase(
            "purchase-zero-collection",
            "supplier-a",
            "phone",
            &[imei.clone()],
            500,
        ),
    )
    .unwrap();
    execute_json(
        &mut engine,
        sale("sale-zero-collection", &imei, Some("customer-a"), 1_000, 0),
    )
    .unwrap();
    let before = engine.snapshot().unwrap();

    assert_fault(execute_json(
        &mut engine,
        collect("collect-zero", "sale-zero-collection", 0),
    ));
    let after = engine.snapshot().unwrap();
    assert_eq!(after, before);
    assert_eq!(engine.customer_balance("customer-a").unwrap(), 1_000);

    execute_json(
        &mut engine,
        collect("collect-zero", "sale-zero-collection", 1_000),
    )
    .expect("a rejected zero collection must not reserve its operation key");
}

#[test]
fn replay_is_immutable_after_intervening_transactions_and_restart() {
    let db = TestDb::new();
    let imei_one = valid_imei(12001);
    let imei_two = valid_imei(12002);
    let mut engine = open(&db);
    let purchase_one = purchase(
        "purchase-one",
        "supplier-a",
        "phone",
        &[imei_one.clone()],
        700,
    );
    let sale_one = sale("sale-one", &imei_one, Some("customer-a"), 1_200, 200);

    let first_purchase = execute_json(&mut engine, purchase_one.clone()).unwrap();
    let first_sale = execute_json(&mut engine, sale_one.clone()).unwrap();
    assert_receipt(&first_purchase, "purchase-one", "purchase");
    assert_receipt(&first_sale, "sale-one", "sale");
    let before_replays = engine.snapshot().unwrap();

    assert_receipt(
        &execute_json(&mut engine, purchase_one.clone()).unwrap(),
        "purchase-one",
        "purchase",
    );
    assert_receipt(
        &execute_json(&mut engine, sale_one.clone()).unwrap(),
        "sale-one",
        "sale",
    );
    assert_eq!(engine.snapshot().unwrap().cash, before_replays.cash);
    assert_eq!(
        engine.snapshot().unwrap().receivable,
        before_replays.receivable
    );
    assert_eq!(
        engine.snapshot().unwrap().purchases,
        before_replays.purchases
    );
    assert_eq!(engine.snapshot().unwrap().sales, before_replays.sales);

    execute_json(
        &mut engine,
        purchase("purchase-two", "supplier-b", "tablet", &[imei_two], 900),
    )
    .unwrap();
    let after_intervening = engine.snapshot().unwrap();
    execute_json(&mut engine, purchase_one.clone()).unwrap();
    execute_json(&mut engine, sale_one.clone()).unwrap();
    assert_eq!(engine.snapshot().unwrap().cash, after_intervening.cash);
    assert_eq!(
        engine.snapshot().unwrap().receivable,
        after_intervening.receivable
    );
    assert_eq!(
        engine.snapshot().unwrap().available,
        after_intervening.available
    );
    assert_eq!(
        engine.snapshot().unwrap().purchases,
        after_intervening.purchases
    );
    assert_eq!(engine.snapshot().unwrap().sales, after_intervening.sales);

    drop(engine);
    let mut reopened = open(&db);
    let before_restart_replay = reopened.snapshot().unwrap();
    execute_json(&mut reopened, purchase_one).unwrap();
    execute_json(&mut reopened, sale_one).unwrap();
    assert_eq!(
        reopened.snapshot().unwrap().cash,
        before_restart_replay.cash
    );
    assert_eq!(
        reopened.snapshot().unwrap().receivable,
        before_restart_replay.receivable
    );
    assert_eq!(
        reopened.snapshot().unwrap().available,
        before_restart_replay.available
    );
    assert_eq!(
        reopened.snapshot().unwrap().purchases,
        before_restart_replay.purchases
    );
    assert_eq!(
        reopened.snapshot().unwrap().sales,
        before_restart_replay.sales
    );
}

#[test]
fn operation_key_reuse_with_different_payload_is_rejected_without_mutation() {
    let db = TestDb::new();
    let imei_one = valid_imei(13001);
    let imei_two = valid_imei(13002);
    let mut engine = open(&db);
    execute_json(
        &mut engine,
        purchase(
            "reused-purchase",
            "supplier-a",
            "phone",
            &[imei_one.clone()],
            800,
        ),
    )
    .unwrap();
    let after_purchase = engine.snapshot().unwrap();
    let error = fault(execute_json(
        &mut engine,
        purchase("reused-purchase", "supplier-b", "tablet", &[imei_two], 900),
    ));
    assert!(!error.code.is_empty());
    assert_eq!(engine.snapshot().unwrap().payable, after_purchase.payable);
    assert_eq!(
        engine.snapshot().unwrap().purchases,
        after_purchase.purchases
    );
    assert_eq!(
        engine.snapshot().unwrap().available,
        after_purchase.available
    );

    execute_json(
        &mut engine,
        sale("reused-sale", &imei_one, None, 1_500, 1_500),
    )
    .unwrap();
    let after_sale = engine.snapshot().unwrap();
    assert_fault(execute_json(
        &mut engine,
        sale("reused-sale", &imei_one, Some("customer-a"), 1_600, 1_600),
    ));
    assert_eq!(engine.snapshot().unwrap().cash, after_sale.cash);
    assert_eq!(engine.snapshot().unwrap().sales, after_sale.sales);
    assert_eq!(engine.snapshot().unwrap().sold, after_sale.sold);
}

#[test]
fn malformed_amounts_imeis_and_unknown_references_do_not_mutate_state() {
    let db = TestDb::new();
    let imei = valid_imei(14001);
    let mut engine = open(&db);
    let initial = engine.snapshot().unwrap();

    assert_fault(execute_json(
        &mut engine,
        purchase(
            "bad-zero-cost",
            "supplier-a",
            "phone",
            std::slice::from_ref(&imei),
            0,
        ),
    ));
    assert_fault(execute_json(
        &mut engine,
        purchase(
            "bad-negative-cost",
            "supplier-a",
            "phone",
            std::slice::from_ref(&imei),
            -1,
        ),
    ));
    assert_fault(execute_json(
        &mut engine,
        purchase("bad-imei", "supplier-a", "phone", &["123".to_owned()], 500),
    ));
    assert_fault(execute_json(
        &mut engine,
        purchase(
            "bad-check-digit",
            "supplier-a",
            "phone",
            &["356938035140011".to_owned()],
            500,
        ),
    ));
    assert_fault(execute_json(
        &mut engine,
        sale("unknown-imei", &imei, None, 1_000, 1_000),
    ));
    assert_fault(execute_json(
        &mut engine,
        collect("unknown-sale", "missing-sale", 100),
    ));
    assert_fault(execute_json(
        &mut engine,
        json!({
            "kind": "sale",
            "op_id": "bad-price",
            "imei": imei,
            "customer": null,
            "price": 0,
            "paid_now": 0,
        }),
    ));
    assert_fault(execute_json(
        &mut engine,
        json!({
            "kind": "sale",
            "op_id": "bad-downpayment",
            "imei": valid_imei(14002),
            "customer": null,
            "price": 1_000,
            "paid_now": -1,
        }),
    ));
    assert_fault(execute_json(
        &mut engine,
        purchase(
            "unsafe-unit-cost",
            "supplier-a",
            "phone",
            std::slice::from_ref(&imei),
            9_007_199_254_740_992,
        ),
    ));
    assert_fault(execute_json(
        &mut engine,
        sale("unsafe-price", &imei, None, 9_007_199_254_740_992, 0),
    ));
    assert_fault(execute_json(
        &mut engine,
        collect("unsafe-collection", "missing-sale", 9_007_199_254_740_992),
    ));
    assert_fault(execute_json(
        &mut engine,
        json!({
            "kind": "unknown",
            "op_id": "bad-kind",
        }),
    ));

    let after = engine.snapshot().unwrap();
    assert_eq!(after.cash, initial.cash);
    assert_eq!(after.receivable, initial.receivable);
    assert_eq!(after.payable, initial.payable);
    assert_eq!(after.available, initial.available);
    assert_eq!(after.purchases, initial.purchases);
    assert_eq!(after.sales, initial.sales);
    assert_eq!(after.payments, initial.payments);
    assert_eq!(after.cogs, initial.cogs);
}

#[test]
fn duplicate_imei_in_second_purchase_slot_rolls_back_the_entire_write() {
    let db = TestDb::new();
    let existing = valid_imei(15001);
    let fresh = valid_imei(15002);
    let mut engine = open(&db);
    execute_json(
        &mut engine,
        purchase(
            "purchase-existing",
            "supplier-a",
            "phone",
            &[existing.clone()],
            600,
        ),
    )
    .unwrap();
    let before = engine.snapshot().unwrap();

    assert_fault(execute_json(
        &mut engine,
        purchase(
            "purchase-duplicate-batch",
            "supplier-b",
            "phone",
            &[existing.clone(), fresh.clone()],
            700,
        ),
    ));
    let after = engine.snapshot().unwrap();
    assert_eq!(after.cash, before.cash);
    assert_eq!(after.payable, before.payable);
    assert_eq!(after.available, before.available);
    assert_eq!(after.purchases, before.purchases);
    assert_fault(execute_json(
        &mut engine,
        sale("fresh-must-not-exist", &fresh, None, 1_000, 1_000),
    ));

    execute_json(
        &mut engine,
        purchase(
            "purchase-fresh-after-rollback",
            "supplier-b",
            "phone",
            &[fresh],
            700,
        ),
    )
    .expect("the fresh second slot was not partially written");
    assert_eq!(engine.snapshot().unwrap().available, 2);
    assert_eq!(engine.snapshot().unwrap().purchases, 2);
}

#[test]
fn unknown_preexisting_database_is_rejected_without_mutation() {
    let db = TestDb::new();
    let bytes = b"not an elahmed engine database";
    fs::write(db.path(), bytes).expect("write unknown preexisting database fixture");
    let before = fs::read(db.path()).unwrap();

    let result = Engine::open(db.path());
    let error = match result {
        Ok(_) => panic!("unknown preexisting database must not be adopted"),
        Err(error) => error,
    };
    assert!(!error.code.is_empty());
    assert!(!error.message.is_empty());
    assert_eq!(fs::read(db.path()).unwrap(), before);
}

#[test]
fn genuine_sqlite_legacy_style_database_is_rejected_byte_and_row_identical() {
    let db = TestDb::new();
    {
        let connection = Connection::open(db.path()).expect("create SQLite fixture");
        connection
            .execute_batch(
                "CREATE TABLE legacy_inventory(id INTEGER PRIMARY KEY, imei TEXT NOT NULL);
                 INSERT INTO legacy_inventory(imei) VALUES ('legacy-row');",
            )
            .expect("write legacy-style schema");
        let rows: i64 = connection
            .query_row("SELECT COUNT(*) FROM legacy_inventory", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(rows, 1);
    }
    let before = fs::read(db.path()).expect("read SQLite fixture bytes before open");

    let error = match Engine::open(db.path()) {
        Ok(_) => panic!("unknown SQLite schema must be rejected"),
        Err(error) => error,
    };
    assert_eq!(error.code, "invalid_database");
    assert_eq!(fs::read(db.path()).unwrap(), before);

    let connection = Connection::open(db.path()).expect("reopen unchanged SQLite fixture");
    let rows: i64 = connection
        .query_row("SELECT COUNT(*) FROM legacy_inventory", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(rows, 1);
    let table_name: String = connection
        .query_row(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'legacy_inventory'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(table_name, "legacy_inventory");
}

#[test]
fn competing_connections_can_sell_the_last_unit_only_once() {
    let db = TestDb::new();
    let imei = valid_imei(16001);
    let mut seed = open(&db);
    execute_json(
        &mut seed,
        purchase(
            "purchase-concurrent-sale",
            "supplier-a",
            "phone",
            &[imei.clone()],
            900,
        ),
    )
    .unwrap();
    drop(seed);

    let path = Arc::new(db.path().to_path_buf());
    let barrier = Arc::new(Barrier::new(2));
    let mut workers = Vec::new();
    for (op_id, customer) in [
        ("concurrent-sale-a", "customer-a"),
        ("concurrent-sale-b", "customer-b"),
    ] {
        let path = Arc::clone(&path);
        let barrier = Arc::clone(&barrier);
        let imei = imei.clone();
        workers.push(thread::spawn(move || {
            let mut engine = Engine::open(path.as_path()).expect("independent connection opens");
            barrier.wait();
            (
                op_id.to_owned(),
                customer.to_owned(),
                execute_json(&mut engine, sale(op_id, &imei, Some(customer), 1_500, 0)),
            )
        }));
    }

    let outcomes: Vec<_> = workers
        .into_iter()
        .map(|worker| worker.join().unwrap())
        .collect();
    assert_eq!(
        outcomes
            .iter()
            .filter(|(_, _, result)| result.is_ok())
            .count(),
        1
    );
    assert_eq!(
        outcomes
            .iter()
            .filter(|(_, _, result)| result.is_err())
            .count(),
        1
    );

    let check = open(&db);
    let snapshot = check.snapshot().unwrap();
    assert_snapshot(&snapshot, 0, 1_500, 900, 0, 1, 1, 1, 0, 900);
    let winner = outcomes
        .iter()
        .find(|(_, _, result)| result.is_ok())
        .expect("one sale wins");
    assert_eq!(check.customer_balance(&winner.1).unwrap(), 1_500);
    let loser_customer = outcomes
        .iter()
        .find(|(_, _, result)| result.is_err())
        .unwrap()
        .1
        .clone();
    assert_eq!(check.customer_balance(&loser_customer).unwrap(), 0);
}

#[test]
fn competing_connections_can_collect_the_last_debt_only_once() {
    let db = TestDb::new();
    let imei = valid_imei(17001);
    let mut seed = open(&db);
    execute_json(
        &mut seed,
        purchase(
            "purchase-concurrent-collect",
            "supplier-a",
            "phone",
            &[imei.clone()],
            900,
        ),
    )
    .unwrap();
    execute_json(
        &mut seed,
        sale(
            "sale-concurrent-collect",
            &imei,
            Some("customer-a"),
            1_500,
            0,
        ),
    )
    .unwrap();
    drop(seed);

    let path = Arc::new(db.path().to_path_buf());
    let barrier = Arc::new(Barrier::new(2));
    let mut workers = Vec::new();
    for op_id in ["concurrent-collect-a", "concurrent-collect-b"] {
        let path = Arc::clone(&path);
        let barrier = Arc::clone(&barrier);
        workers.push(thread::spawn(move || {
            let mut engine = Engine::open(path.as_path()).expect("independent connection opens");
            barrier.wait();
            execute_json(
                &mut engine,
                collect(op_id, "sale-concurrent-collect", 1_500),
            )
        }));
    }

    let outcomes: Vec<_> = workers
        .into_iter()
        .map(|worker| worker.join().unwrap())
        .collect();
    assert_eq!(outcomes.iter().filter(|result| result.is_ok()).count(), 1);
    assert_eq!(outcomes.iter().filter(|result| result.is_err()).count(), 1);

    let check = open(&db);
    assert_snapshot(
        &check.snapshot().unwrap(),
        1_500,
        0,
        900,
        0,
        1,
        1,
        1,
        1,
        900,
    );
    assert_eq!(check.customer_balance("customer-a").unwrap(), 0);
}
