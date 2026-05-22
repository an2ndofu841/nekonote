#!/usr/bin/env node
/**
 * tracker のビルドスクリプト。
 *
 *   node build.mjs            # 1 回ビルド + サイズチェック
 *   node build.mjs --watch    # ファイル変更で自動再ビルド
 *   node build.mjs --check-only  # 既存 dist のサイズだけ表示
 *
 * 4KB（minified）を超えると非ゼロ終了でエラーにする。
 */
import { build, context } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, 'dist');
const out = join(dist, 'tracker.min.js');

const watch = process.argv.includes('--watch');
const checkOnly = process.argv.includes('--check-only');
const SIZE_BUDGET = 4 * 1024;

const opts = {
  entryPoints: [join(here, 'src/index.ts')],
  outfile: out,
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2022', 'chrome91', 'firefox90', 'safari15'],
  sourcemap: true,
  legalComments: 'none',
  treeShaking: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  drop: ['debugger'],
  // FormState の内部プロパティ（_ 末尾）を 1 文字に短縮する。
  //   外部 API（送信 JSON のキー、ホスト DOM プロパティ）は対象外。
  mangleProps: /_$/,
};

if (!existsSync(dist)) mkdirSync(dist, { recursive: true });

if (checkOnly) {
  printSize();
} else if (watch) {
  const ctx = await context(opts);
  await ctx.watch();
  console.log('[build] watching... (ctrl+c to quit)');
} else {
  await build(opts);
  printSize();
}

function printSize() {
  if (!existsSync(out)) {
    console.error('! dist/tracker.min.js not found');
    process.exit(1);
  }
  const buf = readFileSync(out);
  const gz = gzipSync(buf);
  const ok = buf.length <= SIZE_BUDGET;
  const fmt = (n) => `${n} bytes  (${(n / 1024).toFixed(2)} KB)`;
  console.log(`tracker.min.js : ${fmt(buf.length)}`);
  console.log(`     gzip     : ${fmt(gz.length)}`);
  console.log(`     budget   : ${fmt(SIZE_BUDGET)} ${ok ? '[OK]' : '[OVER]'}`);
  if (!ok) process.exit(1);
}
