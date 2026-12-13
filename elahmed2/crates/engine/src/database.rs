use crate::domain::{Fault, ENGINE_IDENTITY, SCHEMA_VERSION};
use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior};
use std::collections::BTreeSet;
use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

const SQLITE_HEADER: &[u8] = b"SQLite format 3\0";
const SCHEMA_V1: &str = include_str!("../migrations/0001_initial.sql");

pub(crate) fn refuse_unknown_file(path: &Path) -> Result<bool, Fault> {
    let metadata = match fs::metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(true),
        Err(error) => return Err(Fault::new("database", error.to_string())),
    };
    if metadata.len() == 0 {
        return Ok(true);
    }
    let mut file =
        File::open(path).map_err(|error| Fault::new("invalid_database", error.to_string()))?;
    let mut header = [0_u8; 16];
    file.read_exact(&mut header)
        .map_err(|error| Fault::new("invalid_database", error.to_string()))?;
    if header != SQLITE_HEADER {
        return Err(Fault::new(
            "invalid_database",
            "refusing to open a non-SQLite preexisting file",
        ));
    }
    Ok(false)
}

/// Returns true only for a genuinely fresh path. Every nonempty database must
/// already be a complete, identified v1 engine database before pragmas change.
pub(crate) fn validate_identity_before_pragmas(
    connection: &Connection,
    filesystem_fresh: bool,
) -> Result<bool, Fault> {
    let mut statement = connection.prepare(
        "SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name",
    )?;
    let objects = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    if objects.is_empty() && filesystem_fresh {
        return Ok(true);
    }
    if objects.is_empty() {
        return Err(Fault::new(
            "invalid_database",
            "refusing to mutate a nonempty SQLite file without engine identity",
        ));
    }

    let actual = objects.into_iter().collect::<BTreeSet<_>>();
    let expected = [
        ("index", "idx_payments_sale"),
        ("index", "idx_sales_customer"),
        ("table", "_engine_meta"),
        ("table", "payments"),
        ("table", "purchase_units"),
        ("table", "purchases"),
        ("table", "requests"),
        ("table", "sales"),
        ("table", "units"),
        ("trigger", "payments_append_only_delete"),
        ("trigger", "payments_append_only_update"),
        ("trigger", "purchases_append_only_delete"),
        ("trigger", "purchases_append_only_update"),
        ("trigger", "sales_append_only_delete"),
        ("trigger", "sales_append_only_update"),
        ("trigger", "units_identity_immutable"),
    ]
    .into_iter()
    .map(|(kind, name)| (kind.to_owned(), name.to_owned()))
    .collect::<BTreeSet<_>>();
    if actual != expected {
        return Err(Fault::new(
            "invalid_database",
            "identified engine database has an incomplete or unknown schema",
        ));
    }

    let identity = connection
        .query_row(
            "SELECT value FROM _engine_meta WHERE key = 'identity'",
            [],
            |row| row.get::<_, String>(0),
        )
        .optional()?;
    if identity.as_deref() != Some(ENGINE_IDENTITY) {
        return Err(Fault::new(
            "invalid_database",
            "database identity does not belong to elahmed-engine",
        ));
    }
    let version_text: String = connection
        .query_row(
            "SELECT value FROM _engine_meta WHERE key = 'schema_version'",
            [],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| Fault::new("invalid_database", "database schema version is missing"))?;
    let version = version_text
        .parse::<i64>()
        .map_err(|_| Fault::new("invalid_database", "database schema version is invalid"))?;
    if version != SCHEMA_VERSION {
        return Err(Fault::new(
            "invalid_database",
            format!("unsupported engine schema version {version}"),
        ));
    }
    Ok(false)
}

pub(crate) fn begin_immediate(connection: &mut Connection) -> Result<Transaction<'_>, Fault> {
    Ok(connection.transaction_with_behavior(TransactionBehavior::Immediate)?)
}

pub(crate) fn begin_read(connection: &Connection) -> Result<Transaction<'_>, Fault> {
    Ok(connection.unchecked_transaction()?)
}

pub(crate) fn migrate(connection: &mut Connection, fresh: bool) -> Result<(), Fault> {
    if !fresh {
        return Ok(());
    }
    let transaction = begin_immediate(connection)?;
    transaction.execute_batch(
        "CREATE TABLE _engine_meta(
             key TEXT PRIMARY KEY NOT NULL,
             value TEXT NOT NULL
         ) STRICT;
         INSERT INTO _engine_meta(key, value) VALUES
             ('identity', 'elahmed-engine'),
             ('schema_version', '1');",
    )?;
    transaction.execute_batch(SCHEMA_V1)?;
    transaction.commit()?;
    Ok(())
}
