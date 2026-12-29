// Reads Truth's small drawing files (.mv) and plays them on a canvas.
// A .mv is gzip: the Lottie text with its outlines cut out, then the outlines as steps from the pose before.
const cos = Array.from({ length: 128 }, (_, i) => Math.cos((i * Math.PI) / 64));
const sin = Array.from({ length: 128 }, (_, i) => Math.sin((i * Math.PI) / 64));

function steps(bytes) {
  let at = 0;
  return () => {
    let z = 0, scale = 1, c;
    do {
      c = bytes[at++];
      z += (c & 127) * scale;
      scale *= 128;
    } while (c > 127);
    return z % 2 ? -(z + 1) / 2 : z / 2;
  };
}

function outline(x, y, turn, side) {
  const n = x.length;
  const long = x.map((_, k) => {
    const j = (k + 1) % n;
    return side[k] + Math.floor(Math.hypot(x[j] - x[k], y[j] - y[k]) / 6 + 0.5);
  });
  return {
    c: true,
    v: x.map((_, k) => [x[k] / 2, y[k] / 2]),
    i: x.map((_, k) => [Math.round(-long[(k + n - 1) % n] * cos[turn[k]]), Math.round(-long[(k + n - 1) % n] * sin[turn[k]])]),
    o: x.map((_, k) => [Math.round(long[k] * cos[turn[k]]), Math.round(long[k] * sin[turn[k]])]),
  };
}

export function unpack(bytes) {
  const head = new DataView(bytes.buffer, bytes.byteOffset, 16);
  let at = 16;
  const [text, ...rest] = [0, 1, 2, 3].map((i) => bytes.subarray(at, (at += head.getUint32(i * 4, true))));
  const [points, turns, sides] = rest.map(steps);
  const latin = new TextDecoder('latin1');
  let json = '', from = 0, x = [], y = [], turn = [], side = [], last = 'null';
  for (let i = 0; i < text.length; i++) {
    const mark = text[i];
    if (mark < 1 || mark > 3) continue;
    json += latin.decode(text.subarray(from, i));
    from = i + 1;
    if (mark !== 3) {
      if (mark === 1) {
        const n = points();
        [x, y] = [0, 0].map((sum) => Array.from({ length: n }, () => (sum += points())));
        turn = Array(n).fill(0);
        side = Array(n).fill(0);
      } else {
        const mx = points(), my = points();
        x = x.map((v) => v + mx + points());
        y = y.map((v) => v + my + points());
      }
      turn = turn.map((v) => (((v + turns()) % 128) + 128) % 128);
      side = side.map((v) => v + sides());
      last = JSON.stringify(outline(x, y, turn, side));
    }
    json += last;
  }
  return JSON.parse(json + latin.decode(text.subarray(from)));
}

// A drawing that is on screen somewhere is shared, not read again.
const ready = new Map();

export async function loadDrawing(name) {
  const have = ready.get(name)?.deref();
  if (have) return have;
  const answer = await fetch(`/moves/${name}.mv`);
  if (!answer.ok) throw new Error(`No drawing ${name}`);
  const open = answer.body.pipeThrough(new DecompressionStream('gzip'));
  const data = unpack(new Uint8Array(await new Response(open).arrayBuffer()));
  ready.set(name, new WeakRef(data));
  return data;
}

// Where t falls between two keyframes: [before, after, how far].
function between(keys, t) {
  let k = keys.length - 1;
  while (k > 0 && keys[k].t > t) k--;
  const now = keys[k], next = keys[k + 1];
  return now.h || !next || t <= now.t ? [now.s, now.s, 0] : [now.s, now.e ?? next.s, (t - now.t) / (next.t - now.t)];
}

function addPath(ctx, shape, t) {
  const [[a], [b], f] = shape.a ? between(shape.k, t) : [[shape.k], [shape.k], 0];
  const n = a.v.length;
  const at = (part, k, axis) => a[part][k][axis] + (b[part][k][axis] - a[part][k][axis]) * f;
  ctx.moveTo(at('v', 0, 0), at('v', 0, 1));
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    const x = at('v', k, 0), y = at('v', k, 1), x2 = at('v', j, 0), y2 = at('v', j, 1);
    ctx.bezierCurveTo(x + at('o', k, 0), y + at('o', k, 1), x2 + at('i', j, 0), y2 + at('i', j, 1), x2, y2);
  }
  ctx.closePath();
}

// Every drawing is one layer of filled outlines; the first one in the list is on top.
export function paint(ctx, data, t) {
  const size = ctx.canvas.width / data.w;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(size, 0, 0, size, 0, 0);
  const groups = data.layers[0].shapes;
  for (let g = groups.length - 1; g >= 0; g--) {
    const parts = groups[g].it;
    const fill = parts.find((p) => p.ty === 'fl'), show = parts.find((p) => p.ty === 'tr').o;
    let seen = show.k;
    if (show.a) {
      const [[a], [b], f] = between(show.k, t);
      seen = a + (b - a) * f;
    }
    if (seen <= 0) continue;
    ctx.globalAlpha = (seen * fill.o.k) / 10000;
    ctx.fillStyle = `rgb(${fill.c.k.slice(0, 3).map((c) => Math.round(c * 255)).join(' ')})`;
    ctx.beginPath();
    for (const p of parts) if (p.ty === 'sh') addPath(ctx, p.ks, t);
    ctx.fill(fill.r === 2 ? 'evenodd' : 'nonzero');
  }
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const playing = new Set();
let last = 0;

function show(p, t) {
  paint(p.ctx, p.data, t);
  p.over?.(p.ctx, t);
}

function tick(now) {
  if (!playing.size) return;
  requestAnimationFrame(tick);
  if (now - last < 30) return;
  last = now;
  for (const p of playing) {
    const frames = Math.floor(p.data.op);
    if (p.part != null) { const to = p.part * frames, left = to - p.at; p.at = Math.abs(left) < 0.1 ? to : p.at + left * (1 - Math.exp(-Math.min(now - p.seen, 100) / 60)); } // it goes where the person is, as fast on every screen
    else p.at += (Math.min(now - p.seen, 100) / 1000) * p.data.fr * p.speed; // a hidden page does not jump ahead
    p.seen = now;
    const t = p.at % (p.loops ? frames : frames * 2);
    show(p, t > frames ? frames * 2 - t : t);
  }
}

// Shows a drawing in a box. A looping one is a whole round; the others are the way down, played backwards for the way up.
export async function showDrawing(box, name, loops, wanted = () => true, over) {
  const data = await loadDrawing(name);
  if (!wanted()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(box.clientWidth * Math.min(devicePixelRatio, 2));
  box.replaceChildren(canvas);
  const p = { ctx: canvas.getContext('2d'), data, loops, over, at: 0, seen: performance.now(), speed: 1 };
  show(p, 0);
  if (!calm.matches) {
    playing.add(p);
    if (playing.size === 1) requestAnimationFrame(tick);
  }
  return {
    slow(on) { p.speed = on ? 0.35 : 1; },
    run(on) { p.speed = on ? 1 : 0; },
    restart(on) { p.at = 0; p.speed = on ? 1 : 0; show(p, 0); },
    // Moves with a person. part: 0 at the start of the movement, 1 when they are all the way in it. Nothing: it shows the exercise by itself again.
    follow(part) { if (loops) { p.speed = part == null || part > 0.1 ? 1 : 0; return; } if (part != null && p.part == null) { const round = p.at % (Math.floor(data.op) * 2); p.at = Math.min(round, Math.floor(data.op) * 2 - round); } p.part = part; p.speed = 1; if (part != null && !playing.has(p)) { playing.add(p); if (playing.size === 1) requestAnimationFrame(tick); } },
    turns: () => (calm.matches ? null : p.at / (Math.floor(data.op) * (loops ? 1 : 2))), // whole rounds so far
    redraw() { if (!playing.has(p)) show(p, 0); },
    destroy() { playing.delete(p); canvas.remove(); },
  };
}
