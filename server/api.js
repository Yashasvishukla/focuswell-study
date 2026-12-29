import { createHmac, timingSafeEqual, randomBytes, randomUUID, scrypt as derive } from 'node:crypto';
import { promisify } from 'node:util';
import { freshState, validState, importBackup } from '../src/core.js';
import { initialize, execute, readWorkspace, writeWorkspace } from './database.js';
const scrypt = promisify(derive);
function sign(value, secret) { return createHmac('sha256', secret).update(value).digest('base64url'); }
function equal(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}
async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + (await scrypt(password, salt, 64)).toString('hex');
}
async function verifyPassword(password, stored) {
  const salt = stored?.split(':')[0] || '00000000000000000000000000000000';
  return equal(await passwordHash(password, salt), stored || '');
}
function accountId(req, secret) {
  const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('focuswell_session='))?.slice('focuswell_session='.length);
  const [id, expiry, signature] = (token || '').split('.');
  if (!id || !expiry || !signature || !/^[a-f0-9-]{36}$/.test(id) || Number(expiry) <= Date.now() || !Number.isFinite(Number(expiry))) return null;
  return equal(signature, sign(id + '.' + expiry, secret)) ? id : null;
}
function cookie(res, value, hosted, maxAge) {
  res.setHeader('Set-Cookie', 'focuswell_session=' + value + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + maxAge + (hosted ? '; Secure' : ''));
}
function send(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}
async function body(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new Error('Expected JSON');
  if (req.body && typeof req.body === 'object') {
    if (JSON.stringify(req.body).length > 4000000) throw new Error('Request too large');
    return req.body;
  }
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 4000000) throw new Error('Request too large');
  }
  return JSON.parse(raw);
}
async function allowedAttempt(req, secret) {
  const ip = process.env.VERCEL ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : req.socket.remoteAddress;
  const key = sign('rate:' + ip, secret), now = Date.now(), window = 15 * 60000;
  const rows = await execute(
    'INSERT INTO auth_limits (key, window_start, attempts) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET attempts = CASE WHEN window_start <= ? THEN 1 ELSE attempts + 1 END, window_start = CASE WHEN window_start <= ? THEN excluded.window_start ELSE window_start END RETURNING attempts',
    [key, now, now - window, now - window]);
  return rows[0][0] <= 30;
}
function validItems(items) {
  const id = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
  return Array.isArray(items) && items.length <= 5000 && items.every(i => i && id(i.id) &&
    typeof i.title === 'string' && i.title.length <= 120 && typeof i.notes === 'string' && i.notes.length <= 12000 &&
    ['New', 'In progress', 'Done'].includes(i.status) &&
    (i.parentId === null || (id(i.parentId) && items.some(p => p.id === i.parentId && p.parentId === null)))) &&
    new Set(items.map(i => i.id)).size === items.length;
}
export async function handle(req, res, route) {
  try {
    const hosted = !!process.env.VERCEL;
    const secret = process.env.SESSION_SECRET || (hosted ? '' : 'local-development-session-secret');
    const missing = [];
    if (secret.length < 32) missing.push('SESSION_SECRET (at least 32 characters)');
    if (hosted && !process.env.TURSO_DATABASE_URL) missing.push('TURSO_DATABASE_URL');
    if (hosted && !process.env.TURSO_AUTH_TOKEN) missing.push('TURSO_AUTH_TOKEN');
    if (missing.length) return send(res, 503, {
      code: 'CONFIGURATION_REQUIRED',
      error: 'Deployment setup is incomplete. Configure ' + missing.join(', ') + ' in Vercel and redeploy.'
    });
    if (req.method !== 'GET' && (!req.headers.origin || new URL(req.headers.origin).host !== req.headers.host)) return send(res, 403, { error: 'Invalid origin' });
    try {
      await initialize();
    } catch (error) {
      console.error('Focuswell database initialization failed:', error.message);
      return send(res, 503, { code: 'DATABASE_UNAVAILABLE', error: 'The database connection is unavailable. Check the Turso URL, token and database write access in Vercel.' });
    }
    if (route === 'session') {
      if (req.method === 'DELETE') {
        cookie(res, '', hosted, 0);
        return send(res, 200, { ok: true });
      }
      if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
      if (!await allowedAttempt(req, secret)) return send(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
      const input = await body(req);
      const email = String(input.email || '').trim().toLowerCase();
      const password = input.password;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        typeof password !== 'string' || password.length < 12 || password.length > 128)
        return send(res, 400, { error: 'Enter a valid email and a password of 12 to 128 characters.' });
      let id;
      if (input.action === 'signup') {
        id = randomUUID();
        const hash = await passwordHash(password);
        const rows = await execute('INSERT OR IGNORE INTO accounts (id, email, password_hash) VALUES (?, ?, ?) RETURNING id', [id, email, hash]);
        if (!rows.length) return send(res, 409, { error: 'An account with this email already exists.' });
        await execute('INSERT OR IGNORE INTO account_workspaces (account_id, revision, payload) VALUES (?, 0, ?)', [id, JSON.stringify(freshState())]);
      } else if (input.action === 'login') {
        const rows = await execute('SELECT id, password_hash FROM accounts WHERE email = ?', [email]);
        if (!await verifyPassword(password, rows[0]?.[1])) return send(res, 401, { error: 'Incorrect email or password.' });
        id = rows[0][0];
        await execute('INSERT OR IGNORE INTO account_workspaces (account_id, revision, payload) VALUES (?, 0, ?)', [id, JSON.stringify(freshState())]);
      } else return send(res, 400, { error: 'Invalid action' });
      const value = id + '.' + String(Date.now() + 7 * 86400000);
      cookie(res, value + '.' + sign(value, secret), hosted, 604800);
      return send(res, 200, { ok: true, accountId: id });
    }
    const id = accountId(req, secret);
    if (!id) return send(res, 401, { error: 'Sign in to your account' });
    if (req.method === 'GET') return send(res, 200, { ...(await readWorkspace(id)), accountId: id });
    if (req.method === 'POST') {
      const input = await body(req);
      if (input.accountId !== id) return send(res, 401, { error: 'Account session changed' });
      const legacyPassword = process.env.WORKSPACE_PASSWORD || (hosted ? '' : 'focuswell-local');
      if (input.action !== 'claim-legacy' || !legacyPassword || typeof input.password !== 'string' ||
        !await allowedAttempt(req, secret) || !equal(input.password, legacyPassword))
        return send(res, 403, { error: 'Shared workspace password is incorrect or unavailable.' });
      const legacy = await execute('SELECT payload FROM workspace WHERE id = 1');
      if (!legacy.length) return send(res, 404, { error: 'No shared workspace found.' });
      if ((await readWorkspace(id)).revision !== 0) return send(res, 409, { error: 'Import requires an empty account workspace.' });
      const restored = importBackup(JSON.parse(legacy[0][0]));
      restored.items ||= [];
      await execute('INSERT OR IGNORE INTO legacy_claim (id, account_id) VALUES (1, ?)', [id]);
      const claim = await execute('SELECT account_id FROM legacy_claim WHERE id = 1');
      if (claim[0][0] !== id) return send(res, 409, { error: 'Shared workspace was already imported.' });
      const revision = await writeWorkspace(id, 0, JSON.stringify(restored));
      if (revision === null) return send(res, 409, { error: 'Import requires an empty account workspace.' });
      return send(res, 200, await readWorkspace(id));
    }
    if (req.method === 'PUT') {
      const input = await body(req);
      if (input.accountId !== id) return send(res, 401, { error: 'Account session changed' });
      if (!Number.isSafeInteger(input.revision) || !validState(input.state) || !validItems(input.state.items)) return send(res, 400, { error: 'Invalid workspace' });
      const revision = await writeWorkspace(id, input.revision, JSON.stringify(input.state));
      if (revision === null) return send(res, 409, { error: 'Workspace changed in another tab', ...(await readWorkspace(id)) });
      return send(res, 200, { revision });
    }
    return send(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    console.error('Focuswell API error:', error.message);
    return send(res, 500, { error: 'Workspace service unavailable. Check server configuration.' });
  }
}
