import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sourcePath = join(
  process.cwd(),
  'resources_extracted/app_source/renderer/repair-parts-purchases.js',
);
const source = readFileSync(sourcePath, 'utf8');

describe('legacy repair-parts return callback contract', () => {
  it('connects the confirmation button to the function implemented and exported by the same file', () => {
    const buttonCall = source.match(/id="confirmReturnBtn" onclick="([^"]+)\(\)"/);

    expect(buttonCall?.[1]).toBe('executeRepairPartReturn');
    expect(source).not.toContain('id="confirmReturnBtn" onclick="executeAccessoryReturn()"');
    expect(source).toContain('async function executeRepairPartReturn()');
    expect(source).toContain('window.executeRepairPartReturn = executeRepairPartReturn;');
  });
});
