// Local preview on this computer: node dev.mjs
// Camera test on a phone in the same Wi-Fi: node dev.mjs phone   (https, needs the code in the link, no AI service, no key)
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as createSafeServer } from 'node:https';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize } from 'node:path';

const PHONE = process.argv[2] === 'phone';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };


// Test bench only: keeps body points (numbers, no picture) in a folder outside this repo.
async function savePoints(req, res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) { if ((size += chunk.length) > 4e7) return res.writeHead(413).end(); chunks.push(chunk); }
  await mkdir('../recordings', { recursive: true });
  await writeFile(`../recordings/${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}${PHONE ? '-phone' : ''}.json`, Buffer.concat(chunks));
  res.writeHead(204).end();
}
async function sendFile(url, res) {
  try {
    const path = normalize(url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)), file = await readFile(join('public', path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(file);
  } catch { res.writeHead(404).end('Not found'); }
}
const own = (req, scheme) => req.method === 'POST' && req.headers.origin === `${scheme}://${req.headers.host}`;

if (!PHONE) {
  for (const path of ['.env', '../.env']) if (!process.env.SARVAM_API_KEY && existsSync(path)) process.loadEnvFile(path);
  const { POST } = await import('./api/talk.js');
  createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === '/api/talk' && req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const answer = await POST(new Request(url, { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }));
      res.writeHead(answer.status, { 'content-type': 'application/json' });
      return res.end(await answer.text());
    }
    if (url.pathname === '/save-points' && own(req, 'http')) return savePoints(req, res);
    return sendFile(url, res);
  }).listen(3000, '127.0.0.1', () => console.log('http://localhost:3000'));
} else {
  // Phones open the camera only over https, so this makes its own certificate, kept outside this repo.
  const home = process.env.PHONE_HOST ?? Object.entries(networkInterfaces()).flatMap(([name, list]) => (/virtual|vethernet|wsl|vpn|tailscale|loopback/i.test(name) ? [] : list)).find((a) => a.family === 'IPv4' && !a.internal && /^(192\.168|10|172)\./.test(a.address))?.address;
  if (!home) throw new Error('This computer is not on a Wi-Fi or home network.');
  const box = '../phone-test', key = join(box, `${home}.key`), cert = join(box, `${home}.crt`);
  if (!existsSync(cert)) {
    mkdirSync(box, { recursive: true });
    writeFileSync(join(box, 'make.cnf'), `[req]\ndistinguished_name=d\nx509_extensions=e\nprompt=no\n[d]\nCN=No Excuses phone test\n[e]\nsubjectAltName=IP:${home}\nbasicConstraints=critical,CA:FALSE\nextendedKeyUsage=serverAuth\n`);
    const openssl = ['C:/Program Files/Git/usr/bin/openssl.exe', 'C:/Program Files/Git/mingw64/bin/openssl.exe'].find(existsSync) ?? 'openssl';
    execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '14', '-keyout', key, '-out', cert, '-config', join(box, 'make.cnf')], { stdio: 'ignore' });
  }
  const code = randomBytes(8).toString('hex'), same = (a) => typeof a === 'string' && a.length === code.length && timingSafeEqual(Buffer.from(a), Buffer.from(code));
  createSafeServer({ key: readFileSync(key), cert: readFileSync(cert) }, async (req, res) => {
    const url = new URL(req.url, `https://${home}`);
    if (same(url.searchParams.get('code') ?? '')) return res.writeHead(302, { location: url.pathname, 'set-cookie': `code=${code}; HttpOnly; Secure; SameSite=Strict; Path=/` }).end();
    if (!same(/(?:^|; )code=([0-9a-f]+)/.exec(req.headers.cookie ?? '')?.[1])) return res.writeHead(403).end('Open the full link again.');
    if (url.pathname === '/save-points' && own(req, 'https')) return savePoints(req, res);
    return req.method === 'GET' ? sendFile(url, res) : res.writeHead(404).end();
  }).listen(3443, home, () => console.log(`https://${home}:3443/train.html?code=${code}`));
}
