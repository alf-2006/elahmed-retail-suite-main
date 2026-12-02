#!/usr/bin/env python3
import hashlib, json, subprocess
from pathlib import Path
R = Path('/home/ubuntu/retail-dec/f07-desktop-runtime')
files = ['electron/main.ts','electron/db.ts','electron/preload.ts','electron/ipcHandlers.ts','electron/migration.ts','electron/installmentsDb.ts','electron/repairHandlers.ts','electron/shiftSummary.ts','src/components/pos/CheckoutSidebar.tsx','src/services/saleService.ts','src/lib/electronDataBridge.ts','src/lib/localStorageHelper.ts','src/lib/invoiceNumbering.ts','src/data/walletsData.ts','src/pages/POS.tsx','src/pages/Sales.tsx','src/pages/ComputersInventory.tsx','src/repositories/saleRepository.ts','vite.config.mts','package.json','package-lock.json']
sha = lambda b: hashlib.sha256(b).hexdigest()
result = {'revisions': {'base':'132cacaf9798341b5632b40df75e19ac4903e0f0','candidate':'5353e78d24a51aae8f98056bc295feeb232ad0a7'}, 'files': []}
for f in files:
 a,b = [(R/n/'app'/f).read_bytes() for n in ['base','candidate']]
 result['files'].append({'path': f,'base_sha256': sha(a),'candidate_sha256': sha(b),'identical': a == b})
branches = []
for n in ['base','candidate']:
 t = (R/n/'app/src/repositories/saleRepository.ts').read_text()
 start = t.index('export function saveSale(')
 end = t.index('\n  // ',start)
 branches.append(t[start:end])
result['saveSale_electron_branch'] = {'identical': branches[0] == branches[1], 'base_sha256':sha(branches[0].encode()),'candidate_sha256':sha(branches[1].encode())}
result['private_native_module_sha256'] = sha((R/'node_modules/better-sqlite3/build/Release/better_sqlite3.node').read_bytes())
result['prior_native_module_sha256'] = sha(Path('/home/ubuntu/retail-dec/desktop-work/app/node_modules/better-sqlite3/build/Release/better_sqlite3.node').read_bytes())
for n in ['base','candidate']:
 result[n+'_build'] = {f:sha((R/n/'app'/f).read_bytes()) for f in ['dist-electron/main.js','dist-electron/preload.js']}
print(json.dumps(result, indent=2))
