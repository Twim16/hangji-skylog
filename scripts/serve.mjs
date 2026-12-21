#!/usr/bin/env node
/*
 * SkyLog · zero-dependency local preview server
 *
 * Usage:
 *   node scripts/serve.mjs [--port 4173] [--host 127.0.0.1]
 *   PORT=4174 node scripts/serve.mjs
 *
 * Why this exists:
 *   The app is plain static HTML/CSS/JS and needs no build step, but browsers
 *   treat file:// differently for localStorage. This small Node server gives
 *   the project a reproducible, dependency-free local origin. It deliberately
 *   blocks local tooling/secrets directories that are not part of the site.
 */
import { createReadStream, promises as fs } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};
// Never serve local tooling, deployment state, or real environment files.
const BLOCKED = [
  /^\/tools(?:\/|$)/i,
  /^\/node_modules(?:\/|$)/i,
  /^\/\.git(?:\/|$)/i,
  /^\/deploy-state\.json$/i,
  /^\/\.env(?:\.|$)/i,
  /^\/preview\/_/i
];

function parseArgs(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      result[key] = true;
    } else {
      result[key] = next;
      i++;
    }
  }
  return result;
}

function resolvePort(value, fallback) {
  const port = Number(value == null ? fallback : value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('端口必须是 0–65535 的整数，当前为：' + String(value));
  }
  return port;
}

function sendText(res, status, message, extraHeaders) {
  const body = Buffer.from(String(message), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(extraHeaders || {})
  });
  res.end(body);
}

const args = parseArgs(process.argv.slice(2));
let port;
let host;
try {
  port = resolvePort(args.port, process.env.PORT || 4173);
  host = String(args.host || process.env.HOST || '127.0.0.1');
} catch (err) {
  console.error(err.message);
  process.exit(2);
}

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (err) {
    sendText(res, 400, 'Bad Request');
    return;
  }

  if (BLOCKED.some((pattern) => pattern.test(pathname))) {
    sendText(res, 404, 'Not Found');
    return;
  }

  if (pathname.endsWith('/')) pathname += 'index.html';
  let filePath = path.resolve(ROOT, '.' + pathname);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    sendText(res, 403, 'Forbidden');
    return;
  }

  try {
    let stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      if (!pathname.endsWith('/')) {
        res.writeHead(308, { Location: pathname + '/' });
        res.end();
        return;
      }
      filePath = path.join(filePath, 'index.html');
      stat = await fs.stat(filePath);
    }
    if (!stat.isFile()) {
      sendText(res, 404, 'Not Found');
      return;
    }
    const extension = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[extension] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) sendText(res, 500, 'Internal Server Error');
      else res.destroy();
    });
    stream.pipe(res);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
      sendText(res, 404, 'Not Found');
    } else {
      console.error('serve error:', err && err.message ? err.message : err);
      sendText(res, 500, 'Internal Server Error');
    }
  }
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error('端口 ' + port + ' 已被占用，请换一个端口：node scripts/serve.mjs --port 4174');
  } else {
    console.error('本地服务启动失败：' + (err && err.message ? err.message : err));
  }
  process.exitCode = 1;
});

server.listen(port, host, () => {
  const shownHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
  console.log('航迹 SkyLog 本地预览：http://' + shownHost + ':' + port + '/');
  console.log('静态目录：' + ROOT);
  console.log('按 Ctrl+C 停止；示例数据：http://' + shownHost + ':' + port + '/?demo=1');
});
