// Draws the app icon (five pen strokes, a full tally) as PNG files. Needs Chrome. Run: node tools/make-icons.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const dir = mkdtempSync(join(tmpdir(), 'icon-'));
const page = join(dir, 'icon.html');
writeFileSync(page, `<style>html,body{margin:0;overflow:hidden}svg{display:block;width:100vw;height:100vh}</style>
<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#dbe4ea"/><g fill="none" stroke="#1d3fa5" stroke-width="7" stroke-linecap="round"><path d="M31 27Q30 50 29 73M44 26Q45 50 43 74M57 27Q56 50 57 73M70 26Q71 50 69 74"/><path d="M20 66Q50 50 80 33" stroke="#c4124f"/></g></svg>`);
for (const size of [180, 192, 512]) spawnSync(chrome, ['--headless=new', `--user-data-dir=${dir}`, `--window-size=${size},${size}`, '--force-device-scale-factor=1', '--hide-scrollbars', `--screenshot=${resolve(`public/icons/${size}.png`)}`, `file:///${page.replaceAll('\\', '/')}`]);
