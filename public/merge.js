// Joins two copies of a notebook that changed on two phones. "base" is the copy both phones last agreed on.
// Nothing written on either phone is lost: what only one side changed is taken, and lists are joined entry by entry.
const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const keysOf = (...all) => [...new Set(all.flatMap((x) => Object.keys(x ?? {})))];
export const same = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => same(x, b[i])) : plain(a) && plain(b) && keysOf(a, b).every((k) => same(a[k], b[k])));

// clash(mine, theirs) decides when both sides changed the same thing.
function join(base, mine, theirs, clash) {
  if (same(mine, theirs) || same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  if (mine === undefined || theirs === undefined) return mine ?? theirs; // removed here, changed there: keep it
  if (!plain(mine) || !plain(theirs)) return clash(mine, theirs);
  const out = {};
  for (const k of keysOf(theirs, mine)) { if (k === '__proto__') continue; const v = join(plain(base) ? base[k] : undefined, mine[k], theirs[k], clash); if (v !== undefined) out[k] = v; }
  return out;
}
function joinList(base, mine, theirs, keyOf, clash) {
  const table = (list = []) => { const seen = {}, out = {}; for (const x of list) { const k = keyOf(x); seen[k] = (seen[k] ?? 0) + 1; out[`#${k}#${seen[k]}`] = x; } return out; };
  return Object.values(join(table(base), table(mine), table(theirs), clash) ?? {});
}
const most = (a, c) => (typeof a === 'number' && typeof c === 'number' ? Math.max(a, c) : a);
const lastNumber = (ids) => Math.max(0, ...ids.map((id) => +String(id).slice(1) || 0));

const JOIN = {
  // Two phones may both have made a habit "h3". The same habit becomes one; a different one gets a new number.
  habits(base, mine, theirs, clash) {
    const old = new Set((base?.habits ?? []).map((h) => h.id)), taken = new Set(theirs.habits.map((h) => h.id)), to = {};
    let last = lastNumber([...theirs.habits, ...mine.habits].map((h) => h.id));
    for (const h of mine.habits) {
      if (old.has(h.id)) continue;
      const twin = theirs.habits.find((t) => !old.has(t.id) && !t.until === !h.until && t.name.toLowerCase() === h.name.toLowerCase() && !Object.values(to).includes(t.id));
      if (twin) to[h.id] = twin.id; else if (taken.has(h.id)) to[h.id] = `h${++last}`;
    }
    const id = (x) => to[x] ?? x, log = Object.fromEntries(Object.entries(mine.log).map(([day, marks]) => [day, Object.fromEntries(Object.entries(marks).map(([h, n]) => [id(h), n]))]));
    return { ...join(base, { ...mine, habits: 0, log: 0 }, { ...theirs, habits: 0, log: 0 }, clash), habits: joinList(base?.habits, mine.habits.map((h) => ({ ...h, id: id(h.id) })), theirs.habits, (h) => h.id, clash), log: join(base?.log, log, theirs.log, (a, b) => (a[0] >= b[0] ? a : b)) ?? {} };
  },
  food(base, mine, theirs, clash) {
    const all = (b) => Object.values(b?.days ?? {}).flat(), old = new Set(all(base).map((m) => m.id)), there = Object.fromEntries(all(theirs).map((m) => [m.id, m])), days = {};
    let last = lastNumber([...all(mine), ...all(theirs)].map((m) => m.id));
    for (const day of keysOf(theirs.days, mine.days)) {
      const here = (mine.days[day] ?? []).map((m) => (!old.has(m.id) && there[m.id] && !same(there[m.id], m) ? { ...m, id: `m${++last}` } : m));
      const meals = joinList(base?.days?.[day], here, theirs.days[day], (m) => m.id, clash);
      if (meals.length) days[day] = meals;
    }
    return { ...theirs, days };
  },
  health(base, mine, theirs, clash) {
    const numbers = {};
    for (const k of keysOf(theirs.numbers, mine.numbers)) numbers[k] = joinList(base?.numbers?.[k], mine.numbers[k], theirs.numbers[k], (n) => n.day, clash).sort((a, b) => a.day.localeCompare(b.day));
    const [b, m, t] = [base, mine, theirs].map((x) => x?.report ?? null);
    return { ...theirs, numbers, report: same(m, b) ? t : same(t, b) ? m : m && t ? clash(m, t) : m ?? t }; // a report is one thing, never half of two
  },
  excuses: (base, mine, theirs, clash) => ({ ...theirs, list: joinList(base?.list, mine.list, theirs.list, (e) => `${e.day} ${e.reason}`, clash).sort((a, b) => a.day.localeCompare(b.day)).slice(-300) }),
  // The days, times, place and level belong together, so the week is taken whole from one side.
  plan(base, mine, theirs, clash) {
    const week = (p) => (p ? { ...p, done: 0, small: 0, tips: 0, outings: 0 } : undefined), [b, m, t] = [base, mine, theirs].map(week);
    const chosen = same(m, b) ? t : same(t, b) ? m : !m.set ? t : !t.set ? m : clash(m, t);
    return { ...chosen, done: join(base?.done, mine.done, theirs.done, most) ?? {}, small: join(base?.small ?? {}, mine.small ?? {}, theirs.small ?? {}, most) ?? {}, tips: join(base?.tips ?? {}, mine.tips ?? {}, theirs.tips ?? {}, (a, c) => (a > c ? a : c)) ?? {}, outings: join(base?.outings ?? {}, mine.outings ?? {}, theirs.outings ?? {}, clash) ?? {} };
  },
  prefs: (base, mine, theirs, clash) => join(base, mine, theirs, clash),
};
export const BOOKS = Object.keys(JOIN);

// Texts in, text out. Without a base (the first login on this phone) the account wins where both say different things.
export function mergeText(name, base, mine, theirs) {
  if (mine === theirs || mine === base) return theirs;
  if (theirs === base) return mine;
  const [b, m, t] = [base, mine, theirs].map((x) => (x ? JSON.parse(x) : undefined)), out = JOIN[name](b, m, t, b ? (a) => a : (_, c) => c);
  return same(out, t) ? theirs : same(out, m) ? mine : JSON.stringify(out);
}
