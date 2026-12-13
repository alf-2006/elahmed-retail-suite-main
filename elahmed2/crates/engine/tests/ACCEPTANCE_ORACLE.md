# `elahmed_engine` acceptance oracle

These integration tests exercise only the public crate contract. Each test creates its own temporary path under the process temp directory, opens the database through `Engine::open(&Path)`, sends commands through `Engine::execute`, and removes the directory on teardown. The tests do not use the UI, legacy data writers, direct SQL, global setup, or shared fixtures.

## Wire contract

Commands are constructed with `serde_json::from_value` using the tagged `kind` field and snake_case payload fields:

- `purchase`: `op_id`, `supplier`, `sku`, `imeis: string[]`, `unit_cost: i64`
- `sale`: `op_id`, `imei`, `customer: Option<String>`, `price: i64`, `paid_now: i64`
- `collect`: `op_id`, `sale_id`, `amount: i64`

The tests assert receipt `op_id` and `kind`, inspect `Fault.code` and `Fault.message` for every rejection, and use only the documented `Snapshot` fields and `customer_balance` query.

## Accounting oracle

All amounts are integer piastres. A purchase is on account: it increases `payable` and inventory, but does not increase `cash` or `payments`. A sale moves one available unit to sold inventory, increases `sales` and `cogs` by that unit's `unit_cost`, and recognizes `price` as either cash (`paid_now`) or customer receivable. A positive `paid_now` is a cash receipt and increments the payment count. Collections increase cash and payment count while reducing the sale's receivable. A zero payment is not a cash receipt and must not create a payment row.

The full scenario checks this ledger:

| Event | Cash | Receivable | Payable | Available | Sold | Purchases | Sales | Payments | COGS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| purchase two units at 1,000 | 0 | 0 | 2,000 | 2 | 0 | 1 | 0 | 0 | 0 |
| cash sale at 2,500 | 2,500 | 0 | 2,000 | 1 | 1 | 1 | 1 | 1 | 1,000 |
| credit sale at 3,000 with 500 down | 3,000 | 2,500 | 2,000 | 0 | 2 | 1 | 2 | 2 | 2,000 |
| collect 1,000 | 4,000 | 1,500 | 2,000 | 0 | 2 | 1 | 2 | 3 | 2,000 |
| collect final 1,500 | 5,500 | 0 | 2,000 | 0 | 2 | 1 | 2 | 4 | 2,000 |

Customer balances are the sum of each customer's sale price less payments applied to that sale. A collection for one sale must never reduce another customer's balance. An anonymous fully paid cash sale is valid; an unpaid credit sale requires a nonblank customer, so both `customer: null` and a blank customer are rejected for credit.

## Correctness and failure guarantees

- **Idempotency:** replaying an identical operation key returns the same logical receipt and makes no additional ledger change, even after unrelated transactions and after reopening the database.
- **Key conflicts:** reusing an operation key with a different payload returns a fault and leaves all balances, counts, inventory, and cash unchanged.
- **Validation:** zero/negative malformed amounts, malformed or invalid-Luhn IMEIs, unknown IMEIs or sale IDs, over-collection, and unknown command kinds are rejected without mutation. `paid_now: 0` is valid for a named credit sale but creates no payment row; a `collect` amount of zero is invalid and does not reserve its operation key.
- **Atomicity:** a purchase batch containing an already-existing IMEI in a later slot rolls back every slot; the fresh slot must remain absent and be purchasable afterward.
- **Unknown files:** opening a non-empty preexisting file that is not an engine database returns a fault before changing its bytes.
- **Concurrency:** two independent connections racing to sell the last unit produce exactly one successful sale and one fault; two independent connections racing to collect the last debt produce exactly one successful collection and one fault. Final snapshots contain one sale or one collection, never an oversell or double collection.

The test names identify the corresponding acceptance clauses and are intentionally independent so a failure points to one contract area rather than depending on test order.
