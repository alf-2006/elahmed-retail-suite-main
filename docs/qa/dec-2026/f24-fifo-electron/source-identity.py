#!/usr/bin/env python3
"""Verify exported stable commit source and fingerprint genuine compiled/native runtime."""
import hashlib
import io
import json
import subprocess
import sys
import tarfile
from datetime import datetime, timezone
from pathlib import Path

QA = Path(__file__).resolve().parent
REPO = Path('/home/ubuntu/retail-dec/f24-pr')
ROOT = Path('/home/ubuntu/retail-dec/f24-fifo-electron-runtime')
DEPS = Path('/home/ubuntu/retail-dec/desktop-work/app/node_modules')
APP = ROOT / 'app-after'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def git(*args):
    return subprocess.check_output(['git', '-C', str(REPO), *args])

commit = git('rev-parse', sys.argv[1] + '^{commit}').decode().strip()
assert len(commit) == 40
manifest = {}
with tarfile.open(fileobj=io.BytesIO(git('archive', commit))) as archive:
    for entry in archive.getmembers():
        if not entry.isfile():
            continue
        expected = archive.extractfile(entry).read()
        actual = (APP / entry.name).read_bytes()
        assert actual == expected, 'Source differs: ' + entry.name
        manifest[entry.name] = sha(actual)
for directory in ('src', 'electron', 'public'):
    actual = {str(p.relative_to(APP)) for p in (APP / directory).rglob('*') if p.is_file()}
    expected = {p for p in manifest if p.startswith(directory + '/')}
    assert actual == expected, 'Extra/missing source: ' + directory
artifacts = {str(p.relative_to(APP)): sha(p.read_bytes())
             for directory in ('dist', 'dist-electron')
             for p in sorted((APP / directory).rglob('*')) if p.is_file()}
assert 'dist-electron/main.js' in artifacts
result = {
    'verifiedAt': datetime.now(timezone.utc).isoformat(), 'commit': commit,
    'appPath': str(APP), 'allCommittedRegularFilesMatch': True,
    'committedRegularFileCount': len(manifest), 'noExtraSrcElectronPublic': True,
    'committedFilesManifestSha256': sha(json.dumps(manifest, sort_keys=True).encode()),
    'compiledArtifacts': artifacts,
    'sourceTreeIds': {d: git('rev-parse', commit + ':' + d).decode().strip()
                      for d in ('src', 'electron', 'public')},
    'dependencies': {name: json.loads((DEPS / name / 'package.json').read_text())['version']
                     for name in ('electron', 'better-sqlite3', 'vite', '@playwright/test')},
    'nativeBetterSqlite3Sha256': sha((DEPS / 'better-sqlite3/build/Release/better_sqlite3.node').read_bytes()),
    'dependencyDirectory': str(DEPS), 'rawProfilesDatabasesCredentialsIncluded': False,
}
output = QA / 'after-source-identity.json'
if output.exists():
    previous = json.loads(output.read_text())
    assert previous['commit'] == commit, 'Do not overwrite another candidate identity'
    assert previous['compiledArtifacts'] == artifacts, 'Compiled artifacts changed during acceptance'
output.write_text(json.dumps(result, indent=2) + '\n')
print(commit, len(manifest), 'committed files match;', len(artifacts), 'compiled artifacts fingerprinted')
