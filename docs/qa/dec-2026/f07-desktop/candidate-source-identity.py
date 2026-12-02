#!/usr/bin/env python3
"""Verify the private candidate against its immutable commit; export hashes, not auth/runtime data."""
import hashlib
import io
import json
import subprocess
import tarfile
from datetime import datetime, timezone
from pathlib import Path

QA = Path(__file__).resolve().parent
REPO = QA.parents[3]
RUNTIME = Path('/home/ubuntu/retail-dec/f07-desktop-runtime')
APP = RUNTIME / 'candidate/app'
COMMIT = 'c633427a45970c1e53ab4eab83961d2b6bc85c50'
MARKER = Path('/home/ubuntu/retail-dec/f07-source-ready')

def sha(data):
    return hashlib.sha256(data).hexdigest()

def git(*args):
    return subprocess.check_output(['git', '-C', str(REPO), *args])

assert git('rev-parse', 'HEAD').decode().strip() == COMMIT
archive = git('archive', COMMIT)
inputs = {}
with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
    for member in tar.getmembers():
        if not member.isfile():
            continue
        expected = tar.extractfile(member).read()
        actual = (APP / member.name).read_bytes()
        assert actual == expected, f'Private app differs from committed source: {member.name}'
        inputs[member.name] = sha(actual)
for source_dir in ('src', 'electron', 'public'):
    actual_names = {str(p.relative_to(APP)) for p in (APP / source_dir).rglob('*') if p.is_file()}
    expected_names = {p for p in inputs if p.startswith(source_dir + '/')}
    assert actual_names == expected_names, f'Extra/missing private files in {source_dir}'
marker_matches = {}
for line in MARKER.read_text().splitlines():
    parts = line.split()
    if len(parts) == 2 and len(parts[0]) == 64 and parts[1].startswith(str(REPO) + '/'):
        relative = str(Path(parts[1]).relative_to(REPO))
        assert inputs[relative] == parts[0], f'Ready marker mismatch: {relative}'
        marker_matches[relative] = parts[0]
outputs = {str(p.relative_to(APP)): sha(p.read_bytes()) for directory in ('dist', 'dist-electron')
           for p in sorted((APP / directory).rglob('*')) if p.is_file()}
assert 'dist-electron/main.js' in outputs and 'dist-electron/preload.js' in outputs
packages = {}
for name in ('electron', 'better-sqlite3', 'vite', '@playwright/test'):
    packages[name] = json.loads((RUNTIME / 'node_modules' / name / 'package.json').read_text())['version']
native = RUNTIME / 'node_modules/better-sqlite3/build/Release/better_sqlite3.node'
result = {
    'verified_at': datetime.now(timezone.utc).isoformat(),
    'commit': COMMIT,
    'commit_subject': git('show', '-s', '--format=%s', COMMIT).decode().strip(),
    'source_export': 'git archive exact immutable commit; src/electron/public and old dist outputs removed before export/build',
    'all_committed_regular_files_match_private_app': True,
    'verified_committed_regular_file_count': len(inputs),
    'no_extra_files_in_src_electron_public': True,
    'source_trees': {name: git('rev-parse', f'{COMMIT}:{name}').decode().strip() for name in ('src', 'electron', 'public')},
    'ready_marker_sha256': sha(MARKER.read_bytes()),
    'ready_marker_production_and_test_source_matches': marker_matches,
    'build_command': 'node /home/ubuntu/retail-dec/f07-desktop-runtime/node_modules/vite/bin/vite.js build --mode electron',
    'build_cwd': '/home/ubuntu/retail-dec/f07-desktop-runtime/candidate/app',
    'build_log_sha256': sha((RUNTIME / 'candidate/build.private.log').read_bytes()),
    'packages': packages,
    'native_better_sqlite3_sha256': sha(native.read_bytes()),
    'committed_app_file_sha256': inputs,
    'built_output_sha256': outputs,
    'credential_profile_database_or_raw_log_content_included': False,
}
(QA / 'evidence/final-candidate-source-identity.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps({k: v for k, v in result.items() if k not in ('committed_app_file_sha256', 'built_output_sha256')}, indent=2))
