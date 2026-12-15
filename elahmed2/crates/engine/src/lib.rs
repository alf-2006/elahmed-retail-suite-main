pub(crate) mod backup;
mod database;
mod domain;
mod finance;
mod fs_publish;
mod inventory;
pub mod lifecycle;

pub use domain::{Command, Fault, Receipt, Snapshot};

use rusqlite::{params, Connection, OpenFlags, OptionalExtension};
use std::path::Path;

pub struct Engine {
    connection: Connection,
}

impl Engine {
    pub fn open(path: &Path) -> Result<Self, Fault> {
        let filesystem_fresh = database::refuse_unknown_file(path)?;
        if filesystem_fresh {
            Self::create_new(path)
        } else {
            Self::open_existing(path)
        }
    }

    pub fn create_new(path: &Path) -> Result<Self, Fault> {
        database::reserve_new_path(path)?;
        let mut connection = Connection::open_with_flags(
            path,
            OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NOFOLLOW,
        )
        .map_err(Fault::database)?;
        database::configure(&connection)?;
        database::migrate(&mut connection, true)?;
        database::inspect(&connection)?;
        database::check_integrity(&connection)?;
        Ok(Self { connection })
    }

    pub fn open_existing(path: &Path) -> Result<Self, Fault> {
        if database::refuse_unknown_file(path)? {
            return Err(Fault::new(
                "invalid_database",
                "existing database path does not exist",
            ));
        }
        let connection = Connection::open_with_flags(
            path,
            OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NOFOLLOW,
        )
        .map_err(Fault::database)?;
        let version = database::inspect(&connection)?;
        if version == 1 {
            return Err(Fault::new(
                "migration_required",
                "database schema v1 requires an explicit upgrade",
            ));
        }
        database::configure(&connection)?;
        database::check_integrity(&connection)?;
        Ok(Self { connection })
    }

    pub(crate) fn upgrade_v1(path: &Path) -> Result<(), Fault> {
        if database::refuse_unknown_file(path)? {
            return Err(Fault::new(
                "invalid_database",
                "database path does not exist",
            ));
        }
        let mut connection = Connection::open_with_flags(
            path,
            OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NOFOLLOW,
        )
        .map_err(Fault::database)?;
        if database::inspect(&connection)? != 1 {
            return Err(Fault::new(
                "invalid_database",
                "database schema v1 is required for upgrade",
            ));
        }
        database::check_integrity(&connection)?;
        database::configure(&connection)?;
        database::upgrade_v1(&mut connection)?;
        database::inspect(&connection)?;
        database::check_integrity(&connection)?;
        Ok(())
    }

    pub fn execute(&mut self, request: Command) -> Result<Receipt, Fault> {
        let request_json = serde_json::to_string(&request)?;
        let op_id = domain::command_op_id(&request).to_owned();
        domain::validate_command(&request)?;
        let transaction = database::begin_immediate(&mut self.connection)?;
        if let Some((stored_json, receipt_json)) = transaction
            .query_row(
                "SELECT command_json, receipt_json FROM requests WHERE op_id = ?1",
                params![op_id],
                |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
            )
            .optional()?
        {
            if stored_json != request_json {
                return Err(Fault::new(
                    "conflict",
                    "operation id was already used with a different request",
                ));
            }
            let receipt: Receipt = serde_json::from_str(&receipt_json)?;
            transaction.commit()?;
            return Ok(receipt);
        }
        let receipt = match &request {
            Command::Purchase {
                op_id,
                supplier,
                sku,
                imeis,
                unit_cost,
            } => inventory::purchase(&transaction, op_id, supplier, sku, imeis, *unit_cost)?,
            Command::Sale {
                op_id,
                imei,
                customer,
                price,
                paid_now,
            } => finance::sale(
                &transaction,
                op_id,
                imei,
                customer.as_deref(),
                *price,
                *paid_now,
            )?,
            Command::Collect {
                op_id,
                sale_id,
                amount,
            } => finance::collect(&transaction, op_id, sale_id, *amount)?,
        };
        transaction.execute(
            "INSERT INTO requests(op_id, command_json, receipt_json) VALUES (?1, ?2, ?3)",
            params![op_id, request_json, serde_json::to_string(&receipt)?],
        )?;
        transaction.commit()?;
        Ok(receipt)
    }

    pub fn snapshot(&self) -> Result<Snapshot, Fault> {
        let transaction = database::begin_read(&self.connection)?;
        let result = finance::snapshot(&transaction)?;
        transaction.commit()?;
        Ok(result)
    }

    pub fn customer_balance(&self, customer: &str) -> Result<i64, Fault> {
        domain::validate_text(customer, "customer")?;
        let transaction = database::begin_read(&self.connection)?;
        let result = finance::customer_balance(&transaction, customer)?;
        transaction.commit()?;
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn db_path(name: &str) -> std::path::PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("elahmed-engine-{name}-{nonce}.sqlite"))
    }
    fn cleanup(path: &Path) {
        let _ = fs::remove_file(path);
        let _ = fs::remove_file(path.with_extension("sqlite-shm"));
        let _ = fs::remove_file(path.with_extension("sqlite-wal"));
    }
    fn phone() -> String {
        "490154203237518".into()
    }

    #[test]
    fn purchase_sale_collection_and_snapshot_are_balanced() {
        let path = db_path("balance");
        let mut engine = Engine::open(&path).unwrap();
        let purchase = Command::Purchase {
            op_id: "p-1".into(),
            supplier: "supplier".into(),
            sku: "sku".into(),
            imeis: vec![phone()],
            unit_cost: 100,
        };
        assert_eq!(engine.execute(purchase.clone()).unwrap().kind, "purchase");
        assert_eq!(engine.execute(purchase).unwrap().op_id, "p-1");
        engine
            .execute(Command::Sale {
                op_id: "s-1".into(),
                imei: phone(),
                customer: Some("Alice".into()),
                price: 250,
                paid_now: 50,
            })
            .unwrap();
        engine
            .execute(Command::Collect {
                op_id: "c-1".into(),
                sale_id: "s-1".into(),
                amount: 75,
            })
            .unwrap();
        assert_eq!(engine.customer_balance("Alice").unwrap(), 125);
        assert_eq!(
            engine.snapshot().unwrap(),
            Snapshot {
                cash: 125,
                receivable: 125,
                payable: 100,
                available: 0,
                sold: 1,
                purchases: 1,
                sales: 1,
                payments: 2,
                cogs: 100
            }
        );
        cleanup(&path);
    }

    #[test]
    fn failed_purchase_rolls_back_every_unit_and_duplicate_is_domain_fault() {
        let path = db_path("rollback");
        let mut engine = Engine::open(&path).unwrap();
        let request = Command::Purchase {
            op_id: "p-rollback".into(),
            supplier: "supplier".into(),
            sku: "sku".into(),
            imeis: vec![phone(), phone()],
            unit_cost: 10,
        };
        assert_eq!(engine.execute(request).unwrap_err().code, "duplicate_imei");
        assert_eq!(engine.snapshot().unwrap().purchases, 0);
        assert_eq!(engine.snapshot().unwrap().available, 0);
        cleanup(&path);
    }

    #[test]
    fn conflicts_and_zero_paid_now_are_safe() {
        let path = db_path("identity");
        let mut engine = Engine::open(&path).unwrap();
        engine
            .execute(Command::Purchase {
                op_id: "same".into(),
                supplier: "supplier".into(),
                sku: "sku".into(),
                imeis: vec![phone()],
                unit_cost: 1,
            })
            .unwrap();
        let conflict = Command::Purchase {
            op_id: "same".into(),
            supplier: "other".into(),
            sku: "sku".into(),
            imeis: vec![phone()],
            unit_cost: 1,
        };
        assert_eq!(engine.execute(conflict).unwrap_err().code, "conflict");
        engine
            .execute(Command::Sale {
                op_id: "sale".into(),
                imei: phone(),
                customer: Some("Alice".into()),
                price: 10,
                paid_now: 0,
            })
            .unwrap();
        assert_eq!(engine.snapshot().unwrap().payments, 0);
        cleanup(&path);
    }

    #[test]
    fn unknown_nonempty_files_are_refused_without_mutation() {
        let path = db_path("unknown");
        fs::write(&path, b"not a sqlite database").unwrap();
        let error = match Engine::open(&path) {
            Ok(_) => panic!("unknown file opened"),
            Err(error) => error,
        };
        assert_eq!(error.code, "invalid_database");
        assert_eq!(fs::read(&path).unwrap(), b"not a sqlite database");
        cleanup(&path);
    }

    #[test]
    fn validation_enforces_luhn_positive_money_and_customer() {
        assert!(domain::luhn_valid("490154203237518"));
        assert!(!domain::luhn_valid("490154203237519"));
        let path = db_path("validation");
        let mut engine = Engine::open(&path).unwrap();
        let error = engine
            .execute(Command::Purchase {
                op_id: "bad".into(),
                supplier: "supplier".into(),
                sku: "sku".into(),
                imeis: vec!["490154203237519".into()],
                unit_cost: 0,
            })
            .unwrap_err();
        assert!(error.code == "invalid_imei" || error.code == "invalid_amount");
        let error = engine
            .execute(Command::Sale {
                op_id: "sale".into(),
                imei: phone(),
                customer: Some("   ".into()),
                price: 1,
                paid_now: 0,
            })
            .unwrap_err();
        assert_eq!(error.code, "invalid_request");
        cleanup(&path);
    }

    #[test]
    fn reopening_preserves_identity_and_snapshot() {
        let path = db_path("reopen");
        let mut first = Engine::open(&path).unwrap();
        first
            .execute(Command::Purchase {
                op_id: "p".into(),
                supplier: "supplier".into(),
                sku: "sku".into(),
                imeis: vec![phone()],
                unit_cost: 10,
            })
            .unwrap();
        drop(first);
        let second = Engine::open(&path).unwrap();
        assert_eq!(second.snapshot().unwrap().available, 1);
        cleanup(&path);
    }

    #[test]
    fn wire_commands_reject_unknown_fields_and_noninteger_money() {
        let unknown = serde_json::from_value::<Command>(serde_json::json!({
            "kind": "sale",
            "op_id": "s-1",
            "imei": "490154203237518",
            "customer": null,
            "price": 10,
            "paid_now": 10,
            "extra": true
        }));
        assert!(unknown.is_err());

        let fractional = serde_json::from_value::<Command>(serde_json::json!({
            "kind": "purchase",
            "op_id": "p-1",
            "supplier": "supplier",
            "sku": "sku",
            "imeis": ["490154203237518"],
            "unit_cost": 1.5
        }));
        assert!(fractional.is_err());
    }
}
