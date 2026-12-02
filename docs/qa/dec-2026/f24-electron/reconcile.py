#!/usr/bin/env python3
"""Reconcile selected published UI evidence against external read-only SQLite snapshots."""
import json
from pathlib import Path
QA=Path(__file__).resolve().parent
summary={'scope':'Actual Linux unpackaged Electron 33/native SQLite; UI-only business writes; no packaged Windows claim','beforeCommit':'3ba95a1b34a2f79f35271857cb921de3ffb3c42b','beforeInvariantReference':'e90d40a','afterCommit':'aa49a3ae8b43c6468032193c4e916aff11576b9c','paidAndWriteoff':{},'zeroCostVersusAbsentBatch':{},'overall':'REPORTING CHECKS PASS; STOCK-LINKED FIFO CONSISTENCY FAILS ON BOTH BEFORE AND AFTER'}
def load(mode,run):
 d=json.loads((QA/f'{mode}-{run}-reconciliation.json').read_text())
 assert d['status'] in ('passed','completed-with-findings'),d
 events={e['stage']:e for e in d['events']}
 return d,events
for mode in ('before','after'):
 d,e=load(mode,'run2')
 clean=e['clean-startup-readonly']['ledger']
 assert not clean['products'] and not clean['batches'] and not clean['damaged']
 paid=e['paid-inventory-readonly']['ledger'];p=paid['products'][0];b=paid['batches'][0]
 assert len(paid['products'])==len(paid['batches'])==1
 assert p['quantity']==b['remainingQty']==2 and p['newCostPrice']==b['costPrice']==25000
 assert b['productId']==p['id'] and b['remainingQty']*b['costPrice']==50000
 assert not paid['damaged']
 post=e['after-writeoff-live']['ledger'];damage=post['damaged'][0];movement=post['stock'][0]
 assert len(post['damaged'])==len(post['stock'])==1
 assert damage['productId']==p['id'] and damage['quantity']==2 and damage['costPrice']==25000 and damage['estimatedLoss']==50000
 assert post['products'][0]['quantity']==0
 assert movement['productId']==p['id'] and movement['quantityChange']==-2 and movement['previousQuantity']==2 and movement['newQuantity']==0
 assert post['batches']==paid['batches'],'Finding must document unchanged remaining FIFO'
 assert post['batches'][0]['remainingQty']==2
 assert not post['sales'] and not post['drawer']
 for stage in ('before-whole-process-close','after-whole-process-exit','after-full-restart','after-restarted-ui-readback','final-closed'):
  assert e[stage]['ledger']==post,stage
 assert post['integrity']=='ok' and not post['foreign_key_violations']
 reports={}
 for stage,inv,loss in [('clean-startup-zero',0,0),('paid-stock-no-writeoff',50000,0),('writeoff-in-all-period',0,50000),('writeoff-outside-today-period',0,0),('after-restart-all-period',0,50000),('after-restart-today-period',0,0)]:
  v=e[stage];assert (v['actualInventory'],v['actualLoss'])==(inv,loss),v
  reports[stage]={'inventory':v['actualInventory'],'writeoffLoss':v['actualLoss'],'period':v['period']}
 assert len(d['findings'])==1 and d['findings'][0]['code']=='LINKED_WRITEOFF_FIFO_NOT_CONSUMED'
 launches=[x for x in d['events'] if x['stage']=='launch'];assert len(launches)==2 and launches[0]['pid']!=launches[1]['pid']
 assert all(not x['packaged'] and x['abi']=='130' for x in launches)
 summary['paidAndWriteoff'][mode]={'status':'completed-with-finding','reports':reports,'persistedDamage':damage,'productQuantityAfterWriteoff':0,'fifoRemainingQuantityAfterWriteoff':2,'fifoRemainingValueAfterWriteoff':50000,'stockMovement':movement,'differentWholeProcessPids':[x['pid'] for x in launches],'restartSelectedLedgerStable':True,'integrity':'ok','finding':d['findings'][0]}
 d,e=load(mode,'zero1')
 original=e['genuine-zero-cost-opening-batch']['ledger'];zero=e['positive-catalog-cost-zero-cost-batch']['ledger']
 assert original['products'][0]['newCostPrice']==0 and original['batches'][0]['costPrice']==0 and original['batches'][0]['remainingQty']==2
 assert zero['products'][0]['newCostPrice']==25000 and zero['batches']==original['batches']
 absent=e['no-batch-positive-catalog']['ledger'];ap=next(p for p in absent['products'] if p['name']=='Synthetic F24 Absent Batch')
 assert ap['quantity']==2 and ap['newCostPrice']==25000 and not [b for b in absent['batches'] if b['productId']==ap['id']]
 for stage in ('zero-branch-after-process-exit','zero-branch-after-full-restart','zero-branch-final-closed'):
  assert e[stage]['ledger']==absent
 expected=(50000,100000) if mode=='before' else (0,50000)
 assert e['zero-batch-positive-catalog']['actualInventory']==expected[0]
 assert e['absent-batch-fallback-plus-free-batch']['actualInventory']==expected[1]
 assert e['zero-branch-restarted-total']['actualInventory']==expected[1]
 summary['zeroCostVersusAbsentBatch'][mode]={'status':d['status'],'genuineZeroCostBatch':{'quantity':2,'batchUnitCost':0,'editedCatalogUnitCost':25000,'expectedValue':0,'reportValue':expected[0]},'absentBatch':{'quantity':2,'catalogCost':25000,'batchCount':0,'expectedFallbackValue':50000},'combinedReportValue':expected[1],'expectedCombinedValue':50000,'wholeProcessRestartStable':True}
summary['branchSpecificDemonstration']='Actual zero-cost batches with positive catalog cost are wrongly valued at 50,000 before and correctly at zero after. No-batch fallback still contributes 50,000 after. Paid inventory and writeoff KPI/date behavior already worked before; FIFO mismatch is pre-existing and persists after.'
(QA/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(summary,ensure_ascii=False,indent=2))
