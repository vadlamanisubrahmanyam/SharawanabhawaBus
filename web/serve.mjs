// Tiny static server for local testing: node serve.mjs [port]
import http from 'http'; import { readFileSync } from 'fs'; import { dirname, join } from 'path'; import { fileURLToPath } from 'url';
const dir = join(dirname(fileURLToPath(import.meta.url)), 'dist');
http.createServer((q, r) => { try { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); r.end(readFileSync(join(dir, 'index.html'))); } catch (e) { r.writeHead(500); r.end(String(e)); } }).listen(+process.argv[2] || 5178);
