import { createHmac, timingSafeEqual } from 'node:crypto';
import { freshState, validState } from '../src/core.js';
import { initialize, readWorkspace, writeWorkspace } from './database.js';
function equal(a, b) {
  const hash = v => createHmac('sha256', 'compare').update(String(v)).digest();
  return timingSafeEqual(hash(a), hash(b));
}
function sign(value, secret) { return createHmac('sha256', secret).update(value).digest('base64url'); }
function authorized(req, secret) {
  const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('focuswell_session='))?.slice('focuswell_session='.length);
  if (!token) return false;
  const [expiry, signature] = token.split('.');
  return !!signature && Number(expiry) > Date.now() && equal(signature, sign(expiry, secret));
}
function send(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}
async function body(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new Error('Expected JSON');
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 4000000) throw new Error('Request too large');
  }
  return JSON.parse(raw);
}
export async function handle(req, res, route) {
  try {
    const hosted = !!process.env.VERCEL;
    const password = process.env.WORKSPACE_PASSWORD || (hosted ? '' : 'focuswell-local');
    const secret = process.env.SESSION_SECRET || (hosted ? '' : 'local-development-session-secret');
    if (!password || secret.length < 32) throw new Error('Authentication is not configured');
    if (req.method !== 'GET' && (!req.headers.origin || new URL(req.headers.origin).host !== req.headers.host)) return send(res, 403, { error: 'Invalid origin' });
    if (route === 'session') {
      if (req.method === 'POST') {
        const input = await body(req);
        if (typeof input.password !== 'string' || !equal(input.password, password)) return send(res, 401, { error: 'Incorrect password' });
        const expiry = String(Date.now() + 7 * 86400000);
        res.setHeader('Set-Cookie', 'focuswell_session=' + expiry + '.' + sign(expiry, secret) + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800' + (hosted ? '; Secure' : ''));
        return send(res, 200, { ok: true });
      }
      if (req.method === 'DELETE') {
        res.setHeader('Set-Cookie', 'focuswell_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' + (hosted ? '; Secure' : ''));
        return send(res, 200, { ok: true });
      }
      return send(res, 405, { error: 'Method not allowed' });
    }
    if (!authorized(req, secret)) return send(res, 401, { error: 'Sign in to your workspace' });
    await initialize(JSON.stringify({ ...freshState(), items: [] }));
    if (req.method === 'GET') return send(res, 200, await readWorkspace());
    if (req.method === 'PUT') {
      const input = await body(req);
      const items = input.state?.items;
      const id = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
      if (!Number.isSafeInteger(input.revision) || !validState(input.state) || !Array.isArray(items) || items.length > 5000 ||
        !items.every(i => i && id(i.id) && typeof i.title === 'string' && i.title.length <= 120 &&
          typeof i.notes === 'string' && i.notes.length <= 12000 && ['New', 'In progress', 'Done'].includes(i.status) &&
          (i.parentId === null || (id(i.parentId) && items.some(p => p.id === i.parentId && p.parentId === null)))) ||
        new Set(items.map(i => i.id)).size !== items.length) return send(res, 400, { error: 'Invalid workspace' });
      const revision = await writeWorkspace(input.revision, JSON.stringify(input.state));
      if (revision === null) return send(res, 409, { error: 'Workspace changed in another tab', ...(await readWorkspace()) });
      return send(res, 200, { revision });
    }
    return send(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    console.error('Focuswell API error:', error.message);
    return send(res, 500, { error: 'Workspace service unavailable. Check server configuration.' });
  }
}
