use elahmed_engine::{
    lifecycle::{OpenMode, Store},
    Command, Engine, Fault, Receipt,
};
use rusqlite::{types::ValueRef, Connection};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

static NEXT_ROOT: AtomicU64 = AtomicU64::new(0);

struct TestRoot {
    parent: PathBuf,
    root: PathBuf,
}

impl TestRoot {
    fn new() -> Self {
        let sequence = NEXT_ROOT.fetch_add(1, Ordering::Relaxed);
        let parent = std::env::temp_dir().join(format!(
            "elahmed-lifecycle-{}-{}",
            std::process::id(),
            sequence
        ));
        fs::create_dir_all(&parent).expect("create disposable test parent");
        Self {
            root: parent.join("store"),
            parent,
        }
    }

    fn root(&self) -> &Path {
        &self.root
    }
}

impl Drop for TestRoot {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.parent);
    }
}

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

fn purchase(op_id: &str, imeis: &[String], unit_cost: i64) -> Command {
    Command::Purchase {
        op_id: op_id.into(),
        supplier: "supplier-a".into(),
        sku: "phone-a".into(),
        imeis: imeis.to_vec(),
        unit_cost,
    }
}

fn sale(op_id: &str, imei: &str, customer: Option<&str>, price: i64, paid_now: i64) -> Command {
    Command::Sale {
        op_id: op_id.into(),
        imei: imei.into(),
        customer: customer.map(str::to_owned),
        price,
        paid_now,
    }
}

fn collect(op_id: &str, sale_id: &str, amount: i64) -> Command {
    Command::Collect {
        op_id: op_id.into(),
        sale_id: sale_id.into(),
        amount,
    }
}

fn execute(engine: &mut Engine, command: Command) -> Receipt {
    engine.execute(command).expect("command succeeds")
}

fn assert_fault<T>(result: Result<T, Fault>, context: &str) {
    let error = match result {
        Ok(_) => panic!("{context}: operation unexpectedly succeeded"),
        Err(error) => error,
    };
    assert!(!error.code.is_empty(), "{context}: fault code is empty");
    assert!(
        !error.message.is_empty(),
        "{context}: fault message is empty"
    );
}

fn active_generation(root: &Path) -> PathBuf {
    let catalog = Connection::open(root.join("catalog.sqlite")).expect("open catalog");
    let active: String = catalog
        .query_row(
            "SELECT active FROM profile WHERE singleton = 1",
            [],
            |row| row.get(0),
        )
        .expect("catalog has active generation");
    assert_eq!(
        Path::new(&active)
            .file_name()
            .and_then(|name| name.to_str()),
        Some(active.as_str()),
        "active generation must be a basename"
    );
    root.join("generations").join(active)
}

fn catalog_owner_and_active(root: &Path) -> (String, String) {
    let catalog = Connection::open(root.join("catalog.sqlite")).expect("open catalog");
    catalog
        .query_row(
            "SELECT owner, active FROM profile WHERE singleton = 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .expect("catalog has singleton profile")
}

fn scalar_value(row: &rusqlite::Row<'_>, index: usize) -> Value {
    match row.get_ref(index).expect("read persisted cell") {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(value) => json!(value),
        ValueRef::Real(value) => json!(value),
        ValueRef::Text(value) => json!(String::from_utf8_lossy(value).into_owned()),
        ValueRef::Blob(value) => json!(value.to_vec()),
    }
}

fn rows(connection: &Connection, sql: &str) -> Vec<Vec<Value>> {
    let mut statement = connection.prepare(sql).expect("prepare row snapshot query");
    let columns = statement.column_count();
    statement
        .query_map([], |row| {
            Ok((0..columns)
                .map(|index| scalar_value(row, index))
                .collect::<Vec<_>>())
        })
        .expect("query persisted rows")
        .collect::<Result<Vec<_>, _>>()
        .expect("read persisted rows")
}

/// Compare every financial, inventory, and idempotency row, not merely the
/// aggregate snapshot. This catches lost JSON receipts and reordered records.
fn persisted_rows(root: &Path) -> Value {
    let ledger = Connection::open(active_generation(root)).expect("open active ledger");
    json!({
        "requests": rows(&ledger, "SELECT op_id, command_json, receipt_json FROM requests ORDER BY op_id"),
        "purchases": rows(&ledger, "SELECT op_id, supplier, sku, unit_cost, total FROM purchases ORDER BY op_id"),
        "units": rows(&ledger, "SELECT imei, sku, supplier, unit_cost, status FROM units ORDER BY imei"),
        "purchase_units": rows(&ledger, "SELECT purchase_op_id, imei FROM purchase_units ORDER BY purchase_op_id, imei"),
        "sales": rows(&ledger, "SELECT sale_id, imei, customer, price FROM sales ORDER BY sale_id"),
        "payments": rows(&ledger, "SELECT op_id, sale_id, amount, kind FROM payments ORDER BY op_id"),
    })
}

#[test]
fn financial_inventory_and_receipt_rows_survive_backup_restore_and_restart() {
    let fixture = TestRoot::new();
    let imei_cash = valid_imei(20_001);
    let imei_credit = valid_imei(20_002);
    let imei_after_backup = valid_imei(20_003);
    let mut store = Store::open(fixture.root(), OpenMode::Create).expect("create store");
    {
        let engine = store.engine().expect("borrow engine");
        execute(
            engine,
            purchase(
                "purchase-1",
                &[imei_cash.clone(), imei_credit.clone()],
                1_000,
            ),
        );
        execute(engine, sale("sale-cash", &imei_cash, None, 2_500, 2_500));
        execute(
            engine,
            sale("sale-credit", &imei_credit, Some("Alice"), 3_000, 500),
        );
        execute(engine, collect("collect-1", "sale-credit", 1_000));
    }
    let before_backup = persisted_rows(fixture.root());
    let before_snapshot = store.engine().unwrap().snapshot().unwrap();
    let backup = store.backup().expect("real backup succeeds");
    assert!(!backup.id.is_empty(), "backup id is public and non-empty");
    assert!(
        store
            .list()
            .expect("list backups")
            .iter()
            .any(|candidate| candidate.id == backup.id),
        "created backup is discoverable"
    );

    {
        let engine = store.engine().expect("borrow engine after backup");
        execute(
            engine,
            purchase("purchase-after-backup", &[imei_after_backup.clone()], 700),
        );
        execute(
            engine,
            sale("sale-after-backup", &imei_after_backup, None, 1_100, 1_100),
        );
    }
    assert_ne!(
        persisted_rows(fixture.root()),
        before_backup,
        "mutation changes persisted rows"
    );
    store.restore(&backup.id).expect("restore backup");
    assert_eq!(persisted_rows(fixture.root()), before_backup);
    assert_eq!(store.engine().unwrap().snapshot().unwrap(), before_snapshot);

    drop(store);
    let mut reopened =
        Store::open(fixture.root(), OpenMode::Existing).expect("reopen restored store");
    assert_eq!(persisted_rows(fixture.root()), before_backup);
    assert_eq!(
        reopened.engine().unwrap().snapshot().unwrap(),
        before_snapshot
    );
}

#[test]
fn create_and_existing_modes_enforce_root_lifecycle_and_ownership_lock() {
    let fixture = TestRoot::new();
    assert_fault(
        Store::open(fixture.root(), OpenMode::Existing),
        "existing mode refuses a missing root",
    );
    let missing_parent = fixture.parent.join("missing").join("store");
    assert_fault(
        Store::open(&missing_parent, OpenMode::Create),
        "create mode refuses a missing parent",
    );

    let first = Store::open(fixture.root(), OpenMode::Create).expect("create first store");
    assert_fault(
        Store::open(fixture.root(), OpenMode::Create),
        "create mode refuses an existing root",
    );
    assert_fault(
        Store::open(fixture.root(), OpenMode::Existing),
        "a second live store cannot own the same root",
    );
    drop(first);
    let second = Store::open(fixture.root(), OpenMode::Existing).expect("lock released on drop");
    drop(second);

    let other = TestRoot::new();
    let mut left = Store::open(fixture.root(), OpenMode::Existing).expect("reopen first root");
    let mut right = Store::open(other.root(), OpenMode::Create).expect("create independent root");
    let left_imei = valid_imei(21_001);
    let right_imei = valid_imei(21_002);
    execute(
        left.engine().unwrap(),
        purchase("left-purchase", &[left_imei], 11),
    );
    execute(
        right.engine().unwrap(),
        purchase("right-purchase", &[right_imei], 22),
    );
    assert_ne!(persisted_rows(fixture.root()), persisted_rows(other.root()));
}

#[test]
fn missing_active_generation_is_not_silently_recreated() {
    let fixture = TestRoot::new();
    let mut store = Store::open(fixture.root(), OpenMode::Create).expect("create store");
    let imei = valid_imei(22_001);
    execute(store.engine().unwrap(), purchase("keep-me", &[imei], 123));
    drop(store);
    let active = active_generation(fixture.root());
    fs::remove_file(&active).expect("remove active generation deliberately");
    let before_catalog = fs::read(fixture.root().join("catalog.sqlite")).expect("read catalog");
    assert_fault(
        Store::open(fixture.root(), OpenMode::Existing),
        "missing active generation refuses startup",
    );
    assert_eq!(
        fs::read(fixture.root().join("catalog.sqlite")).expect("read catalog after refusal"),
        before_catalog,
        "failed startup does not rewrite the catalog"
    );
    assert!(
        !active.exists(),
        "failed startup does not recreate a missing ledger"
    );
}

#[test]
fn failed_startup_exposes_recovery_but_only_explicit_recover_reopens_store() {
    let fixture = TestRoot::new();
    let mut store = Store::open(fixture.root(), OpenMode::Create).expect("create store");
    let imei = valid_imei(23_001);
    execute(
        store.engine().unwrap(),
        purchase("recover-me", &[imei], 321),
    );
    let backup = store.backup().expect("create recovery backup");
    let expected = persisted_rows(fixture.root());
    drop(store);
    fs::remove_file(active_generation(fixture.root())).expect("simulate unavailable active ledger");

    assert_fault(
        Store::open(fixture.root(), OpenMode::Existing),
        "startup remains failed until recovery is explicit",
    );
    let recovery = Store::recovery_list(fixture.root()).expect("list recovery candidates");
    assert!(recovery.iter().any(|candidate| candidate.id == backup.id));
    let recovered = Store::recover(fixture.root(), &backup.id).expect("explicit recovery succeeds");
    assert_eq!(persisted_rows(fixture.root()), expected);
    drop(recovered);
    let reopened =
        Store::open(fixture.root(), OpenMode::Existing).expect("recovered store reopens");
    assert_eq!(persisted_rows(fixture.root()), expected);
    drop(reopened);
}

#[test]
fn interrupted_artifacts_are_not_silently_discarded() {
    let fixture = TestRoot::new();
    let store = Store::open(fixture.root(), OpenMode::Create).expect("create store");
    drop(store);
    let backups = fixture.root().join("backups");
    fs::create_dir_all(&backups).expect("create backup directory");
    let interrupted_sqlite = backups.join("0123456789abcdef0123456789abcdef.sqlite.partial");
    let interrupted_json = backups.join("0123456789abcdef0123456789abcdef.json.partial");
    fs::write(&interrupted_sqlite, b"partial ledger").expect("write partial ledger artifact");
    fs::write(&interrupted_json, b"partial metadata").expect("write partial metadata artifact");
    let reopened = Store::open(fixture.root(), OpenMode::Existing)
        .expect("startup does not discard unpublished artifacts");
    assert!(reopened.list().expect("list backups").is_empty());
    assert!(interrupted_sqlite.exists(), "partial ledger is retained");
    assert!(interrupted_json.exists(), "partial metadata is retained");
}

#[test]
fn valid_foreign_generation_is_rejected_by_store_ownership() {
    let local = TestRoot::new();
    let foreign = TestRoot::new();
    let local_store = Store::open(local.root(), OpenMode::Create).expect("create local store");
    let mut foreign_store =
        Store::open(foreign.root(), OpenMode::Create).expect("create foreign store");
    let foreign_imei = valid_imei(24_001);
    execute(
        foreign_store.engine().unwrap(),
        purchase("foreign-purchase", &[foreign_imei], 999),
    );
    drop(local_store);
    drop(foreign_store);

    let (local_owner, local_active) = catalog_owner_and_active(local.root());
    let (foreign_owner, foreign_active) = catalog_owner_and_active(foreign.root());
    assert_ne!(
        local_owner, foreign_owner,
        "stores have distinct ownership identities"
    );
    let local_path = local.root().join("generations").join(&local_active);
    fs::copy(
        &foreign.root().join("generations").join(foreign_active),
        &local_path,
    )
    .expect("copy valid foreign ledger");
    assert!(
        local_path.exists(),
        "foreign ledger copy exists and is structurally valid"
    );
    assert_eq!(
        catalog_owner_and_active(local.root()),
        (local_owner, local_active)
    );
    assert_fault(
        Store::open(local.root(), OpenMode::Existing),
        "valid ledger owned by another store is rejected",
    );
}

#[test]
fn backup_id_is_scoped_to_its_store_and_unknown_recovery_is_rejected() {
    let first = TestRoot::new();
    let second = TestRoot::new();
    let mut first_store = Store::open(first.root(), OpenMode::Create).expect("create first store");
    let second_store = Store::open(second.root(), OpenMode::Create).expect("create second store");
    let first_backup = first_store.backup().expect("backup first store");
    let second_backups = second_store.list().expect("list second backups");
    assert!(
        second_backups.iter().all(|item| item.id != first_backup.id),
        "backup ids do not leak between stores"
    );
    assert_fault(
        Store::recover(second.root(), &first_backup.id),
        "foreign backup id cannot be recovered",
    );
}
