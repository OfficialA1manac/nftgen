// Small HTTP helpers: routing, body parsing, static files, SSE.
//
// The server has no framework dependency on purpose - it serves one operator on
// localhost, and node:http covers that with room to spare.

import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export function mimeFor(path) {
  return MIME[extname(path).toLowerCase()] ?? 'application/octet-stream';
}

export function json(res, body, status = 200) {
  const payload = JSON.stringify(body, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  res.end(payload);
}

export function fail(res, status, message) {
  json(res, { error: message }, status);
}

export function send(res, buffer, type, { cache = 'no-store', status = 200 } = {}) {
  res.writeHead(status, {
    'content-type': type,
    'content-length': buffer.length,
    'cache-control': cache,
  });
  res.end(buffer);
}

/** Read and JSON-parse a request body, with a size ceiling. */
export async function readJson(req, limit = 2_000_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Request body too large.');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (err) {
    throw new Error(`Invalid JSON body: ${err.message}`);
  }
}

/**
 * Serve a file from `root`, refusing anything that escapes it.
 * Returns false when there is nothing to serve, so the caller can fall through.
 */
export async function serveStatic(res, root, urlPath, { cache = 'no-store' } = {}) {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  const target = join(root, clean);
  if (!target.startsWith(root + sep) && target !== root) return false;

  try {
    const info = await stat(target);
    if (!info.isFile()) return false;
    send(res, await readFile(target), mimeFor(target), { cache });
    return true;
  } catch {
    return false;
  }
}

/** Open a server-sent-events stream and return a `push` function. */
export function openStream(req, res) {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });
  res.write(': open\n\n');

  // Proxies and browsers drop an idle event stream; a comment every 20s keeps
  // a long render alive without inventing fake progress events.
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 20_000);
  const close = () => {
    clearInterval(heartbeat);
    res.end();
  };
  req.on('close', () => clearInterval(heartbeat));

  return {
    push(event) {
      if (res.writableEnded) return;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    },
    close,
  };
}

/**
 * A route table keyed by "METHOD /path", with `:param` segments.
 * Matching is linear, which is the right trade at this table size.
 */
export function createRouter() {
  const routes = [];

  const add = (method, pattern, handler) => {
    const parts = pattern.split('/').filter(Boolean);
    routes.push({ method, parts, handler });
  };

  return {
    get: (p, h) => add('GET', p, h),
    post: (p, h) => add('POST', p, h),
    put: (p, h) => add('PUT', p, h),
    delete: (p, h) => add('DELETE', p, h),

    match(method, pathname) {
      const segments = pathname.split('/').filter(Boolean);
      for (const route of routes) {
        if (route.method !== method) continue;

        const wildcard = route.parts.at(-1) === '*';
        if (!wildcard && route.parts.length !== segments.length) continue;
        if (wildcard && segments.length < route.parts.length - 1) continue;

        const params = {};
        let ok = true;
        for (const [i, part] of route.parts.entries()) {
          if (part === '*') {
            params.rest = segments.slice(i).join('/');
            break;
          }
          if (part.startsWith(':')) { params[part.slice(1)] = decodeURIComponent(segments[i]); continue; }
          if (part !== segments[i]) { ok = false; break; }
        }
        if (ok) return { handler: route.handler, params };
      }
      return null;
    },
  };
}
