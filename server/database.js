import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
let local, initialized;
export async function execute(sql, args = []) {
  if (process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN) {
    const url = process.env.TURSO_DATABASE_URL.replace(/^libsql:/, 'https:').replace(/\/$/, '') + '/v2/pipeline';
    const values = args.map(v => v === null ? { type: 'null' } : typeof v === 'number' ? { type: 'integer', value: String(v) } : { type: 'text', value: String(v) });
    const response = await fetch(url, {
      method: 'POST', headers: { Authorization: 'Bearer ' + process.env.TURSO_AUTH_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ type: 'execute', stmt: { sql, args: values, want_rows: true } }, { type: 'close' }] }),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('Database request failed');
    const result = (await response.json()).results[0];
    if (result.type !== 'ok') throw new Error('Database query failed');
    return result.response.result.rows.map(row => row.map(cell => cell.type === 'integer' ? Number(cell.value) : cell.value));
  }
  if (process.env.VERCEL) throw new Error('Turso configuration is required on Vercel');
  if (!local) {
    const { DatabaseSync } = await import('node:sqlite');
    mkdirSync(resolve('.data'), { recursive: true });
    local = new DatabaseSync(resolve('.data/focuswell.sqlite'));
    local.exec('PRAGMA journal_mode = WAL');
  }
  const statement = local.prepare(sql);
  if (/^\s*(SELECT|.*RETURNING)/i.test(sql)) return statement.all(...args).map(row => Object.values(row));
  statement.run(...args);
  return [];
}
export function initialize() {
  if (!initialized) initialized = (async () => {
    for (const sql of [
      'CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS account_workspaces (account_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS auth_limits (key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS legacy_claim (id INTEGER PRIMARY KEY, account_id TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL, payload TEXT NOT NULL)'
    ]) await execute(sql);
  })().catch(error => { initialized = null; throw error; });
  return initialized;
}
export async function readWorkspace(id) {
  const rows = await execute('SELECT revision, payload FROM account_workspaces WHERE account_id = ?', [id]);
  if (!rows.length) throw new Error('Workspace missing');
  return { revision: rows[0][0], state: JSON.parse(rows[0][1]) };
}
export async function writeWorkspace(id, revision, payload) {
  const rows = await execute('UPDATE account_workspaces SET payload = ?, revision = revision + 1 WHERE account_id = ? AND revision = ? RETURNING revision', [payload, id, revision]);
  return rows.length ? rows[0][0] : null;
}
