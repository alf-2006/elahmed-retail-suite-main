#!/usr/bin/env python3
"""Read-only verifier; refuses databases outside wave #246's synthetic workspace."""
import json
from pathlib import Path
import sqlite3
import sys
import os

work = Path(os.environ.get('F30_DESKTOP_WORK', '/home/ubuntu/retail-dec/desktop-work')).resolve()
path = Path(sys.argv[1] if len(sys.argv) > 1 else work / 'profile/user-data/retail_dev.sqlite').resolve()
assert path.is_relative_to(work), 'Refuse any database outside the synthetic QA workspace'
db = sqlite3.connect(path.as_uri() + '?mode=ro', uri=True)
result = {'database': str(path), 'readonly': True}
for table, columns in [
    ('sales', 'id,invoiceNumber,total,totalCost,grossProfit,paymentMethod'),
    ('sale_items', 'saleId,productId,qty,price,cost'),
    ('products', 'id,name,source,quantity'),
    ('stock_movements', 'productId,quantityChange,previousQuantity,newQuantity,referenceId'),
    ('audit_logs', 'action,entityId'),
]:
    cursor = db.execute(f'SELECT {columns} FROM {table} LIMIT 10')
    result[table] = [dict(zip([column[0] for column in cursor.description], row)) for row in cursor.fetchall()]
result['integrity'] = db.execute('PRAGMA integrity_check').fetchone()[0]
result['foreign_key_violations'] = db.execute('PRAGMA foreign_key_check').fetchall()
db.close()
assert len(result['sales']) == 2
assert len({sale['invoiceNumber'] for sale in result['sales']}) == 2
assert all(sale['total'] == 100 and sale['totalCost'] == 60 and sale['grossProfit'] == 40 for sale in result['sales'])
assert len(result['sale_items']) == 2 and all(item['qty'] == 1 for item in result['sale_items'])
assert len(result['products']) == 1 and result['products'][0]['quantity'] == 3
assert len(result['stock_movements']) == 2
assert len(result['audit_logs']) == 2
assert result['integrity'] == 'ok' and not result['foreign_key_violations']
result['status'] = 'passed'
print(json.dumps(result, ensure_ascii=False, indent=2))
