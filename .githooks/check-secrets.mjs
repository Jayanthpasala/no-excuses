// Stops a commit that contains a private key. Never prints the key itself.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const files = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean);

const secrets = [];
for (const path of ['.env', '.env.local', '../.env']) {
  if (!existsSync(path)) continue;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const value = line.match(/^\s*\w+\s*=\s*["']?([^"'\s]+)/)?.[1];
    if (value && value.length >= 12) secrets.push(value);
  }
}

const problems = [];
for (const file of files) {
  if (/(^|\/)\.env(\.|$)/.test(file) && !file.endsWith('.env.example')) problems.push(`${file}: key files are never committed`);
  const text = git('show', `:${file}`);
  if (secrets.some((s) => text.includes(s))) problems.push(`${file}: contains your real key`);
  else if (/\bsk[-_][A-Za-z0-9_-]{16,}|SARVAM_API_KEY\s*[=:]\s*["']?[A-Za-z0-9_-]{12,}/.test(text)) problems.push(`${file}: looks like it contains a key`);
}

if (problems.length) {
  console.error('Commit stopped:\n- ' + problems.join('\n- '));
  process.exit(1);
}
