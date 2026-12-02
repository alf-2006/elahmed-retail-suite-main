#!/usr/bin/env python3
"""Check published synthetic observations; never opens a browser or mutates business data."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
fingerprint = json.loads((ROOT / 'source-fingerprint.json').read_text())
count = 0
for label in ('contemporary', 'candidate'):
    source = fingerprint['builds'][label]
    observations = sorted((ROOT / label).glob('*.json'))
    assert len(observations) == 3, (label, 'expected exactly three fresh scenarios')
    for file in observations:
        data = json.loads(file.read_text())
        assert data['status'] == 'passed', file
        assert data['sourceCommit'] == source['commit'], file
        due = data['scenario']['due']
        before, after = data['before'], data['after']
        assert before['invoiceCounter'] == '7'
        assert before['sales'] == [] and before['ledger'] == []
        assert before['stock'] == [{'quantity': 2}]
        assert before['batches'] == [{'remainingQty': 2}]
        assert before['movements'] == before['completedAudits'] == 0
        assert before['cartLines'] == 1
        if not data['scenario']['boundary']:
            assert len(data['blocked']) == 6
            assert {'999999999', '999999999999'} <= {b['tender'] for b in data['blocked']}
            for blocked in data['blocked']:
                assert blocked['exactInput'] == blocked['tender']
                assert blocked['confirmDisabled'] and blocked['buttonAndEnterUnchanged']
                assert blocked['business'] == before
                assert blocked['print'] == {'frames': 0, 'beforePrint': 0}
                if float(blocked['tender']) > due + 100000:
                    assert 'الفكة أكبر' in blocked['warning']
                    assert 'الفكة / الباقي' not in blocked['paymentText']
            assert 'لا توجد فواتير' in data['reopenedAfterBlocked']['sales']
            assert '2 من أصل 2' in data['reopenedAfterBlocked']['batch']
        assert after['invoiceCounter'] == '8'
        assert after['sales'] == [{'invoiceNumber': 'ACC-000008', 'total': due, 'paymentMethod': 'cash'}]
        assert len(after['ledger']) == 1 and after['ledger'][0]['amount'] == due
        assert after['stock'] == [{'quantity': 1}]
        assert after['batches'] == [{'remainingQty': 1}]
        assert after['movements'] == after['completedAudits'] == 1
        assert after['cartLines'] == 0
        assert data['acceptedPrint'] == {'frames': 1, 'beforePrint': 1}
        assert 'Sale ACC-000008' in data['reopenedAfterSale']['drawer']
        assert '1 من أصل 2' in data['reopenedAfterSale']['batch']
        assert set(data['blockedExternalHosts']) <= {'fonts.googleapis.com'}
        assert any('/POS-' in asset for asset in data['servedJavaScript'])
        for asset, captured in data['servedJavaScript'].items():
            assert captured['matchesBuiltDisk'] is True
            assert captured['sha256'] == source['distFiles'][asset.lstrip('/')]
        count += 1
repo = ROOT.parents[3]
for name, expected in fingerprint['harnessSha256'].items():
    assert hashlib.sha256((repo / name).read_bytes()).hexdigest() == expected, name
print(f'{count} synthetic compiled-Web scenarios verified; hashes match recorded source and served assets.')
