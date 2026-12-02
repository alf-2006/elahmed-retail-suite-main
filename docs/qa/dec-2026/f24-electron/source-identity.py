#!/usr/bin/env python3
"""Verify private exact-commit runtime source and immutable compiled artifact fingerprints."""
import hashlib, io, json, subprocess, tarfile, sys
from pathlib import Path
from datetime import datetime, timezone
QA=Path(__file__).resolve().parent
REPO=Path('/home/ubuntu/retail-dec/f24-pr')
ROOT=Path('/home/ubuntu/retail-dec/f24-desktop-runtime')
DEPS=Path('/home/ubuntu/retail-dec/desktop-work/app/node_modules')
def sha(b): return hashlib.sha256(b).hexdigest()
def git(*args): return subprocess.check_output(['git','-C',str(REPO),*args])
mode=sys.argv[1]
assert mode in ('before','after')
commit=git('rev-parse','3ba95a1' if mode=='before' else 'aa49a3ae8b43c6468032193c4e916aff11576b9c').decode().strip()
app=Path('/home/ubuntu/retail-dec/f19-desktop-runtime/app-candidate') if mode=='before' else ROOT/'app-after'
manifest={}
with tarfile.open(fileobj=io.BytesIO(git('archive',commit))) as tar:
 for entry in tar.getmembers():
  if not entry.isfile(): continue
  expected=tar.extractfile(entry).read()
  actual=(app/entry.name).read_bytes()
  assert actual==expected,f'{mode} differs: {entry.name}'
  manifest[entry.name]=sha(actual)
for directory in ('src','electron','public'):
 actual={str(p.relative_to(app)) for p in (app/directory).rglob('*') if p.is_file()}
 expected={p for p in manifest if p.startswith(directory+'/')}
 assert actual==expected,f'{mode} extra/missing files in {directory}'
artifacts={str(p.relative_to(app)):sha(p.read_bytes()) for directory in ('dist','dist-electron') for p in sorted((app/directory).rglob('*')) if p.is_file()}
assert 'dist-electron/main.js' in artifacts
if mode=='before':
 original=json.loads(Path('/home/ubuntu/retail-dec/f19-pr/docs/qa/dec-2026/f19-electron/source-identity.json').read_text())['builds']['candidate']
 assert artifacts==original['compiledArtifacts'],'Existing baseline compiled artifacts changed since original exact-build attestation'
for directory in ('src','electron','public'):
 if mode=='before':
  # F19 e90d40a adds QA/test records only. Verify identical deployed application source.
  diff=git('diff','--name-only','3ba95a1','e90d40a','--',directory).decode().splitlines()
  assert all(p.startswith('src/test/') for p in diff),diff
result={'verifiedAt':datetime.now(timezone.utc).isoformat(),'mode':mode,'commit':commit,'invariantReference':git('rev-parse','e90d40a').decode().strip() if mode=='before' else None,'appPath':str(app),'allCommittedRegularFilesMatch':True,'committedRegularFileCount':len(manifest),'noExtraSrcElectronPublic':True,'committedFilesManifestSha256':sha(json.dumps(manifest,sort_keys=True).encode()),'compiledArtifacts':artifacts,'sourceTreeIds':{directory:git('rev-parse',f'{commit}:{directory}').decode().strip() for directory in ('src','electron','public')},'dependencies':{name:json.loads((DEPS/name/'package.json').read_text())['version'] for name in ('electron','better-sqlite3','vite','@playwright/test')},'nativeBetterSqlite3Sha256':sha((DEPS/'better-sqlite3/build/Release/better_sqlite3.node').read_bytes()),'dependencyDirectory':str(DEPS),'beforeOriginalArtifactAttestationMatched':mode=='before','rawProfilesDatabasesCredentialsIncluded':False}
(QA/(mode+'-source-identity.json')).write_text(json.dumps(result,indent=2)+'\n')
print(mode,commit,len(manifest),'committed files match;',len(artifacts),'compiled artifacts verified')
