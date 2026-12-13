CREATE TABLE requests(
    op_id TEXT PRIMARY KEY NOT NULL,
    command_json TEXT NOT NULL,
    receipt_json TEXT NOT NULL
) STRICT;

CREATE TABLE purchases(
    op_id TEXT PRIMARY KEY NOT NULL,
    supplier TEXT NOT NULL,
    sku TEXT NOT NULL,
    unit_cost INTEGER NOT NULL CHECK(unit_cost > 0),
    total INTEGER NOT NULL CHECK(total > 0)
) STRICT;

CREATE TABLE units(
    imei TEXT PRIMARY KEY NOT NULL,
    sku TEXT NOT NULL,
    supplier TEXT NOT NULL,
    unit_cost INTEGER NOT NULL CHECK(unit_cost > 0),
    status TEXT NOT NULL CHECK(status IN ('in_stock', 'sold'))
) STRICT;

CREATE TABLE purchase_units(
    purchase_op_id TEXT NOT NULL REFERENCES purchases(op_id),
    imei TEXT PRIMARY KEY NOT NULL REFERENCES units(imei),
    UNIQUE(purchase_op_id, imei)
) STRICT;

CREATE TABLE sales(
    sale_id TEXT PRIMARY KEY NOT NULL,
    imei TEXT NOT NULL UNIQUE REFERENCES units(imei),
    customer TEXT,
    price INTEGER NOT NULL CHECK(price > 0)
) STRICT;

CREATE TABLE payments(
    op_id TEXT PRIMARY KEY NOT NULL,
    sale_id TEXT NOT NULL REFERENCES sales(sale_id),
    amount INTEGER NOT NULL CHECK(amount > 0),
    kind TEXT NOT NULL CHECK(kind IN ('paid_now', 'collection'))
) STRICT;

CREATE INDEX idx_sales_customer ON sales(customer);
CREATE INDEX idx_payments_sale ON payments(sale_id);

CREATE TRIGGER purchases_append_only_update
BEFORE UPDATE ON purchases BEGIN
    SELECT RAISE(ABORT, 'purchases are append-only');
END;
CREATE TRIGGER purchases_append_only_delete
BEFORE DELETE ON purchases BEGIN
    SELECT RAISE(ABORT, 'purchases are append-only');
END;
CREATE TRIGGER sales_append_only_update
BEFORE UPDATE ON sales BEGIN
    SELECT RAISE(ABORT, 'sales are append-only');
END;
CREATE TRIGGER sales_append_only_delete
BEFORE DELETE ON sales BEGIN
    SELECT RAISE(ABORT, 'sales are append-only');
END;
CREATE TRIGGER payments_append_only_update
BEFORE UPDATE ON payments BEGIN
    SELECT RAISE(ABORT, 'payments are append-only');
END;
CREATE TRIGGER payments_append_only_delete
BEFORE DELETE ON payments BEGIN
    SELECT RAISE(ABORT, 'payments are append-only');
END;
CREATE TRIGGER units_identity_immutable
BEFORE UPDATE ON units
WHEN NEW.imei <> OLD.imei
  OR NEW.sku <> OLD.sku
  OR NEW.supplier <> OLD.supplier
  OR NEW.unit_cost <> OLD.unit_cost
BEGIN
    SELECT RAISE(ABORT, 'unit cost and source are immutable');
END;
