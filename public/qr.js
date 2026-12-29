// Draws a QR code for a short link, on the page itself, so no other service learns the code. Sizes 4 and 5 with medium repair: up to 84 letters.
const SIZES = [{ v: 4, blocks: 2, data: 32, fix: 18 }, { v: 5, blocks: 2, data: 43, fix: 24 }];
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 285 : x << 1; }
const times = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function repair(data, n) {
  let g = [1];
  for (let i = 0; i < n; i++) { const next = Array(g.length + 1).fill(0); g.forEach((c, k) => { next[k] ^= c; next[k + 1] ^= times(c, EXP[i]); }); g = next; }
  const rest = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; if (f) for (let k = 0; k < g.length; k++) rest[i + k] ^= times(g[k], f); }
  return rest.slice(data.length);
}
const MASKS = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => ((r * c) % 2) + ((r * c) % 3), (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2];

// Rows of true (dark) and false.
export function qr(words) {
  const bytes = [...new TextEncoder().encode(words)], size = SIZES.find((s) => bytes.length <= s.blocks * s.data - 2);
  if (!size) throw new Error('Too long for the code');
  const room = size.blocks * size.data, bits = [];
  const put = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push((value >> i) & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8)); put(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; data.length < room; i++) data.push(i % 2 ? 17 : 236);
  const parts = Array.from({ length: size.blocks }, (_, i) => data.slice(i * size.data, (i + 1) * size.data)), fixes = parts.map((p) => repair(p, size.fix)), stream = [];
  for (const [list, n] of [[parts, size.data], [fixes, size.fix]]) for (let i = 0; i < n; i++) for (const p of list) for (let b = 7; b >= 0; b--) stream.push((p[i] >> b) & 1);

  const N = 17 + 4 * size.v, grid = Array.from({ length: N }, () => Array(N).fill(false)), kept = Array.from({ length: N }, () => Array(N).fill(false));
  const set = (r, c, on) => { if (r >= 0 && c >= 0 && r < N && c < N) { grid[r][c] = !!on; kept[r][c] = true; } };
  for (const [r0, c0] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) { const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3)); set(r0 + r, c0 + c, ring !== 2 && ring < 4); }
  for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) set(N - 7 + r, N - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < N - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const about = (mask) => { // medium repair and the mask, with their own repair bits, written twice
    let rest = mask << 10; for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
    const code = ((mask << 10) | rest) ^ 0x5412, bit = (i) => (code >> i) & 1;
    for (let i = 0; i < 6; i++) { set(i, 8, bit(i)); set(8, 5 - i, bit(9 + i)); }
    set(7, 8, bit(6)); set(8, 8, bit(7)); set(8, 7, bit(8));
    for (let i = 0; i < 8; i++) set(8, N - 1 - i, bit(i));
    for (let i = 8; i < 15; i++) set(N - 15 + i, 8, bit(i));
    set(N - 8, 8, 1);
  };
  about(0);
  let at = 0;
  for (let right = N - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let k = 0; k < N; k++) for (const c of [right, right - 1]) { const r = up ? N - 1 - k : k; if (!kept[r][c]) grid[r][c] = !!stream[at++]; }
  }
  const cost = (g) => { // the rules of the standard: long runs, squares, patterns like the corners, too dark or too light
    let sum = 0, dark = 0;
    for (const get of [(a, b) => g[a][b], (a, b) => g[b][a]]) for (let a = 0; a < N; a++) {
      let run = 0, line = '';
      for (let b = 0; b < N; b++) { run = b && get(a, b) === get(a, b - 1) ? run + 1 : 1; if (run === 5) sum += 3; else if (run > 5) sum++; line += get(a, b) ? 1 : 0; }
      for (let i = 0; i <= N - 11; i++) if (['10111010000', '00001011101'].includes(line.substr(i, 11))) sum += 40;
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { if (g[r][c]) dark++; if (r && c && g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1]) sum += 3; }
    return sum + 10 * Math.floor(Math.abs((dark * 20) / (N * N) - 10));
  };
  const plain = grid.map((r) => [...r]);
  let best;
  MASKS.forEach((mask, m) => {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!kept[r][c]) grid[r][c] = plain[r][c] !== (mask(r, c) === 0);
    about(m);
    const now = cost(grid);
    if (!best || now < best.now) best = { now, grid: grid.map((r) => [...r]) };
  });
  return best.grid;
}
export function qrSvg(words) {
  const rows = qr(words), n = rows.length + 8;
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="Code to scan"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#15202b" d="${rows.map((r, y) => r.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join('')}"/></svg>`;
}
