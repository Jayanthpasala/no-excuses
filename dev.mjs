// Local preview. Reads the key from .env here, or from the folder above.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { POST } from './api/talk.js';

for (const path of ['.env', '../.env']) if (!process.env.SARVAM_API_KEY && existsSync(path)) process.loadEnvFile(path);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/api/talk' && req.method === 'POST') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const answer = await POST(new Request(url, { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }));
    res.writeHead(answer.status, { 'content-type': 'application/json' });
    return res.end(await answer.text());
  }
  // Test bench only: keeps body points (numbers, no picture) in a folder outside this repo.
  if (url.pathname === '/save-points' && req.method === 'POST' && req.headers.origin === `http://${req.headers.host}`) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) if ((size += chunk.length) < 4e7) chunks.push(chunk);
    await mkdir('../recordings', { recursive: true });
    await writeFile(`../recordings/${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}.json`, Buffer.concat(chunks));
    return res.writeHead(204).end();
  }
  const path = normalize(url.pathname === '/' ? '/index.html' : url.pathname);
  try {
    const file = await readFile(join('public', path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(file);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(3000, '127.0.0.1', () => console.log('http://localhost:3000'));
