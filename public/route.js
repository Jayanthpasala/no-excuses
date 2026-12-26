// The route as a drawing: no map, no place names, only the shape. Dotted is walking, dashed is running, a solid line is cycling.
export const DASH = { walk: '.1 9', run: '12 9', cycle: '' };
const W = 320, H = 260, EDGE = 26;
const line = (kind, d) => `<path d="${d}" ${DASH[kind] ? `stroke-dasharray="${DASH[kind]}"` : ''} class="way"/>`;
export const sample = (kind) => `<svg class="sample" viewBox="0 0 60 12" aria-hidden="true">${line(kind, 'M6 6H54')}</svg>`;

// route: [x metres east, y metres north, kind], and kind null where a new line starts.
export function routeSvg(route, metres, { live = false, size = [W, H] } = {}) {
  if (route.length < 2) return '';
  const [w, h] = size, xs = route.map((p) => p[0]), ys = route.map((p) => p[1]), left = Math.min(...xs), low = Math.min(...ys), wide = Math.max(...xs) - left, tall = Math.max(...ys) - low;
  const k = Math.min((w - EDGE * 2) / Math.max(wide, 60), (h - EDGE * 2) / Math.max(tall, 60)), dx = (w - wide * k) / 2, dy = (h - tall * k) / 2;
  const at = ([x, y]) => [+(dx + (x - left) * k).toFixed(1), +(h - dy - (y - low) * k).toFixed(1)];
  let out = '', d = '', kind = null, long = 0;
  const legs = route.map((p, i) => (i && p[2] ? Math.hypot(p[0] - route[i - 1][0], p[1] - route[i - 1][1]) : 0)), drawn = legs.reduce((a, b) => a + b, 0), real = metres / (drawn || 1), stones = [], every = Math.max(1, Math.ceil(metres / 8000));
  route.forEach((p, i) => {
    const before = Math.floor(long / 1000);
    long += legs[i] * real;
    if (Math.floor(long / 1000) > before && Math.floor(long / 1000) % every === 0) stones.push([...at(p), Math.floor(long / 1000)]);
    if (p[2] === null) { if (d) out += line(kind, d); d = `M${at(p)}`; kind = null; return; }
    if (kind && p[2] !== kind) { out += line(kind, d); d = `M${at(route[i - 1])}`; }
    kind = p[2];
    d += `L${at(p)}`;
  });
  if (d && kind) out += line(kind, d);
  const [ax, ay] = at(route[0]), [bx, by] = at(route.at(-1));
  return `<svg viewBox="0 0 ${w} ${h}" class="route" role="img" aria-label="The shape of your route">${out}<circle cx="${ax}" cy="${ay}" r="5" class="from"/>${stones.map(([x, y, n]) => `<g transform="translate(${x} ${y})"><path class="body" d="M-9 0V-14Q-9 -24 0 -24T9 -14V0Z"/><path class="cap" d="M-9 -14Q-9 -24 0 -24T9 -14Z"/><text y="-3">${n}</text></g>`).join('')}<circle cx="${bx}" cy="${by}" r="${live ? 8 : 5}" class="to"/></svg>`;
}
