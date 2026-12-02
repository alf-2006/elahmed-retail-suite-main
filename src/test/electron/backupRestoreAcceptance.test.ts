import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false } }));
import { restoreDatabaseFromFile } from '../../../electron/db';

const schema = `CREATE TABLE customers(id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE sales(id TEXT PRIMARY KEY, customerId TEXT REFERENCES customers(id), total REAL NOT NULL);`;
let dir: string;
let live: Database.Database;
let sourcePath: string;
function snapshot(db: Database.Database) {
  return { customers: db.prepare('SELECT * FROM customers ORDER BY id').all(), sales: db.prepare('SELECT * FROM sales ORDER BY id').all() };
}
function writeSource(sql = schema) {
  const source = new Database(sourcePath);
  source.exec(sql);
  return source;
}
function expectSafe(before: ReturnType<typeof snapshot>, foreignKeys = 1) {
  expect(snapshot(live)).toEqual(before);
  expect(live.pragma('foreign_keys', { simple: true })).toBe(foreignKeys);
  expect(live.inTransaction).toBe(false);
  expect((live.pragma('database_list') as Array<{ name: string }>).map(row => row.name)).not.toContain('restored');
}
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'retail-backup-qa-'));
  sourcePath = path.join(dir, 'source.sqlite');
  live = new Database(path.join(dir, 'live.sqlite'));
  live.pragma('journal_mode = WAL');
  live.pragma('foreign_keys = ON');
  live.exec(schema);
  live.exec("INSERT INTO customers VALUES ('old-c','قديم'); INSERT INTO sales VALUES ('old-s','old-c',100)");
});
afterEach(() => { live.close(); fs.rmSync(dir, { recursive: true, force: true }); });

describe('SQLite backup acceptance on the actual restore function', () => {
  it('restores a healthy database and matches every row exactly', () => {
    const source = writeSource();
    source.exec("INSERT INTO customers VALUES ('new-c','جديد'); INSERT INTO sales VALUES ('new-s','new-c',250)");
    const expected = snapshot(source); source.close();
    restoreDatabaseFromFile(live, sourcePath);
    expectSafe(expected);
    expect(live.pragma('integrity_check', { simple: true })).toBe('ok');
  });
  it('rejects a corrupt file without changing rows or connection state', () => {
    const before = snapshot(live);
    fs.writeFileSync(sourcePath, 'not a database');
    expect(() => restoreDatabaseFromFile(live, sourcePath)).toThrow();
    expectSafe(before);
  });
  it('rejects a truncated SQLite file with a valid header and restores foreign keys', () => {
    const before = snapshot(live); const source = writeSource(); source.close();
    const bytes = fs.readFileSync(sourcePath); fs.writeFileSync(sourcePath, bytes.subarray(0, 100));
    expect(() => restoreDatabaseFromFile(live, sourcePath)).toThrow();
    expectSafe(before);
  });
  it('rejects a partial database with a missing table rather than merging stale rows', () => {
    const before = snapshot(live); const source = writeSource('CREATE TABLE customers(id TEXT PRIMARY KEY, name TEXT NOT NULL)');
    source.exec("INSERT INTO customers VALUES ('new-c','جديد')"); source.close();
    expect(() => restoreDatabaseFromFile(live, sourcePath)).toThrow();
    expectSafe(before);
  });
  it('rejects a missing column before deleting any data', () => {
    const before = snapshot(live);
    const source = writeSource('CREATE TABLE customers(id TEXT PRIMARY KEY, name TEXT); CREATE TABLE sales(id TEXT PRIMARY KEY, customerId TEXT)');
    source.close();
    expect(() => restoreDatabaseFromFile(live, sourcePath)).toThrow(); expectSafe(before);
  });
  it('rolls back earlier table writes when an INSERT fails in the second table', () => {
    const before = snapshot(live); const source = writeSource();
    source.exec("INSERT INTO customers VALUES ('new-c','جديد'); INSERT INTO sales VALUES ('new-s','new-c',250)"); source.close();
    live.exec("CREATE TRIGGER qa_fail BEFORE INSERT ON sales WHEN NEW.id='new-s' BEGIN SELECT RAISE(ABORT,'QA mid-restore fault'); END");
    expect(() => restoreDatabaseFromFile(live, sourcePath)).toThrow('QA mid-restore fault');
    expectSafe(before);
    live.exec('DROP TRIGGER qa_fail');
    restoreDatabaseFromFile(live, sourcePath);
    expect(snapshot(live).sales).toEqual([{ id: 'new-s', customerId: 'new-c', total: 250 }]);
  });
  it('rejects orphan relationships and preserves the caller foreign key mode', () => {
    const before = snapshot(live); const source = writeSource(); source.pragma('foreign_keys=OFF');
    source.exec("INSERT INTO sales VALUES ('bad-s','missing',1)"); source.close();
    live.pragma('foreign_keys=OFF');
    expect(() => restoreDatabaseFromFile(live, sourcePath)).toThrow(); expectSafe(before, 0);
  });
});
