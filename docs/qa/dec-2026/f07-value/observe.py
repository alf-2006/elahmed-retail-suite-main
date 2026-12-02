#!/usr/bin/env python3
"""Adapted accepted observer. Read-only selected synthetic ledger; never auth or secrets."""
import json, sqlite3, sys
from pathlib import Path
root=Path('/home/ubuntu/retail-dec/f07-value-runtime').resolve()
p=Path(sys.argv[1]).resolve()
assert p.is_relative_to(root) and p.name=='retail_dev.sqlite'
c=sqlite3.connect(p.as_uri()+'?mode=ro',uri=True); c.row_factory=sqlite3.Row
queries={
'sales':'SELECT id,invoiceNumber,total,paymentMethod,status FROM sales ORDER BY invoiceNumber LIMIT 40',
'items':'SELECT saleId,productId,qty,price FROM sale_items ORDER BY saleId LIMIT 40',
'products':'SELECT id,name,quantity,salePrice FROM products ORDER BY salePrice DESC LIMIT 10',
'stock':'SELECT productId,quantityChange,previousQuantity,newQuantity,referenceId FROM stock_movements ORDER BY id LIMIT 40',
'audit':'SELECT action,entityId FROM audit_logs WHERE action="sale_completed" ORDER BY id LIMIT 40',
'drawer':'SELECT walletId,type,amount,relatedId FROM safe_transactions ORDER BY id LIMIT 40',
'drawer_balance':"SELECT walletId,SUM(CASE WHEN type IN ('deposit','transfer_in') THEN amount WHEN type IN ('withdrawal','transfer_out') THEN -amount ELSE 0 END) AS balance FROM safe_transactions GROUP BY walletId LIMIT 10",
'counter_settings':"SELECT key,value FROM settings WHERE key IN ('gx_invoice_counter_sales','invoice_counter','gx_invoice_counter') LIMIT 10"}
r={'readonly':True}
for k,q in queries.items(): r[k]=[dict(x) for x in c.execute(q)]
r['integrity']=c.execute('PRAGMA integrity_check').fetchone()[0]
r['foreign_key_violations']=[list(x) for x in c.execute('PRAGMA foreign_key_check')]
c.close(); print(json.dumps(r,ensure_ascii=False,indent=2))
