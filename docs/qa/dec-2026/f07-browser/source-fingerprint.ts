import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Test/config/doc changes are intentionally excluded from the app fingerprint.
export function sourceFingerprint(root: string) {
  const files = execFileSync('git', ['-C', root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', 'src', 'public', 'package.json', 'package-lock.json', 'vite.config.mts', 'postcss.config.js', 'tailwind.config.ts'], { encoding: 'utf8' }).split('\0').filter(Boolean).sort();
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(file + '\0');
    hash.update(createHash('sha256').update(readFileSync(join(root, file))).digest('hex') + '\n');
  }
  return { commit: execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), appTreeSha256: hash.digest('hex'), trackedAppFileCount: files.length };
}
