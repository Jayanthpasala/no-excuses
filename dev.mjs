// Local preview on this computer: node dev.mjs
// The app on a phone in the same Wi-Fi: node dev.mjs phone   (https, needs the code in the link; the Sarvam key stays on this computer)
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as createSafeServer } from 'node:https';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';

const PHONE = process.argv[2] === 'phone', PORT = Number(process.env.PORT) || 3000;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// Test bench only: keeps body points (numbers, no picture) in a folder outside this repo.
async function savePoints(req, res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) { if ((size += chunk.length) > 4e7) return res.writeHead(413).end(); chunks.push(chunk); }
  await mkdir('../recordings', { recursive: true });
  await writeFile(`../recordings/${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}${PHONE ? '-phone' : ''}.json`, Buffer.concat(chunks));
  res.writeHead(204).end();
}
const HEADERS = Object.fromEntries(JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers.map(({ key, value }) => [key, value])), PUBLIC = resolve('public') + sep; // the same rules as on the web
const small = {}; // big text files go over the Wi-Fi packed
async function sendFile(url, res, packed = false) {
  // like on the web: /talk is the page, and the older /talk.html leads to it
  if (/\.html$/.test(url.pathname)) return res.writeHead(308, { location: url.pathname.replace(/^\/+/, '/').replace(/(index)?\.html$/, '') }).end();
  try {
    const asked = url.pathname === '/' ? '/index' : decodeURIComponent(url.pathname), path = normalize(extname(asked) ? asked : `${asked}.html`), full = resolve(join('public', path));
    if (!full.startsWith(PUBLIC)) throw new Error('outside the app');
    const file = await readFile(full);
    const type = types[extname(path)] || 'application/octet-stream', pack = packed && file.length > 2000 && /text|json|wasm|svg/.test(type);
    if (pack && !small[path]?.raw.equals(file)) small[path] = { raw: file, body: await promisify(gzip)(file, { level: 6 }) };
    res.writeHead(200, { ...HEADERS, 'content-type': type, ...(pack && { 'content-encoding': 'gzip' }) });
    res.end(pack ? small[path].body : file);
  } catch {
    if (extname(url.pathname)) return res.writeHead(404).end('Not found');
    res.writeHead(404, { ...HEADERS, 'content-type': types['.html'] }).end(await readFile('public/404.html')); // like on the web
  }
}
// A phone that closes the page in the middle of sending must not stop the app for everyone.
const safely = (serve) => (req, res) => serve(req, res).catch((error) => { console.log('request stopped:', error.message); if (!res.headersSent) res.writeHead(500); res.end(); });
const own = (req, scheme) => req.method === 'POST' && req.headers.origin === `${scheme}://${req.headers.host}`;

for (const path of ['.env', '../.env']) if (!process.env.SARVAM_API_KEY && existsSync(path)) process.loadEnvFile(path);
const { GET: login } = await import('./api/login.js');
const sendLogin = async (res) => { const answer = login(); res.writeHead(answer.status, { 'content-type': 'application/json' }); res.end(await answer.text()); };
const SERVICES = Object.fromEntries(await Promise.all(['talk', 'photo', 'report', 'week', 'voice', 'note', 'call', 'plan', 'tv'].map(async (name) => [`/api/${name}`, (await import(`./api/${name}.js`)).POST])));
async function serve(url, req, res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) { if ((size += chunk.length) > 5e6) return res.writeHead(413).end(); chunks.push(chunk); }
  const answer = await SERVICES[url.pathname](new Request(url, { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }));
  res.writeHead(answer.status, { 'content-type': 'application/json' });
  res.end(await answer.text());
}

if (!PHONE) {
  createServer(safely(async (req, res) => {
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) return res.writeHead(403).end(); // another site pretending to be this computer
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === 'POST' && SERVICES[url.pathname]) return serve(url, req, res);
    if (url.pathname === '/save-points' && own(req, 'http')) return savePoints(req, res);
    if (url.pathname === '/api/login') return sendLogin(res);
    return sendFile(url, res);
  })).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}${process.env.SARVAM_API_KEY ? '' : '\nNo Sarvam key found, so Speak, food photos, lab reports and the spoken week will not work. Put it in .env.'}`));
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
  // PHONE_CODE keeps the same link after a restart. The cookie is Lax, because a link tapped in another app does not send a Strict one.
  const code = /^[0-9a-f]{16}$/.test(process.env.PHONE_CODE ?? '') ? process.env.PHONE_CODE : randomBytes(8).toString('hex'), same = (a) => typeof a === 'string' && a.length === code.length && timingSafeEqual(Buffer.from(a), Buffer.from(code));
  createSafeServer({ key: readFileSync(key), cert: readFileSync(cert) }, safely(async (req, res) => {
    const url = new URL(req.url, `https://${home}`);
    if (same(url.searchParams.get('code') ?? '')) return res.writeHead(302, { location: url.pathname, 'set-cookie': `code=${code}; HttpOnly; Secure; SameSite=Lax; Path=/` }).end();
    if (!same(/(?:^|; )code=([0-9a-f]+)/.exec(req.headers.cookie ?? '')?.[1])) return res.writeHead(403).end('Open the full link again.');
    if (url.pathname === '/save-points' && own(req, 'https')) return savePoints(req, res);
    if (url.pathname === '/note' && own(req, 'https')) { let said = ''; for await (const part of req) if (said.length < 500) said += part; console.log(new Date().toLocaleTimeString('en-IN'), said.slice(0, 500).replace(/[^\x20-\x7e]/g, ' ')); return res.writeHead(204).end(); }
    if (own(req, 'https') && SERVICES[url.pathname]) return serve(url, req, res);
    if (url.pathname === '/api/login') return sendLogin(res);
    return req.method === 'GET' ? sendFile(url, res, /gzip/.test(req.headers['accept-encoding'] ?? '')) : res.writeHead(404).end();
  })).listen(3443, home, () => console.log(`https://${home}:3443/?code=${code}`));
}
