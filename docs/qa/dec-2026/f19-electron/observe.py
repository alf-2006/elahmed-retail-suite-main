#!/usr/bin/env python3
"""Read-only F-19 synthetic ledger, never authentication or arbitrary settings."""
import json, sqlite3, sys
from pathlib import Path
root = Path('/home/ubuntu/retail-dec/f19-desktop-runtime').resolve()
p = Path(sys.argv[1]).resolve()
assert p.is_relative_to(root) and p.name == 'retail_dev.sqlite'
c = sqlite3.connect(p.as_uri() + '?mode=ro', uri=True)
c.row_factory = sqlite3.Row
queries = {
    'sales': 'SELECT id,invoiceNumber,subtotal,discount,total,totalCost,grossProfit,paymentMethod,status FROM sales ORDER BY id LIMIT 20',
    'items': 'SELECT id,saleId,productId,name,qty,price,cost,batches FROM sale_items ORDER BY id LIMIT 20',
    'products': 'SELECT id,name,quantity,newCostPrice,salePrice FROM products ORDER BY id LIMIT 20',
    'batches': 'SELECT id,productId,costPrice,salePrice,quantity,remainingQty FROM product_batches ORDER BY id LIMIT 20',
    'stock': 'SELECT id,productId,type,quantityChange,previousQuantity,newQuantity,referenceId FROM stock_movements ORDER BY id LIMIT 40',
    'audit': 'SELECT id,action,entityType,entityId FROM audit_logs ORDER BY id LIMIT 40',
    'drawer': 'SELECT id,walletId,type,subType,amount,relatedId FROM safe_transactions ORDER BY id LIMIT 40',
    'wallets': 'SELECT id,name,balance FROM wallets ORDER BY id LIMIT 20',
    'drawer_balance': "SELECT walletId,SUM(CASE WHEN type IN ('deposit','transfer_in') THEN amount WHEN type IN ('withdrawal','transfer_out') THEN -amount ELSE 0 END) AS balance FROM safe_transactions GROUP BY walletId LIMIT 20",
    'counter_settings': "SELECT key,value FROM settings WHERE key IN ('gx_invoice_counter_sales','invoice_counter','gx_invoice_counter') LIMIT 10",
}
result = {'readonly': True}
for key, query in queries.items():
    result[key] = [dict(row) for row in c.execute(query)]
result['integrity'] = c.execute('PRAGMA integrity_check').fetchone()[0]
result['foreign_key_violations'] = [list(row) for row in c.execute('PRAGMA foreign_key_check')]
c.close()
print(json.dumps(result, ensure_ascii=False, indent=2))
