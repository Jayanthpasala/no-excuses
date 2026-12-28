// Pieces of page that more than one page uses.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.5rem;margin-right:.4rem;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round"><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/></svg>';
export const tick = (label = 'Done') => `<svg viewBox="0 0 36 36" style="aspect-ratio:1" role="img" aria-label="${label}"><path class="pen" d="M4 21 13 31 32 5"/></svg>`;
export function tally(goal, n, red) {
  let s = '', w = 0;
  for (let i = 0; i < goal; i++) { const g = Math.floor(i / 5) * 56 + 5, k = i % 5, c = `pen${i < n ? '' : ' todo'}`, st = red ? 'style="stroke:var(--red)"' : ''; s += k === 4 ? `<path class="${c}" ${st} d="M${g - 5} 31Q${g + 16} 19 ${g + 40} 5"/>` : `<path class="${c}" ${st} d="M${g + k * 11 + 1} 3Q${g + k * 11 - 1} 18 ${g + k * 11 - .5} 33"/>`; w = k === 4 ? g + 42 : Math.max(w, g + k * 11 + 6); }
  return `<svg viewBox="0 0 ${w} 36" style="aspect-ratio:${w}/36" role="img" aria-label="${red ? n : `${n} of ${goal}`}">${s}</svg>`;
}
// A steel thali seen from above. Each bowl fills as the day goes on.
export function thali({ grain, protein, vegetable, dairy, fruit }, label = true) {
  const bowl = (x, y, r, full, colour, name, dark) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#b4c1c9"/><circle cx="${x}" cy="${y}" r="${r - 4}" fill="#e6ecef"/><circle cx="${x}" cy="${y}" r="${(r - 7) * Math.sqrt(full)}" fill="${colour}"/>${label ? `<text x="${x}" y="${y + 4}" ${full > (name.length > 5 ? .45 : .2) && dark ? 'style="fill:#fff"' : ''}>${name}</text>` : ''}`;
  const size = Math.sqrt(grain), say = (n) => (n > .95 ? 'full' : n > .05 ? `${Math.round(n * 100)} percent` : 'empty');
  return `<svg class="thali" viewBox="0 0 320 320" role="img" aria-label="Today's plate: grains ${say(grain)}, dal and protein ${say(protein)}, vegetables ${say(vegetable)}, curd ${say(dairy)}, fruit ${say(fruit)}"><circle cx="160" cy="160" r="156" fill="#aebbc4"/><circle cx="160" cy="160" r="150" fill="#d3dce1"/><circle cx="160" cy="160" r="138" fill="none" stroke="#bcc8cf" stroke-width="2"/>
  <ellipse cx="158" cy="219" rx="82" ry="45" fill="none" stroke="#bcc8cf" stroke-width="2" stroke-dasharray="3 6"/>${size > .1 ? `<g transform="translate(158 219) scale(${size.toFixed(3)}) translate(-158 -219)"><ellipse cx="128" cy="216" rx="50" ry="41" fill="#fffdf6"/><ellipse cx="189" cy="223" rx="47" ry="39" fill="#f8f4e6"/><path d="M92 204q30-20 66-4M160 208q26-16 58-2" stroke="#e4ddc7" stroke-width="3" fill="none"/></g>` : ''}${label ? '<text x="158" y="224">Rice, idli, roti</text>' : ''}
  ${bowl(70, 128, 40, protein, '#c8661c', 'Dal, egg', 1)}${bowl(124, 66, 36, vegetable, '#3f7f3b', 'Veg', 1)}${bowl(200, 66, 36, dairy, '#fff8e6', 'Curd')}${bowl(252, 128, 40, fruit, '#d1373a', 'Fruit', 1)}</svg>`;
}
// The normal part is always the middle of the line, so one look is enough.
export function scale(t, about = true) {
  const { value, low, high } = t, span = low !== undefined && high !== undefined ? high - low : (high ?? low) * 0.6 || 1, from = Math.min(value, low ?? high - span) - span * 0.35, to = Math.max(value, high ?? low + span) + span * 0.35, at = (x) => Math.max(0, Math.min(100, ((x - from) / (to - from)) * 100)), bad = t.flag !== 'fine';
  return `<div class="test"><div class="head"><h3>${esc(t.name)}</h3><b class="${bad ? 'miss' : ''}">${esc(value)} ${esc(t.unit)}</b></div><div class="scale"><i style="left:${low === undefined ? 0 : at(low)}%;right:${high === undefined ? 0 : 100 - at(high)}%"></i><u class="${bad ? 'bad' : ''}" style="left:${at(value)}%"></u></div><div class="ends"><span>${{ low: 'Low', high: 'High', fine: 'In range' }[t.flag]}</span><span>Normal ${esc(t.range)}</span></div>${about && t.about ? `<p>${esc(t.about)}</p>` : ''}</div>`;
}
export const LANGS = [['te-IN', 'తెలుగు'], ['hi-IN', 'हिन्दी'], ['ta-IN', 'தமிழ்'], ['kn-IN', 'ಕನ್ನಡ'], ['ml-IN', 'മലയാളം'], ['mr-IN', 'मराठी'], ['bn-IN', 'বাংলা'], ['gu-IN', 'ગુજરાતી'], ['pa-IN', 'ਪੰਜਾਬੀ'], ['od-IN', 'ଓଡ଼ିଆ'], ['en-IN', 'English']];
export const lang = () => (LANGS.some(([k]) => k === localStorage.getItem('lang')) ? localStorage.getItem('lang') : 'te-IN');
export const langName = () => LANGS.find(([k]) => k === lang())[1];

// Sends to our own service. Errors come back as words a person can act on.
export async function post(path, body) {
  const cloud = await import('/cloud.js'), guest = cloud.guest(), pass = await cloud.pass(); // shows our service who is asking
  let res;
  try { res = await fetch(path, { method: 'POST', headers: { ...(guest && { 'x-guest': '1' }), ...(pass && { authorization: `Bearer ${pass}` }), ...(!(body instanceof FormData) && { 'content-type': 'application/json' }) }, body: body instanceof FormData ? body : JSON.stringify(body) }); } catch { throw new Error('No connection. Check your internet and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (guest && res.status === 429) import('/tour.js').then((tour) => tour.remind('spent'));
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'That did not work. Try again.'), { status: res.status });
  return data;
}
