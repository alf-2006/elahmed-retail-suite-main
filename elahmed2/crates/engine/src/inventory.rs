use crate::domain::{checked_add, checked_mul, Fault, Receipt, MAX_SAFE_INTEGER};
use rusqlite::{params, OptionalExtension, Transaction};
use std::collections::HashSet;

pub(crate) fn purchase(
    transaction: &Transaction<'_>,
    op_id: &str,
    supplier: &str,
    sku: &str,
    imeis: &[String],
    unit_cost: i64,
) -> Result<Receipt, Fault> {
    let total = checked_mul(unit_cost, imeis.len() as i64, "purchase total")?;
    let current_payable = sum_column(transaction, "SELECT total FROM purchases")?;
    checked_add(current_payable, total, "payable")?;
    let mut unique = HashSet::with_capacity(imeis.len());
    for imei in imeis {
        if !unique.insert(imei) {
            return Err(Fault::new(
                "duplicate_imei",
                "purchase contains the same IMEI more than once",
            ));
        }
        let exists: Option<i64> = transaction
            .query_row(
                "SELECT 1 FROM units WHERE imei = ?1",
                params![imei],
                |row| row.get(0),
            )
            .optional()?;
        if exists.is_some() {
            return Err(Fault::new(
                "duplicate_imei",
                "IMEI already exists in inventory",
            ));
        }
    }
    transaction.execute(
        "INSERT INTO purchases(op_id, supplier, sku, unit_cost, total) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![op_id, supplier, sku, unit_cost, total],
    )?;
    for imei in imeis {
        transaction.execute("INSERT INTO units(imei, sku, supplier, unit_cost, status) VALUES (?1, ?2, ?3, ?4, 'in_stock')", params![imei, sku, supplier, unit_cost])?;
        transaction.execute(
            "INSERT INTO purchase_units(purchase_op_id, imei) VALUES (?1, ?2)",
            params![op_id, imei],
        )?;
    }
    Ok(Receipt {
        op_id: op_id.to_owned(),
        kind: "purchase".to_owned(),
    })
}

pub(crate) fn sum_column(transaction: &Transaction<'_>, sql: &str) -> Result<i64, Fault> {
    let mut statement = transaction.prepare(sql)?;
    let mut rows = statement.query([])?;
    let mut total = 0_i64;
    while let Some(row) = rows.next()? {
        total = checked_add(total, row.get(0)?, "financial total")?;
    }
    Ok(total)
}

pub(crate) fn count_query(transaction: &Transaction<'_>, sql: &str) -> Result<i64, Fault> {
    let count: i64 = transaction.query_row(sql, [], |row| row.get(0))?;
    if count < 0 || count > MAX_SAFE_INTEGER {
        return Err(Fault::new("overflow", "snapshot count exceeds safe range"));
    }
    Ok(count)
}
