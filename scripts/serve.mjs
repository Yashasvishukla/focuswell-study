import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { handle } from '../server/api.js';
const root = resolve(process.argv.includes('--dist') ? 'dist' : '.');
const port = Number(process.env.PORT || 3000);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const vendors = { '/vendor/marked.esm.js': 'node_modules/marked/lib/marked.esm.js', '/vendor/purify.es.mjs': 'node_modules/dompurify/dist/purify.es.mjs' };
createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/api/workspace' || pathname === '/api/session') {
      await handle(req, res, pathname.split('/').pop());
      return;
    }
    if (pathname !== '/' && pathname !== '/index.html' && !pathname.startsWith('/src/') && !vendors[pathname] && !['/icon.svg', '/manifest.webmanifest'].includes(pathname)) throw new Error('Not found');
    const publicAsset = !process.argv.includes('--dist') && ['/icon.svg', '/manifest.webmanifest'].includes(pathname);
    const path = vendors[pathname] && !process.argv.includes('--dist') ? resolve(root, vendors[pathname]) :
      resolve(root, (publicAsset ? './public' : '.') + (pathname === '/' ? '/index.html' : pathname));
    if (!path.startsWith(root + sep) || !types[extname(path)]) throw new Error('Not found');
    const body = await readFile(path);
    res.writeHead(200, { 'Content-Type': types[extname(path)], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log('Focuswell running at http://localhost:' + port));
