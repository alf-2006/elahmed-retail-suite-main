#!/usr/bin/env python3
"""Read-only F-07 synthetic SQLite snapshots. Never selects auth or whole settings."""
import json, sqlite3, sys
from pathlib import Path
ROOT = Path('/home/ubuntu/retail-dec/f07-desktop-runtime').resolve()
p = Path(sys.argv[1]).resolve()
assert p.is_relative_to(ROOT) and p.name == 'retail_dev.sqlite', 'Refuse non-synthetic DB'
db = sqlite3.connect(p.as_uri() + '?mode=ro', uri=True)
db.row_factory = sqlite3.Row
result = {'readonly': True, 'database_branch': p.name}
queries = {
 'sales': 'SELECT id,invoiceNumber,total,totalCost,grossProfit,paymentMethod,status FROM sales ORDER BY invoiceNumber LIMIT 100',
 'sale_items': 'SELECT saleId,productId,qty,price,cost FROM sale_items ORDER BY saleId LIMIT 100',
 'products': 'SELECT id,name,source,quantity,salePrice,newCostPrice FROM products ORDER BY salePrice DESC LIMIT 100',
 'stock_movements': 'SELECT productId,quantityChange,previousQuantity,newQuantity,referenceId FROM stock_movements ORDER BY timestamp,id LIMIT 100',
 'audit_logs': 'SELECT action,entityId FROM audit_logs ORDER BY timestamp,id LIMIT 100',
 'drawer_moves': 'SELECT id,walletId,type,subType,amount,relatedId FROM safe_transactions ORDER BY createdAt,id LIMIT 100',
 'wallets_raw': 'SELECT id,name,balance,isDefault FROM wallets ORDER BY id LIMIT 100',
 'sqlite_counter_keys': "SELECT key,value FROM settings WHERE key IN ('gx_invoice_counter_sales','invoice_counter','gx_invoice_counter') ORDER BY key LIMIT 10",
 'drawer_balance': "SELECT walletId,SUM(CASE WHEN type IN ('deposit','transfer_in') THEN amount WHEN type IN ('withdrawal','transfer_out') THEN -amount ELSE 0 END) AS derived_balance FROM safe_transactions GROUP BY walletId LIMIT 100",
}
for key, query in queries.items():
 result[key] = [dict(row) for row in db.execute(query).fetchall()]
result['integrity'] = db.execute('PRAGMA integrity_check').fetchone()[0]
result['foreign_key_violations'] = [list(r) for r in db.execute('PRAGMA foreign_key_check').fetchall()]
db.close()
print(json.dumps(result, ensure_ascii=False, indent=2))
