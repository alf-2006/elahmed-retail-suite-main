// Run with Electron (not Node): electron scripts/qa-backup-electron.cjs <compiled-db.cjs> <evidence-dir>
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const crypto = require('node:crypto');
const compiled = path.resolve(process.argv.at(-2));
const out = path.resolve(process.argv.at(-1));
const localRequire = createRequire(compiled);
const Database = localRequire('better-sqlite3');
const { initializeDatabase, restoreDatabaseFromFile } = localRequire(compiled);
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'retail-electron-backup-qa-'));
app.setPath('userData', userData);
fs.mkdirSync(out, { recursive: true });
const originalLog = console.log;
console.log = () => {}; // initializeDatabase logs the entire schema in development mode.
function snapshot(db) {
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
  return Object.fromEntries(names.map(({ name }) => [name, db.prepare(`SELECT * FROM "${name.replace(/"/g, '""')}" ORDER BY rowid`).all()]));
}
function hash(value) { return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex'); }
app.whenReady().then(async () => {
  const db = initializeDatabase();
  const results = [];
  const full = path.join(out, 'healthy.sqlite');
  try {
    db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES (?,?)').run('qa-backup-marker', 'healthy');
    const expected = snapshot(db);
    await db.backup(full);
    db.prepare('UPDATE settings SET value=? WHERE key=?').run('old-state', 'qa-backup-marker');
    restoreDatabaseFromFile(db, full);
    assert.deepEqual(snapshot(db), expected);
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
    results.push({ case: 'healthy-full-schema-exact-match', success: true, tables: Object.keys(expected).length, sha256: hash(expected) });

    function rejectCase(name, source, expectedError) {
      const before = snapshot(db); const fk = db.pragma('foreign_keys', { simple: true });
      assert.throws(() => restoreDatabaseFromFile(db, source), expectedError);
      assert.deepEqual(snapshot(db), before);
      assert.equal(db.pragma('foreign_keys', { simple: true }), fk);
      assert.equal(db.inTransaction, false);
      assert.equal(db.pragma('database_list').some(row => row.name === 'restored'), false);
      results.push({ case: name, success: true, beforeSha256: hash(before), afterSha256: hash(snapshot(db)) });
    }
    const corrupt = path.join(out, 'corrupt.sqlite'); fs.writeFileSync(corrupt, 'QA corrupt SQLite');
    rejectCase('corrupt-refused-unchanged', corrupt);
    const truncated = path.join(out, 'truncated.sqlite'); fs.writeFileSync(truncated, fs.readFileSync(full).subarray(0, 100));
    rejectCase('valid-header-truncated-refused-unchanged', truncated);
    const partial = path.join(out, 'partial.sqlite'); fs.copyFileSync(full, partial);
    const incomplete = new Database(partial); incomplete.pragma('foreign_keys=OFF'); incomplete.exec('DROP TABLE sales'); incomplete.close();
    rejectCase('partial-missing-table-refused-unchanged', partial);

    db.prepare('UPDATE settings SET value=? WHERE key=?').run('previous-state', 'qa-backup-marker');
    db.exec("CREATE TRIGGER qa_mid_restore BEFORE INSERT ON customers BEGIN SELECT RAISE(ABORT,'QA Electron mid restore'); END");
    // Populate a customer in the source so the fault occurs after settings and earlier table writes.
    const faultSource = path.join(out, 'fault-source.sqlite'); fs.copyFileSync(full, faultSource);
    const source = new Database(faultSource);
    const columns = source.prepare('PRAGMA table_info(customers)').all();
    const row = { id: 'qa-customer', name: 'عميل اختبار', phone: '01000000000', createdAt: '2026-12-02T00:00:00Z' };
    const used = columns.filter(col => row[col.name] !== undefined);
    source.prepare(`INSERT INTO customers(${used.map(col => col.name).join(',')}) VALUES (${used.map(() => '?').join(',')})`).run(...used.map(col => row[col.name]));
    source.close();
    rejectCase('mid-restore-trigger-full-rollback', faultSource, /QA Electron mid restore/);
    db.exec('DROP TRIGGER qa_mid_restore');
    restoreDatabaseFromFile(db, faultSource);
    results.push({ case: 'retry-after-rollback', success: true });
    fs.writeFileSync(path.join(out, 'electron-results.json'), JSON.stringify({ electron: process.versions.electron, node: process.versions.node, modules: process.versions.modules, userData, results }, null, 2) + '\n');
    originalLog(JSON.stringify(results));
  } catch (error) {
    fs.writeFileSync(path.join(out, 'electron-error.txt'), error.stack + '\n');
    console.error(error); process.exitCode = 1;
  } finally {
    db.close(); fs.rmSync(userData, { recursive: true, force: true }); app.quit();
  }
});
