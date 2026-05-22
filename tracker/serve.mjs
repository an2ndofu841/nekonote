#!/usr/bin/env node
/**
 * tracker/test.html と tracker/dist/* をローカルで配信するだけの簡易サーバ。
 *
 *   node serve.mjs            # http://localhost:5173/test.html
 *
 * - 標準 Node モジュールのみ使用（追加依存なし）
 * - CORS をフルオープンにして、別オリジンの worker dev (8787) からの応答もブロックしない
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 5173;

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
    let p = decodeURIComponent(url.pathname);
    if (p === '/' || p === '') p = '/test.html';
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT)) {
      res.statusCode = 403;
      return res.end('forbidden');
    }
    const st = await stat(file).catch(() => null);
    if (!st || !st.isFile()) {
      res.statusCode = 404;
      return res.end('not found');
    }
    const buf = await readFile(file);
    res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.end(buf);
  } catch (err) {
    res.statusCode = 500;
    res.end(String(err));
  }
});

server.listen(PORT, () => {
  console.log(`[tracker] serving on  http://localhost:${PORT}/test.html`);
});
