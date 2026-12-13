use crate::domain::{checked_add, checked_sub, Fault, Receipt, Snapshot};
use crate::inventory::{count_query, sum_column};
use rusqlite::{params, OptionalExtension, Transaction};

pub(crate) fn sale(
    transaction: &Transaction<'_>,
    op_id: &str,
    imei: &str,
    customer: Option<&str>,
    price: i64,
    paid_now: i64,
) -> Result<Receipt, Fault> {
    if paid_now > price {
        return Err(Fault::new("overcollection", "paid_now exceeds sale price"));
    }
    let unit_cost: i64 = transaction
        .query_row(
            "SELECT unit_cost FROM units WHERE imei = ?1 AND status = 'in_stock'",
            params![imei],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| Fault::new("unavailable", "IMEI is missing or already sold"))?;
    let cash = sum_column(transaction, "SELECT amount FROM payments")?;
    checked_add(cash, paid_now, "cash")?;
    let current_receivable = receivable(transaction)?;
    checked_add(current_receivable, price - paid_now, "receivable")?;
    let current_cogs = sum_column(
        transaction,
        "SELECT u.unit_cost FROM units u JOIN sales s ON s.imei = u.imei WHERE u.status = 'sold'",
    )?;
    checked_add(current_cogs, unit_cost, "cogs")?;
    transaction.execute(
        "INSERT INTO sales(sale_id, imei, customer, price) VALUES (?1, ?2, ?3, ?4)",
        params![op_id, imei, customer, price],
    )?;
    transaction.execute(
        "UPDATE units SET status = 'sold' WHERE imei = ?1",
        params![imei],
    )?;
    if paid_now > 0 {
        transaction.execute(
            "INSERT INTO payments(op_id, sale_id, amount, kind) VALUES (?1, ?1, ?2, 'paid_now')",
            params![op_id, paid_now],
        )?;
    }
    Ok(Receipt {
        op_id: op_id.to_owned(),
        kind: "sale".to_owned(),
    })
}

pub(crate) fn collect(
    transaction: &Transaction<'_>,
    op_id: &str,
    sale_id: &str,
    amount: i64,
) -> Result<Receipt, Fault> {
    let price: i64 = transaction
        .query_row(
            "SELECT price FROM sales WHERE sale_id = ?1",
            params![sale_id],
            |row| row.get(0),
        )
        .optional()?
        .ok_or_else(|| Fault::new("not_found", "sale id is not present"))?;
    let paid = sum_for_sale(transaction, sale_id)?;
    let outstanding = checked_sub(price, paid, "sale outstanding balance")?;
    if amount > outstanding {
        return Err(Fault::new(
            "overcollection",
            "collection exceeds sale balance",
        ));
    }
    let cash = sum_column(transaction, "SELECT amount FROM payments")?;
    checked_add(cash, amount, "cash")?;
    transaction.execute(
        "INSERT INTO payments(op_id, sale_id, amount, kind) VALUES (?1, ?2, ?3, 'collection')",
        params![op_id, sale_id, amount],
    )?;
    Ok(Receipt {
        op_id: op_id.to_owned(),
        kind: "collect".to_owned(),
    })
}

pub(crate) fn snapshot(transaction: &Transaction<'_>) -> Result<Snapshot, Fault> {
    let cash = sum_column(transaction, "SELECT amount FROM payments")?;
    let payable = sum_column(transaction, "SELECT total FROM purchases")?;
    let cogs = sum_column(
        transaction,
        "SELECT u.unit_cost FROM units u JOIN sales s ON s.imei = u.imei WHERE u.status = 'sold'",
    )?;
    let receivable = receivable(transaction)?;
    Ok(Snapshot {
        cash,
        receivable,
        payable,
        available: count_query(
            transaction,
            "SELECT COUNT(*) FROM units WHERE status = 'in_stock'",
        )?,
        sold: count_query(
            transaction,
            "SELECT COUNT(*) FROM units WHERE status = 'sold'",
        )?,
        purchases: count_query(transaction, "SELECT COUNT(*) FROM purchases")?,
        sales: count_query(transaction, "SELECT COUNT(*) FROM sales")?,
        payments: count_query(transaction, "SELECT COUNT(*) FROM payments")?,
        cogs,
    })
}

pub(crate) fn customer_balance(
    transaction: &Transaction<'_>,
    customer: &str,
) -> Result<i64, Fault> {
    balances_from_rows(transaction, Some(customer))
}

fn sum_for_sale(transaction: &Transaction<'_>, sale_id: &str) -> Result<i64, Fault> {
    sum_column_where(
        transaction,
        "SELECT amount FROM payments WHERE sale_id = ?1",
        sale_id,
    )
}
fn sum_column_where(transaction: &Transaction<'_>, sql: &str, value: &str) -> Result<i64, Fault> {
    let mut statement = transaction.prepare(sql)?;
    let mut rows = statement.query(params![value])?;
    let mut total = 0_i64;
    while let Some(row) = rows.next()? {
        total = checked_add(total, row.get(0)?, "financial total")?;
    }
    Ok(total)
}
fn receivable(transaction: &Transaction<'_>) -> Result<i64, Fault> {
    balances_from_rows(transaction, None)
}

// One prepared statement instead of preparing one payment query per historic sale.
// The per-sale SUM is bounded by that sale's (JS-safe) price. Keep the cross-sale
// fold in checked Rust arithmetic: the lifetime sum of all prices can exceed i64.
fn balances_from_rows(tx: &Transaction<'_>, customer: Option<&str>) -> Result<i64, Fault> {
    const ALL: &str = "SELECT s.price, COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.sale_id=s.sale_id),0) FROM sales s";
    const ONE: &str = "SELECT s.price, COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.sale_id=s.sale_id),0) FROM sales s WHERE s.customer=?1";
    let mut statement = tx.prepare(if customer.is_some() { ONE } else { ALL })?;
    let mut rows = if let Some(name) = customer {
        statement.query([name])?
    } else {
        statement.query([])?
    };
    let mut total = 0;
    while let Some(row) = rows.next()? {
        let due = checked_sub(row.get(0)?, row.get(1)?, "sale outstanding balance")?;
        total = checked_add(total, due, "receivable")?;
    }
    Ok(total)
}
