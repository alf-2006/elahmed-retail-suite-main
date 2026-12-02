#!/usr/bin/env python3
"""Verify every committed regular file against the private exact-commit app."""
import hashlib, io, json, subprocess, tarfile
from pathlib import Path
from datetime import datetime, timezone
QA=Path(__file__).resolve().parent
REPO=QA.parents[3]
ROOT=Path('/home/ubuntu/retail-dec/f19-desktop-runtime')
DEPS=Path('/home/ubuntu/retail-dec/desktop-work/app/node_modules')
COMMITS={'candidate':'3ba95a1b34a2f79f35271857cb921de3ffb3c42b','baseline':'c633427a45970c1e53ab4eab83961d2b6bc85c50'}
def sha(b): return hashlib.sha256(b).hexdigest()
def git(*args): return subprocess.check_output(['git','-C',str(REPO),*args])
results={}
for mode,commit in COMMITS.items():
    app=ROOT/('app-'+mode)
    assert (app/'dist-electron/main.js').is_file()
    manifest={}
    with tarfile.open(fileobj=io.BytesIO(git('archive',commit))) as tar:
        for entry in tar.getmembers():
            if not entry.isfile(): continue
            expected=tar.extractfile(entry).read()
            actual=(app/entry.name).read_bytes()
            assert actual==expected, f'{mode} differs: {entry.name}'
            manifest[entry.name]=sha(actual)
    for directory in ('src','electron','public'):
        actual={str(p.relative_to(app)) for p in (app/directory).rglob('*') if p.is_file()}
        expected={p for p in manifest if p.startswith(directory+'/')}
        assert actual==expected, f'{mode} extra/missing files in {directory}'
    artifacts={str(p.relative_to(app)):sha(p.read_bytes()) for directory in ('dist','dist-electron') for p in sorted((app/directory).rglob('*')) if p.is_file()}
    results[mode]={
        'commit':commit,'commitSubject':git('show','-s','--format=%s',commit).decode().strip(),
        'sourceExport':'git archive exact immutable commit into new private app directory; ordinary Vite Electron-mode build; existing real native dependencies symlinked',
        'allCommittedRegularFilesMatch':True,'committedRegularFileCount':len(manifest),'noExtraFilesInSrcElectronPublic':True,
        'committedFilesManifestSha256':sha(json.dumps(manifest,sort_keys=True).encode()),
        'sourceTreeIds':{directory:git('rev-parse',f'{commit}:{directory}').decode().strip() for directory in ('src','electron','public')},
        'keySourceSha256':{p:manifest[p] for p in ('src/components/pos/PaymentStep.tsx','src/components/pos/CheckoutSidebar.tsx','src/domain/cashChange.ts','src/services/saleService.ts','src/repositories/saleRepository.ts','electron/ipcHandlers.ts')},
        'buildCommand':'node node_modules/vite/bin/vite.js build --mode electron','buildCwd':str(app),
        'privateBuildLogSha256':sha((ROOT/f'build-{mode}.private.log').read_bytes()),
        'compiledArtifacts':artifacts,
    }
result={'verifiedAt':datetime.now(timezone.utc).isoformat(),'builds':results,
        'dependencies':{name:json.loads((DEPS/name/'package.json').read_text())['version'] for name in ('electron','better-sqlite3','vite','@playwright/test')},
        'nativeBetterSqlite3Sha256':sha((DEPS/'better-sqlite3/build/Release/better_sqlite3.node').read_bytes()),
        'dependencyDirectory':str(DEPS),'rawLogsProfilesDatabasesCredentialsIncluded':False}
(QA/'source-identity.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({mode:{k:v for k,v in data.items() if k not in ('compiledArtifacts','keySourceSha256')} for mode,data in results.items()},indent=2))
