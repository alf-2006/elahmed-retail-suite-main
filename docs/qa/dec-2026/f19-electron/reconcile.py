#!/usr/bin/env python3
"""Independently recheck published selected ledgers; no access to live DB required."""
import json
from decimal import Decimal
from pathlib import Path
QA=Path(__file__).resolve().parent
RUN='run3'
identity=json.loads((QA/'source-identity.json').read_text())
summary={
    'schema':'f19-actual-electron-acceptance-v1',
    'scope':'Actual Linux Electron 33.4.11, unpackaged, native SQLite ABI 130; isolated synthetic UI stores; no Windows/package/physical-print claim',
    'currency':'EGP',
    'paymentTotal':180,'normalTendered':200,'expectedChange':int(Decimal('200')-Decimal('180')),
    'cashChangeCap':100000,
    'overCapTendered':str(Decimal('180')+Decimal('100000')+Decimal('0.01')),
    'initialProductQuantity':2,'costPerUnit':100,'salePrice':180,
    'attemptNotes':[
        'run1 for each build passed four rejection checks and completed one normal sale, but the QA driver queried Playwright ElectronApplication.process() after close, which is unavailable after disposal; neither run1 was treated as completed restart acceptance.',
        'Candidate run1 normal native Print dialog was cancelled by ordinary external Escape on its private Xvfb. Driver now starts OS Escape from an independent Node timer to avoid renderer/modal waits. Printing is never stubbed.',
        'Candidate run2 passed rejection and normal sale checks, closed/restarted the entire process and matched the selected SQLite ledger. A transient React stock-row replacement detached the QA element during screenshot capture; the attempt stopped and is not counted as complete. Crops now use visible bounding geometry without holding an element screenshot handle.',
        'run1/run2 profiles and incomplete evidence remain private. Published acceptance uses independent new run3 profiles; no existing profile was reset, repaired, reused or edited.'
    ],
    'runs':{}
}
for mode in ('candidate','baseline'):
    data=json.loads((QA/f'{mode}-{RUN}-reconciliation.json').read_text())
    assert data['status']=='passed'
    events=data['events']
    def event(stage):
        selected=[e for e in events if e['stage']==stage]
        assert len(selected)==1,stage
        return selected[0]
    before=event('before-invalid-inputs')['ledger']
    assert not before['sales'] and not before['items'] and not before['drawer']
    assert before['products'][0]['quantity']==2 and before['batches'][0]['remainingQty']==2
    blocked=[]
    for label in ('huge-9-digits','huge-12-digits','cap-plus-one-cent','underpayment'):
        row=event(label+'-blocked')
        assert row['confirmDisabled'] and not row['successVisible'] and row['ordinaryEnterKeyTested']
        assert row['printFrameCount']==0 and row['newFrameAttachments']==0 and row['newElectronWindows']==0
        assert row['nativeWindowsBefore']==row['nativeWindowsAfter']
        assert row['counterBefore']['value'] is None and row['counterAfter']['value'] is None
        assert event(label+'-readonly')['ledger']==before
        blocked.append({'input':row['inputValue'],'warning':row['warning'],'confirmDisabled':True,'ordinaryEnterDidNotConfirmOrPrint':True,'selectedLedgerAndCounterUnchanged':True})
    normal=event('normal-sale-live')['ledger']
    assert len(normal['sales'])==len(normal['items'])==len(normal['stock'])==len(normal['drawer'])==len(normal['audit'])==1
    sale=normal['sales'][0];item=normal['items'][0];movement=normal['stock'][0];drawer=normal['drawer'][0];batch=normal['batches'][0]
    assert sale['invoiceNumber']=='ACC-000001' and sale['total']==180 and sale['totalCost']==100 and sale['grossProfit']==80
    assert sale['paymentMethod']=='cash' and item['saleId']==sale['id'] and item['qty']==1 and item['cost']==100 and item['price']==180
    assert movement['referenceId']==sale['id'] and movement['quantityChange']==-1 and movement['previousQuantity']==2 and movement['newQuantity']==1
    assert drawer['relatedId']==sale['id'] and drawer['amount']==180 and drawer['type']=='deposit' and drawer['subType']=='sale_cash'
    assert normal['drawer_balance'][0]['balance']==180 and normal['products'][0]['quantity']==1 and batch['remainingQty']==1
    allocation=json.loads(item['batches']);assert len(allocation)==1 and allocation[0]['batchId']==batch['id'] and allocation[0]['qtyFromBatch']==1
    assert normal['audit'][0]['action']=='sale_completed' and normal['audit'][0]['entityId']==sale['id']
    assert normal['integrity']=='ok' and not normal['foreign_key_violations']
    for stage in ('before-close','after-whole-process-exit','after-full-restart','after-restart-ui-readback','final-closed'):
        assert event(stage)['ledger']==normal,stage
    launch=[e for e in events if e['stage']=='launch'];closed=[e for e in events if e['stage']=='whole-process-closed']
    assert len(launch)==len(closed)==2 and len({e['pid'] for e in launch})==2
    assert {e['pid'] for e in launch}=={e['pid'] for e in closed}
    assert all(not e['packaged'] and e['abi']=='130' for e in launch)
    assert event('before-restart-history')['counter']['value']==event('after-restart-history')['counter']['value']=='1'
    summary['runs'][mode]={
        'commit':identity['builds'][mode]['commit'],'status':'passed','startedAt':data['startedAt'],'finishedAt':data['finishedAt'],
        'blockedInputs':blocked,'normalReceipt':{'invoiceNumber':sale['invoiceNumber'],'saleId':sale['id'],'total':sale['total'],'cost':sale['totalCost'],'grossProfit':sale['grossProfit'],'itemCount':1,'itemQuantity':1},
        'drawer':{'transactionId':drawer['id'],'walletId':drawer['walletId'],'amount':180,'linkedSaleId':drawer['relatedId'],'derivedBalance':180,'rawWalletBalance':normal['wallets'][0]['balance']},
        'stock':{'productId':normal['products'][0]['id'],'initial':2,'final':1,'linkedSaleMovements':1},
        'fifo':{'batchId':batch['id'],'initialRemaining':2,'finalRemaining':1,'linkedItemAllocations':1},
        'saleCompletedAuditEntries':1,'counterBeforeBlockedInputs':None,'counterAfterSaleAndRestart':'1',
        'distinctMainProcessPids':[e['pid'] for e in launch],'allMainProcessesExited':True,
        'fiveRepeatedSelectedLedgerReadsIdenticalToLiveSale':True,'integrity':'ok','foreignKeyViolations':0,
        'normalNativeWindowsObserved':event('normal-confirmed')['nativePrintWindows'],
        'uiEvidenceFiles':sorted(p.name for p in QA.glob(f'{mode}-{RUN}-*.png')),
        'checks':data['checks']
    }
summary['conclusion']='Both exact integrated candidate and freshly rebuilt actual c633427 baseline pass this ordinary-UI scenario. The baseline already rejects these large tender values; this is not evidence of a new candidate-only UI guard or historical incident reproduction.'
(QA/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({mode:{'status':data['status'],'receipt':data['normalReceipt'],'mainProcessPids':data['distinctMainProcessPids']} for mode,data in summary['runs'].items()},ensure_ascii=False,indent=2))
