use crate::domain::{Fault, ENGINE_IDENTITY, SCHEMA_VERSION};
use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior};
use serde_json::Value;
use std::collections::BTreeMap;
use std::fs::{self, File, OpenOptions};
use std::io::Read;
use std::path::{Path, PathBuf};

const SQLITE_HEADER: &[u8] = b"SQLite format 3\0";
const SCHEMA_V1: &str = include_str!("../migrations/0001_initial.sql");
const SCHEMA_V2: &str = include_str!("../migrations/0002_schema_migrations.sql");
const META_SCHEMA: &str = "CREATE TABLE _engine_meta(\n    key TEXT PRIMARY KEY NOT NULL,\n    value TEXT NOT NULL\n) STRICT;";

fn invalid(message: impl Into<String>) -> Fault {
    Fault::new("invalid_database", message)
}

fn integrity(message: impl Into<String>) -> Fault {
    Fault::new("integrity_error", message)
}

fn sidecar(path: &Path, suffix: &str) -> PathBuf {
    let mut value = path.as_os_str().to_os_string();
    value.push("-");
    value.push(suffix);
    PathBuf::from(value)
}

fn schema_objects(connection: &Connection) -> Result<BTreeMap<(String, String), String>, Fault> {
    let mut statement = connection.prepare(
        "SELECT type, name, COALESCE(sql, '')\n         FROM sqlite_master\n         WHERE name NOT LIKE 'sqlite_%'\n         ORDER BY type, name",
    )?;
    let rows = statement
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows
        .into_iter()
        .map(|(kind, name, sql)| ((kind, name), normalize_sql(&sql)))
        .collect())
}

fn normalize_sql(sql: &str) -> String {
    sql.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn expected_schema(version: i64) -> Result<BTreeMap<(String, String), String>, Fault> {
    let connection = Connection::open_in_memory()?;
    connection.execute_batch(META_SCHEMA)?;
    connection.execute_batch(
        "INSERT INTO _engine_meta(key, value) VALUES\n             ('identity', 'elahmed-engine'),\n             ('schema_version', '1');",
    )?;
    connection.execute_batch(SCHEMA_V1)?;
    if version == SCHEMA_VERSION {
        connection.execute_batch(SCHEMA_V2)?;
    }
    schema_objects(&connection)
}

fn metadata_value(connection: &Connection, key: &str) -> Result<Option<String>, Fault> {
    Ok(connection
        .query_row(
            "SELECT value FROM _engine_meta WHERE key = ?1",
            [key],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|error| invalid(error.to_string()))?)
}

/// Validate the complete engine identity and canonical schema without changing the connection.
/// The returned version is either the supported v1 or current v2 schema version.
pub(crate) fn inspect(connection: &Connection) -> Result<i64, Fault> {
    let metadata_table: i64 = connection
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_engine_meta')",
            [],
            |row| row.get(0),
        )
        .map_err(|error| invalid(error.to_string()))?;
    if metadata_table != 1 {
        return Err(invalid("engine metadata table is missing"));
    }
    let identity = metadata_value(connection, "identity")?;
    if identity.as_deref() != Some(ENGINE_IDENTITY) {
        return Err(invalid("database identity does not belong to elahmed-engine"));
    }
    let version_text = metadata_value(connection, "schema_version")?
        .ok_or_else(|| invalid("database schema version is missing"))?;
    let version = version_text
        .parse::<i64>()
        .map_err(|_| invalid("database schema version is invalid"))?;
    if version != 1 && version != SCHEMA_VERSION {
        return Err(invalid(format!("unsupported engine schema version {version}")));
    }

    let actual = schema_objects(connection)?;
    let expected = expected_schema(version)?;
    if actual != expected {
        return Err(invalid(
            "identified engine database has an incomplete or non-canonical schema",
        ));
    }

    if version == SCHEMA_VERSION {
        let history = connection
            .prepare("SELECT version, applied_at FROM schema_migrations ORDER BY version")?
            .query_map([], |row| {
                Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        if history
            != [
                (1, "0001_initial.sql".to_owned()),
                (SCHEMA_VERSION, "0002_schema_migrations.sql".to_owned()),
            ]
        {
            return Err(invalid(
                "schema migration history is incomplete or out of order",
            ));
        }
    }

    Ok(version)
}

/// Run both SQLite integrity checks and reject any reported corruption.
pub(crate) fn check_integrity(connection: &Connection) -> Result<(), Fault> {
    let result: String = connection.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
    if result != "ok" {
        return Err(integrity(result));
    }
    let mut statement = connection.prepare("PRAGMA foreign_key_check")?;
    let mut rows = statement.query([])?;
    if rows.next()?.is_some() {
        return Err(integrity("foreign_key_check reported a violation"));
    }
    drop(rows);

    let inconsistent: Option<String> = connection
        .query_row(
            "SELECT u.imei FROM units AS u\n             LEFT JOIN sales AS s ON s.imei = u.imei\n             WHERE (u.status = 'sold' AND s.imei IS NULL)\n                OR (u.status = 'in_stock' AND s.imei IS NOT NULL)\n             LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    if inconsistent.is_some() {
        return Err(integrity("unit status does not match its sale"));
    }

    let inconsistent: Option<String> = connection
        .query_row(
            "SELECT u.imei FROM units AS u\n             LEFT JOIN purchase_units AS pu ON pu.imei = u.imei\n             LEFT JOIN purchases AS p ON p.op_id = pu.purchase_op_id\n             WHERE pu.imei IS NULL\n                OR p.op_id IS NULL\n                OR p.sku <> u.sku\n                OR p.supplier <> u.supplier\n                OR p.unit_cost <> u.unit_cost\n             LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    if inconsistent.is_some() {
        return Err(integrity(
            "unit does not match its purchase source and cost",
        ));
    }

    let inconsistent: Option<String> = connection
        .query_row(
            "SELECT p.op_id FROM purchases AS p\n             LEFT JOIN purchase_units AS pu ON pu.purchase_op_id = p.op_id\n             GROUP BY p.op_id\n             HAVING COUNT(pu.imei) = 0\n                 OR SUM((SELECT u.unit_cost FROM units AS u WHERE u.imei = pu.imei)) <> p.total\n             LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    if inconsistent.is_some() {
        return Err(integrity("purchase total does not match its units"));
    }

    let inconsistent: Option<String> = connection
        .query_row(
            "SELECT s.sale_id FROM sales AS s\n             LEFT JOIN (SELECT sale_id, SUM(amount) AS paid FROM payments GROUP BY sale_id) AS p\n               ON p.sale_id = s.sale_id\n             WHERE COALESCE(p.paid, 0) > s.price\n                OR (s.customer IS NULL AND COALESCE(p.paid, 0) <> s.price)\n             LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()?;
    if inconsistent.is_some() {
        return Err(integrity("sale payments exceed or do not settle the sale"));
    }

    let mut requests = connection.prepare(
        "SELECT op_id, command_json, receipt_json FROM requests ORDER BY op_id",
    )?;
    let rows = requests.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
        ))
    })?;
    for row in rows {
        let (op_id, command_json, receipt_json) = row?;
        let command: Value = serde_json::from_str(&command_json)
            .map_err(|error| integrity(format!("invalid command JSON for {op_id}: {error}")))?;
        let receipt: Value = serde_json::from_str(&receipt_json)
            .map_err(|error| integrity(format!("invalid receipt JSON for {op_id}: {error}")))?;
        let command_kind = command.get("kind").and_then(Value::as_str);
        let receipt_kind = receipt.get("kind").and_then(Value::as_str);
        let receipt_op_id = receipt.get("op_id").and_then(Value::as_str);
        let entity_exists = match command_kind {
            Some("purchase") => connection.query_row(
                "SELECT EXISTS(SELECT 1 FROM purchases WHERE op_id = ?1)",
                [&op_id],
                |row| row.get::<_, i64>(0),
            )? == 1,
            Some("sale") => connection.query_row(
                "SELECT EXISTS(SELECT 1 FROM sales WHERE sale_id = ?1)",
                [&op_id],
                |row| row.get::<_, i64>(0),
            )? == 1,
            Some("collect") => connection.query_row(
                "SELECT EXISTS(SELECT 1 FROM payments WHERE op_id = ?1)",
                [&op_id],
                |row| row.get::<_, i64>(0),
            )? == 1,
            _ => false,
        };
        if receipt_op_id != Some(op_id.as_str())
            || receipt_kind != command_kind
            || !entity_exists
        {
            return Err(integrity(format!(
                "request receipt for operation {op_id} does not match its entity"
            )));
        }
    }
    Ok(())
}

/// Refuse every pre-existing non-database path. `Ok(true)` means the path did not exist.
pub(crate) fn refuse_unknown_file(path: &Path) -> Result<bool, Fault> {
    let metadata = match fs::metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(true),
        Err(error) => return Err(Fault::new("database", error.to_string())),
    };
    if metadata.len() == 0 {
        return Err(invalid(
            "refusing to treat a pre-existing empty file as a new database",
        ));
    }
    let mut file = File::open(path).map_err(|error| invalid(error.to_string()))?;
    let mut header = [0_u8; 16];
    file.read_exact(&mut header)
        .map_err(|error| invalid(error.to_string()))?;
    if header != SQLITE_HEADER {
        return Err(invalid("refusing to open a non-SQLite preexisting file"));
    }
    Ok(false)
}

/// Reserve a path exclusively for a new database, including sidecar paths.
pub(crate) fn reserve_new_path(path: &Path) -> Result<(), Fault> {
    for suffix in ["wal", "shm", "journal"] {
        if sidecar(path, suffix).exists() {
            return Err(invalid(format!(
                "refusing to create a database with a pre-existing -{suffix} sidecar"
            )));
        }
    }
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map(|_| ())
        .map_err(|error| Fault::new("database", error.to_string()))
}

pub(crate) fn begin_immediate(connection: &mut Connection) -> Result<Transaction<'_>, Fault> {
    Ok(connection.transaction_with_behavior(TransactionBehavior::Immediate)?)
}

pub(crate) fn begin_read(connection: &Connection) -> Result<Transaction<'_>, Fault> {
    Ok(connection.unchecked_transaction()?)
}

pub(crate) fn configure(connection: &Connection) -> Result<(), Fault> {
    connection.execute_batch(
        "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;",
    )?;
    let foreign_keys: i64 = connection.query_row("PRAGMA foreign_keys", [], |row| row.get(0))?;
    let journal_mode: String = connection.query_row("PRAGMA journal_mode", [], |row| row.get(0))?;
    let synchronous: i64 = connection.query_row("PRAGMA synchronous", [], |row| row.get(0))?;
    if foreign_keys != 1 || !journal_mode.eq_ignore_ascii_case("wal") || synchronous != 2 {
        return Err(Fault::new(
            "database",
            "required SQLite pragmas were not applied",
        ));
    }
    Ok(())
}

pub(crate) fn migrate(connection: &mut Connection, fresh: bool) -> Result<(), Fault> {
    if !fresh {
        return Ok(());
    }
    let transaction = begin_immediate(connection)?;
    transaction.execute_batch(META_SCHEMA)?;
    transaction.execute_batch(
        "INSERT INTO _engine_meta(key, value) VALUES\n             ('identity', 'elahmed-engine'),\n             ('schema_version', '1');",
    )?;
    transaction.execute_batch(SCHEMA_V1)?;
    transaction.execute_batch(SCHEMA_V2)?;
    transaction.commit()?;
    Ok(())
}

pub(crate) fn upgrade_v1(connection: &mut Connection) -> Result<(), Fault> {
    if inspect(connection)? != 1 {
        return Err(Fault::new(
            "invalid_database",
            "v1 schema is required for this upgrade",
        ));
    }
    let transaction = begin_immediate(connection)?;
    transaction.execute_batch(SCHEMA_V2)?;
    transaction.commit()?;
    Ok(())
}
