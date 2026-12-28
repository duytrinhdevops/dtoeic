import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
};

function sendText(res, status, text, extraHeaders = {}) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function isInside(root, target) {
  return target === root || target.startsWith(`${root}${path.sep}`);
}

export async function handleRequest(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    return;
  }

  const rawUrl = req.url || '/';
  const queryIndex = rawUrl.indexOf('?');
  const rawPath = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
  const absoluteForm = /^https?:\/\//i.test(rawPath);
  if ((!absoluteForm && !rawPath.startsWith('/')) || rawPath.startsWith('//')) {
    sendText(res, 404, 'Not Found');
    return;
  }
  let decodedRawPath;
  try {
    const pathOnly = absoluteForm ? rawPath.replace(/^https?:\/\/[^/]*/i, '') || '/' : rawPath;
    decodedRawPath = decodeURIComponent(pathOnly);
  } catch {
    sendText(res, 404, 'Not Found');
    return;
  }
  if (
    decodedRawPath.includes('\0') ||
    decodedRawPath.includes('\\') ||
    decodedRawPath.split('/').some((segment) => segment.startsWith('.'))
  ) {
    sendText(res, 404, 'Not Found');
    return;
  }

  let pathname;
  try {
    const url = new URL(rawUrl, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendText(res, 404, 'Not Found');
    return;
  }

  if (pathname.includes('\0') || pathname.includes('\\')) {
    sendText(res, 404, 'Not Found');
    return;
  }

  const segments = pathname.split('/').filter(Boolean);
  if (segments.some((segment) => segment.startsWith('.'))) {
    sendText(res, 404, 'Not Found');
    return;
  }

  const relativePath = pathname === '/' ? '/index.html' : pathname;
  const candidate = path.resolve(ROOT, `.${relativePath}`);
  if (!isInside(ROOT, candidate) || candidate === ROOT) {
    sendText(res, 404, 'Not Found');
    return;
  }

  let realRoot;
  let realFile;
  try {
    realRoot = await fs.realpath(ROOT);
    realFile = await fs.realpath(candidate);
  } catch {
    sendText(res, 404, 'Not Found');
    return;
  }

  if (!isInside(realRoot, realFile)) {
    sendText(res, 404, 'Not Found');
    return;
  }

  const realRelative = path.relative(realRoot, realFile);
  if (realRelative.split(path.sep).some((segment) => segment.startsWith('.'))) {
    sendText(res, 404, 'Not Found');
    return;
  }

  let stat;
  try {
    stat = await fs.stat(realFile);
  } catch {
    sendText(res, 404, 'Not Found');
    return;
  }
  if (!stat.isFile()) {
    sendText(res, 404, 'Not Found');
    return;
  }

  const contentType = MIME[path.extname(realFile).toLowerCase()] || 'application/octet-stream';
  try {
    const body = await fs.readFile(realFile);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') res.end();
    else res.end(body);
  } catch {
    sendText(res, 404, 'Not Found');
  }
}

export function createServer() {
  return http.createServer((req, res) => {
    handleRequest(req, res).catch(() => {
      if (!res.headersSent) sendText(res, 500, 'Internal Server Error');
      else res.end();
    });
  });
}

const entry = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (entry && pathToFileURL(entry).href === import.meta.url) {
  const port = Number.parseInt(process.env.PORT || '5173', 10) || 5173;
  const server = createServer();
  server.listen(port, () => {
    console.log(`DTOEIC đang chạy tại http://localhost:${port}`);
  });
}
