#!/usr/bin/env python3
"""Publish only QA sales/stock/drawer data, never profiles, auth or raw logs."""
import hashlib, json, shutil, sys
from pathlib import Path
ROOT = Path('/home/ubuntu/retail-dec/f07-desktop-runtime')
OUT = Path(__file__).resolve().parent / 'evidence'
label = sys.argv[1]
assert label in ('base','candidate')
p = ROOT / label
u = json.loads((p/'ui-evidence.json').read_text())
assert u['status'] == 'passed'
for launch in u['launches']:
 launch['userData'] = '<isolated synthetic profile>/user-data'
(OUT/label).mkdir(parents=True,exist_ok=True)
(OUT/label/'ui-evidence.json').write_text(json.dumps(u,ensure_ascii=False,indent=2)+'\n')
for f in p.glob('sqlite-*.json'):
 if 'attempt' not in f.name: shutil.copy2(f, OUT/label/f.name)
for f in (p/'ui').glob('*'):
 if f.suffix in ('.png','.txt') and not f.name.startswith(('failure','native-windows')):
  shutil.copy2(f,OUT/label/f.name)
snapshots = [(f.name,json.loads(f.read_text())) for f in sorted(p.glob('sqlite-*.json')) if 'attempt' not in f.name]
final = json.loads((p/'sqlite-second-reopen-after-13.json').read_text())
for name,data in snapshots:
 if len(data['sales']) == 13:
  for key in ('sales','sale_items','products','stock_movements','audit_logs','drawer_moves','drawer_balance'):
   assert data[key] == final[key], f'{key} changed across {name}'
for check in u['checks']:
 if check.get('count') == 13 and 'counter' in check:
  assert check['counter']['value'] == '13'
assert all(x['counter']['value'] == str(x['index']) for x in u['sales'])
stock_texts = [c['uiStockTable'] for c in u['checks'] if c.get('count') == 13 and 'uiStockTable' in c]
assert len(set(stock_texts)) == 1, 'Visible stock changed on repeat readback'
reconciled = []
for sale in final['sales']:
 ui = next(x for x in u['sales'] if x['invoiceNumber'] == sale['invoiceNumber'])
 items = [x for x in final['sale_items'] if x['saleId'] == sale['id']]
 moves = [x for x in final['stock_movements'] if x['referenceId'] == sale['id']]
 drawer = [x for x in final['drawer_moves'] if x['relatedId'] == sale['id']]
 assert len(items)==len(moves)==len(drawer)==1
 item,move,deposit = items[0],moves[0],drawer[0]
 assert ui['amount']==sale['total']==item['price']==deposit['amount']
 assert item['productId']==move['productId'] and item['qty']==1 and move['quantityChange']==-1
 assert sale['totalCost']==item['cost'] and sale['grossProfit']==sale['total']-sale['totalCost']
 assert move['newQuantity']==move['previousQuantity']-1
 assert deposit['subType']=='sale_cash' and deposit['type']=='deposit'
 for name,data in snapshots:
  if len(data['sales'])==13:
   assert next(x for x in data['sales'] if x['id']==sale['id']) == sale, 'Receipt changed on reopen'
 reconciled.append({'index':ui['index'],'invoiceNumber':sale['invoiceNumber'],'saleId':sale['id'],'ui_total':ui['amount'],'sqlite_total':sale['total'],'item':item,'stock':move,'drawer':deposit,'unchanged_across_final_readbacks':True})
for product in final['products']:
 chain = [x for x in final['stock_movements'] if x['productId']==product['id']]
 for a,b in zip(chain,chain[1:]): assert a['newQuantity']==b['previousQuantity']
 assert chain[-1]['newQuantity']==product['quantity']
summary={'label':label,'status':'passed','synthetic_only':True,'sequential_not_concurrent':True,'packaged':False,'database_branch':'retail_dev.sqlite','ui_sale_count':len(u['sales']),'durable_sale_count':len(final['sales']),'distinct_sale_ids':len({x['id'] for x in final['sales']}),'distinct_invoice_numbers':len({x['invoiceNumber'] for x in final['sales']}),'total':sum(x['total'] for x in final['sales']),'launch_after_sale':[x['afterSale'] for x in u['launches']],'counter':next(x['counter'] for x in u['checks'] if x['stage']=='second-reopen-after-13'),'sqlite_counter_keys':final['sqlite_counter_keys'],'drawer_balance':final['drawer_balance'],'raw_wallet_balance':final['wallets_raw'],'final_stock':final['products'],'reconciled_sales':reconciled,'snapshot_stages':[name for name,_ in snapshots],'integrity':final['integrity'],'foreign_key_violations':final['foreign_key_violations']}
(OUT/label/'reconciliation.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
manifest = {str(f.relative_to(OUT/label)):hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted((OUT/label).iterdir()) if f.is_file()}
(OUT/label/'sha256.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps({k:v for k,v in summary.items() if k not in ('reconciled_sales','raw_wallet_balance','final_stock')},indent=2))
