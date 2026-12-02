#!/usr/bin/env python3
"""Allowlisted, external mode=ro observations; no customer/auth/settings reads or writes."""
import json, sqlite3, sys
from pathlib import Path
p = Path(sys.argv[1]).resolve()
assert p.is_relative_to(Path('/home/ubuntu/retail-dec/f24-desktop-runtime')) and p.name == 'retail_dev.sqlite'
c = sqlite3.connect(p.as_uri() + '?mode=ro', uri=True)
c.row_factory = sqlite3.Row
queries = {
 'products': 'SELECT id,name,quantity,newCostPrice,salePrice FROM products ORDER BY id LIMIT 20',
 'batches': 'SELECT id,productId,costPrice,salePrice,quantity,remainingQty FROM product_batches ORDER BY id LIMIT 20',
 'damaged': 'SELECT id,productId,productName,date,quantity,costPrice,estimatedLoss,reason,inventoryType FROM damaged_items ORDER BY id LIMIT 20',
 'stock': 'SELECT id,productId,type,quantityChange,previousQuantity,newQuantity,reason,referenceId FROM stock_movements ORDER BY id LIMIT 40',
 'sales': 'SELECT id,invoiceNumber,total,totalCost FROM sales ORDER BY id LIMIT 20',
 'drawer': 'SELECT id,type,subType,amount,relatedId FROM safe_transactions ORDER BY id LIMIT 40',
}
result = {'readonly': True}
for key, query in queries.items():
 result[key] = [dict(row) for row in c.execute(query)]
result['integrity'] = c.execute('PRAGMA integrity_check').fetchone()[0]
result['foreign_key_violations'] = [list(row) for row in c.execute('PRAGMA foreign_key_check')]
c.close()
print(json.dumps(result, ensure_ascii=False, indent=2))
