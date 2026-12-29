// Following along on the big screen without any camera: the figure does the exercise, the coach counts with it. Nobody is watched, so nothing is judged or written down.
import { createTalker } from './coach.js';
import { setOf } from './plan.js';

const READY = 4200, REST = 20_000, AFTER = 2600, ROUND = 3000; // ms: "Squat. Ready? Let's go!", between two exercises, for the last words, one repetition when the figure stands still
export const SETS = [
  ['Whole body', 'jumping_jack squat knee_push_up glute_bridge plank'], ['Legs', 'squat reverse_lunge glute_bridge calf_raise'], ['Upper body', 'push_up superman pike_push_up plank'], ['Belly and back', 'crunch dead_bug leg_raise bird_dog'],
  ['', 'squat'], ['', 'push_up'], ['', 'jumping_jack'], ['', 'plank'],
].map(([name, ids]) => ({ name, ids: ids.split(' ') }));
const amount = (set) => (set.goal ? `${set.goal} times` : `${set.seconds} seconds`);
export const about = (ids, by) => (ids.length === 1 ? amount(setOf(by[ids[0]])) : `${ids.length} exercises, about ${Math.max(1, Math.round((ids.reduce((ms, id) => { const s = setOf(by[id]); return ms + READY + AFTER + (s.seconds ? s.seconds * 1000 : s.goal * (id === 'jumping_jack' ? 1200 : ROUND)); }, 0) + REST * (ids.length - 1)) / 60_000))} minutes`);

// tell(state): what to show. play(lines): the coach's voice. figure(): the drawing now on the screen, or null. words(key): a line as text.
export function follow({ ids, by, lang, tell, play, figure, words, clock = () => performance.now() }) {
  let at = 0, phase = '', t = 0, n = 0, hear, set, text = '', paused = false, last = clock(), base = null, stands = false, over = false, turns = 0;
  const did = [];
  const show = () => tell({ mode: phase === 'rest' ? 'rest' : 'solo', id: ids[at], name: by[ids[at]].name, loops: !!by[ids[at]].loops, at: at + 1, of: ids.length, n, want: set.goal || set.seconds, unit: set.goal ? '' : ' seconds', text, lang, paused, left: phase === 'rest' ? (REST - t) / 1000 : 0 });
  const say = (lines) => { if (!lines.length) return; play(lines); const said = lines.filter((l) => l.kind !== 'count').pop(); if (said) text = words(said.key) || text; };
  function begin() {
    const id = ids[at];
    set = setOf(by[id]); hear = createTalker(id, set); phase = 'ready'; t = n = turns = 0; base = null; stands = false;
    text = `${by[id].name}. ${words('start')}`;
    play([{ key: `name_${id}`, kind: 'word' }, { key: 'start', kind: 'word' }]);
    show();
    if (figure()) figure().restart(false);
  }
  function rest() { did[at] = { id: ids[at], n, unit: set.goal ? '' : ' seconds', whole: n >= (set.goal || set.seconds) }; if (++at >= ids.length) return end(); phase = 'rest'; t = n = 0; set = setOf(by[ids[at]]); text = words('rest'); play([{ key: 'rest', kind: 'word' }, { key: `name_${ids[at]}`, kind: 'word' }]); show(); if (figure()) figure().restart(true); }
  function end() {
    if (over) return;
    over = true; clearInterval(timer);
    if (phase !== 'rest' && phase !== 'end' && ids[at] && n) did[at] = { id: ids[at], n, unit: set.goal ? '' : ' seconds', whole: n >= (set.goal || set.seconds) };
    const whole = did.filter((d) => d && d.whole).length;
    if (whole === ids.length) play([{ key: 'all_done', kind: 'done' }]);
    tell({ mode: 'result', solo: true, lang, score: whole === ids.length ? 'All done' : whole ? `${whole} of ${ids.length} done` : did.some((d) => d && d.n) ? 'A good start' : 'Stopped', list: did.filter(Boolean).map((d) => [by[d.id].name, `${d.n}${d.unit}`]), note: 'You followed along without a camera, so this is not checked or written down.' });
  }
  function step() {
    const now = clock(), dt = Math.min(400, now - last);
    last = now;
    if (paused || over) return;
    t += dt;
    if (phase === 'ready') { if (figure() && !stands) { stands = true; figure().restart(false); } if (t >= READY) { phase = 'go'; t = 0; if (figure()) figure().restart(true); } return; }
    if (phase === 'rest') { if (t >= REST) begin(); return; }
    if (phase === 'after') { if (t >= AFTER) rest(); return; }
    // The count comes from the figure itself, so the number always changes when it is back up.
    const f = figure(), own = f ? f.turns() : null;
    if (own === null) turns = t / ROUND; else { if (base === null) base = own - turns; turns = own - base; }
    const next = Math.min(set.goal || set.seconds, Math.floor(set.goal ? turns : t / 1000));
    if (set.goal && next === n) return;
    const more = next !== n;
    n = next;
    const lines = hear(set.goal ? { status: 'ok', good: true, key: '', deep: 0, event: { full: true, n, keys: [] } } : { status: 'ok', good: true, key: '', deep: 0, held: t / 1000 }, now).filter((l) => l.key !== 'start');
    say(lines);
    if (more || lines.length) show();
    if (lines.some((l) => l.kind === 'done')) { phase = 'after'; t = 0; if (f) f.run(false); }
  }
  const timer = setInterval(step, 100);
  begin();
  return {
    press(what) {
      if (over) return;
      if (what === 'stop') return end();
      if (what === 'pause') { paused = !paused; last = clock(); if (figure()) figure().run(!paused && phase !== 'ready' && phase !== 'after'); show(); return; }
      paused = false;
      if (phase === 'rest') begin(); else rest();
    },
    leave() { over = true; clearInterval(timer); },
    step,
  };
}
