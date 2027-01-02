const express = require('express');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = path.resolve(__dirname);

const BLOCKED_PATHS = new Set(['/server.js', '/package.json', '/package-lock.json', '/bun.lock']);
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml'
};
const COMPRESSIBLE_EXTS = new Set(['.html', '.json', '.css', '.js', '.svg']);
const cache = new Map();

app.disable('x-powered-by');

function getCompressedEntry(filePath, mtimeMs, encoding) {
  const key = `${filePath}|${mtimeMs}|${encoding}`;
  if (cache.has(key)) return cache.get(key);
  if (cache.size > 200) cache.clear();
  const raw = fs.readFileSync(filePath);
  const buf = encoding === 'br'
    ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
    : encoding === 'gzip'
      ? zlib.gzipSync(raw, { level: 6 })
      : raw;
  cache.set(key, buf);
  return buf;
}

function sendOptimizedFile(req, res, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
  } catch (e) {
    return false;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const rel = path.relative(ROOT_DIR, filePath);

  if (rel.startsWith('fonts' + path.sep)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (rel.startsWith('assets' + path.sep)) {
    res.setHeader('Cache-Control', 'public, max-age=604800');
  } else if (rel.startsWith('locales' + path.sep)) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
  }

  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Content-Type', mime);

  if (req.headers['if-none-match'] === etag) {
    res.status(304).end();
    return true;
  }

  let encoding = 'identity';
  if (COMPRESSIBLE_EXTS.has(ext)) {
    res.setHeader('Vary', 'Accept-Encoding');
    const accept = String(req.headers['accept-encoding'] || '');
    if (/\bbr\b/.test(accept)) encoding = 'br';
    else if (/\bgzip\b/.test(accept)) encoding = 'gzip';
  }

  const body = getCompressedEntry(filePath, stat.mtimeMs, encoding);
  if (encoding !== 'identity') {
    res.setHeader('Content-Encoding', encoding);
  }
  res.setHeader('Content-Length', body.length);
  if (req.method === 'HEAD') {
    res.status(200).end();
  } else {
    res.status(200).send(body);
  }
  return true;
}

app.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).end();
  }

  let reqPath;
  try {
    reqPath = decodeURIComponent(req.path);
  } catch (e) {
    return res.status(400).end();
  }

  if (BLOCKED_PATHS.has(reqPath) || reqPath.split('/').some(seg => seg.startsWith('.'))) {
    return res.status(404).end();
  }

  const reqRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(ROOT_DIR, reqRel);
  if (resolved !== ROOT_DIR && !resolved.startsWith(ROOT_DIR + path.sep)) {
    return res.status(403).end();
  }

  if (sendOptimizedFile(req, res, resolved)) {
    return;
  }

  if (reqPath.startsWith('/assets/') || reqPath.startsWith('/locales/') || reqPath.startsWith('/fonts/')) {
    return res.status(404).end();
  }

  sendOptimizedFile(req, res, path.join(ROOT_DIR, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
