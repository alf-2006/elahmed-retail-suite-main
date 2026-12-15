use serde::{Deserialize, Serialize};

pub(crate) const SCHEMA_VERSION: i64 = 1;
pub(crate) const ENGINE_IDENTITY: &str = "elahmed-engine";
pub(crate) const MAX_SAFE_INTEGER: i64 = 9_007_199_254_740_991;
pub(crate) const MAX_TEXT_LENGTH: usize = 256;
pub(crate) const MAX_PURCHASE_UNITS: usize = 10_000;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[serde(deny_unknown_fields)]
pub enum Command {
    Purchase {
        op_id: String,
        supplier: String,
        sku: String,
        imeis: Vec<String>,
        unit_cost: i64,
    },
    Sale {
        op_id: String,
        imei: String,
        customer: Option<String>,
        price: i64,
        paid_now: i64,
    },
    Collect {
        op_id: String,
        sale_id: String,
        amount: i64,
    },
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
pub struct Receipt {
    pub op_id: String,
    pub kind: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
pub struct Snapshot {
    pub cash: i64,
    pub receivable: i64,
    pub payable: i64,
    pub available: i64,
    pub sold: i64,
    pub purchases: i64,
    pub sales: i64,
    pub payments: i64,
    pub cogs: i64,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
pub struct Fault {
    pub code: String,
    pub message: String,
}

impl Fault {
    pub(crate) fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.to_owned(),
            message: message.into(),
        }
    }
    pub(crate) fn database(error: impl std::fmt::Display) -> Self {
        Self::new("database", error.to_string())
    }
}

impl From<rusqlite::Error> for Fault {
    fn from(error: rusqlite::Error) -> Self {
        Self::database(error)
    }
}
impl From<serde_json::Error> for Fault {
    fn from(error: serde_json::Error) -> Self {
        Self::new("serialization", error.to_string())
    }
}

pub(crate) fn command_op_id(command: &Command) -> &str {
    match command {
        Command::Purchase { op_id, .. }
        | Command::Sale { op_id, .. }
        | Command::Collect { op_id, .. } => op_id,
    }
}

pub(crate) fn validate_command(command: &Command) -> Result<(), Fault> {
    match command {
        Command::Purchase {
            op_id,
            supplier,
            sku,
            imeis,
            unit_cost,
        } => {
            validate_text(op_id, "op_id")?;
            validate_text(supplier, "supplier")?;
            validate_text(sku, "sku")?;
            if imeis.is_empty() || imeis.len() > MAX_PURCHASE_UNITS {
                return Err(Fault::new(
                    "invalid_request",
                    format!("purchase must contain 1..{MAX_PURCHASE_UNITS} IMEIs"),
                ));
            }
            validate_positive_amount(*unit_cost, "unit_cost")?;
            for imei in imeis {
                validate_imei(imei)?;
            }
            checked_mul(*unit_cost, imeis.len() as i64, "purchase total")?;
        }
        Command::Sale {
            op_id,
            imei,
            customer,
            price,
            paid_now,
        } => {
            validate_text(op_id, "op_id")?;
            validate_imei(imei)?;
            if let Some(customer) = customer.as_deref() {
                validate_text(customer, "customer")?;
            } else if *paid_now != *price {
                return Err(Fault::new(
                    "invalid_request",
                    "a partial or unpaid sale requires a named customer",
                ));
            }
            validate_positive_amount(*price, "price")?;
            validate_amount(*paid_now, "paid_now")?;
            if paid_now > price {
                return Err(Fault::new("overcollection", "paid_now exceeds sale price"));
            }
        }
        Command::Collect {
            op_id,
            sale_id,
            amount,
        } => {
            validate_text(op_id, "op_id")?;
            validate_text(sale_id, "sale_id")?;
            validate_positive_amount(*amount, "amount")?;
        }
    }
    Ok(())
}

pub(crate) fn validate_text(value: &str, field: &str) -> Result<(), Fault> {
    if value.is_empty()
        || value.len() > MAX_TEXT_LENGTH
        || value.chars().any(char::is_control)
        || value.trim().is_empty()
    {
        return Err(Fault::new("invalid_request", format!("{field} must be nonblank, at most {MAX_TEXT_LENGTH} bytes, and contain no control characters")));
    }
    Ok(())
}

pub(crate) fn validate_amount(value: i64, field: &str) -> Result<(), Fault> {
    if !(0..=MAX_SAFE_INTEGER).contains(&value) {
        return Err(Fault::new(
            "unsafe_integer",
            format!("{field} must be an exact integer from 0 through {MAX_SAFE_INTEGER}"),
        ));
    }
    Ok(())
}

fn validate_positive_amount(value: i64, field: &str) -> Result<(), Fault> {
    validate_amount(value, field)?;
    if value == 0 {
        return Err(Fault::new(
            "invalid_amount",
            format!("{field} must be positive"),
        ));
    }
    Ok(())
}

pub(crate) fn validate_imei(imei: &str) -> Result<(), Fault> {
    if imei.len() != 15 || !imei.bytes().all(|byte| byte.is_ascii_digit()) || !luhn_valid(imei) {
        return Err(Fault::new(
            "invalid_imei",
            "IMEI must be 15 digits with a valid Luhn check digit",
        ));
    }
    Ok(())
}

pub(crate) fn luhn_valid(value: &str) -> bool {
    let mut sum = 0_u32;
    for (index, byte) in value.bytes().enumerate() {
        let mut digit = (byte - b'0') as u32;
        if index % 2 == 1 {
            digit *= 2;
            if digit > 9 {
                digit -= 9;
            }
        }
        sum += digit;
    }
    sum % 10 == 0
}

pub(crate) fn checked_add(left: i64, right: i64, label: &str) -> Result<i64, Fault> {
    let value = left as i128 + right as i128;
    if value < 0 || value > MAX_SAFE_INTEGER as i128 {
        return Err(Fault::new(
            "overflow",
            format!("{label} exceeds safe range"),
        ));
    }
    Ok(value as i64)
}

pub(crate) fn checked_sub(left: i64, right: i64, label: &str) -> Result<i64, Fault> {
    let value = left as i128 - right as i128;
    if value < 0 || value > MAX_SAFE_INTEGER as i128 {
        return Err(Fault::new(
            "overflow",
            format!("{label} exceeds safe range"),
        ));
    }
    Ok(value as i64)
}

pub(crate) fn checked_mul(left: i64, right: i64, label: &str) -> Result<i64, Fault> {
    let value = left as i128 * right as i128;
    if value < 0 || value > MAX_SAFE_INTEGER as i128 {
        return Err(Fault::new(
            "overflow",
            format!("{label} exceeds safe range"),
        ));
    }
    Ok(value as i64)
}
