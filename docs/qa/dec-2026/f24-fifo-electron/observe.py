#!/usr/bin/env python3
"""External synthetic-store observations only: mode=ro, query_only, explicit columns."""
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path('/home/ubuntu/retail-dec/f24-fifo-electron-runtime').resolve()
p = Path(sys.argv[1]).resolve()
assert p.is_relative_to(ROOT) and p.name == 'retail_dev.sqlite'
assert p.is_file(), 'Observer never creates a database'
c = sqlite3.connect(p.as_uri() + '?mode=ro', uri=True)
c.execute('PRAGMA query_only=ON')
c.row_factory = sqlite3.Row
queries = {
    'products': 'SELECT id,name,quantity,newCostPrice,salePrice FROM products ORDER BY id LIMIT 20',
    'batches': 'SELECT id,productId,costPrice,salePrice,quantity,remainingQty,purchaseDate,createdAt,updatedAt FROM product_batches ORDER BY id LIMIT 20',
    'damaged': 'SELECT id,productId,productName,date,quantity,costPrice,estimatedLoss,reason,inventoryType,stockEffect FROM damaged_items ORDER BY id LIMIT 20',
    'stock': 'SELECT id,productId,type,quantityChange,previousQuantity,newQuantity,reason,referenceId,timestamp FROM stock_movements ORDER BY timestamp,id LIMIT 40',
    'sales': 'SELECT id,invoiceNumber,total,totalCost FROM sales ORDER BY id LIMIT 20',
    'drawer': 'SELECT id,type,subType,amount,relatedId FROM safe_transactions ORDER BY id LIMIT 40',
}
result = {'readonly': True, 'queryOnly': bool(c.execute('PRAGMA query_only').fetchone()[0])}
for key, query in queries.items():
    result[key] = [dict(row) for row in c.execute(query)]
for row in result['damaged']:
    if row['stockEffect']:
        row['stockEffect'] = json.loads(row['stockEffect'])
result['integrity'] = c.execute('PRAGMA integrity_check').fetchone()[0]
result['foreign_key_violations'] = [list(row) for row in c.execute('PRAGMA foreign_key_check')]
c.close()
print(json.dumps(result, ensure_ascii=False, indent=2))
