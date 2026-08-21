// NaAnime studio server.
//
//   npm run dev            then open http://localhost:4600
//
// Binds to localhost only: the API can spend gas and sign transactions, so it
// is not something to expose on a network interface without thinking about it.

import '@naanime/core/env';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRouter, serveStatic, fail, json } from './http.js';
import { mountApi } from './api.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(HERE, '..', 'public');

const PORT = Number(process.env.PORT ?? 4600);
const HOST = process.env.HOST ?? '127.0.0.1';

const router = createRouter();
mountApi(router);

router.get('/api/health', (req, res) => json(res, {
  ok: true,
  node: process.version,
  wallet: Boolean(process.env.PRIVATE_KEY || process.env.DEPLOYER_KEY),
  pinata: Boolean(process.env.PINATA_JWT),
  uptime: Math.round(process.uptime()),
}));

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  req.query = Object.fromEntries(url.searchParams);

  try {
    const route = router.match(req.method, url.pathname);
    if (route) return await route.handler(req, res, route.params);

    if (req.method === 'GET') {
      const path = url.pathname === '/' ? '/index.html' : url.pathname;
      if (await serveStatic(res, PUBLIC_DIR, path)) return;
      // Unknown non-API path: hand back the app shell so deep links work.
      if (!url.pathname.startsWith('/api/') && await serveStatic(res, PUBLIC_DIR, '/index.html')) return;
    }

    fail(res, 404, `No route for ${req.method} ${url.pathname}`);
  } catch (err) {
    console.error(`${req.method} ${url.pathname} failed:`, err);
    if (!res.headersSent) fail(res, 500, err.message);
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  NaAnime studio  ->  http://${HOST}:${PORT}\n`);
  if (!process.env.PRIVATE_KEY && !process.env.DEPLOYER_KEY) {
    console.log('  No PRIVATE_KEY set - generation works, chain actions will ask for one.\n');
  }
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    // Renders hold worker threads; do not wait forever for a clean close.
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
