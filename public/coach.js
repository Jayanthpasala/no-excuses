// Decides what the coach says while a person exercises, and when to stay quiet. No screen, no sound: only rules.
// It turns what checker.js sees into the names of recorded lines (voice/lines.json).

// Too short a rep: what to do more of, in this exercise. Two lines take turns.
const more = (ids, ...keys) => ids.split(' ').map((id) => [id, keys]);
export const MORE = Object.fromEntries([
  ...more('squat chair_squat', 'lower_squat'),
  ...more('reverse_lunge forward_lunge db_split_squat', 'lower_lunge'),
  ...more('step_up box_step_up', 'step_high'),
  ...more('push_up knee_push_up', 'lower_push'),
  ...more('wall_push_up', 'bend_elbows'),
  ...more('deadlift kb_swing', 'hips_back'),
  ...more('glute_bridge single_leg_bridge', 'hips_higher'),
  ...more('leg_raise hanging_knee_raise', 'legs_higher'),
  ...more('dead_bug', 'legs_out'),
  ...more('leg_curl', 'bend_knees'),
  ...more('triceps_pushdown', 'arms_straight'),
  ...more('biceps_curl hammer_curl', 'curl_up'),
  ...more('band_row lat_pulldown pull_up', 'pull_more'),
  ...more('lateral_raise jumping_jack', 'arms_higher'),
  ...more('plank', 'hips_down'),
]);
// What the checker found, and the line that fixes it.
export const LINE = { hidden: 'step_back', nobody: 'step_back', turn_side: 'turn_side', turn_front: 'turn_front', tall: 'chest_up', chest: 'chest_up', upright: 'back_straight', knees: 'knees_out', sag: 'hips_up', pike: 'hips_down', hinge: 'hinge', legs: 'legs_straight', swing: 'no_swing', elbows: 'elbows_in', high: 'shoulder_stop', up: 'stand_up', down: 'get_down', back: 'lie_back', even: 'both_same', fast: 'slow_down', low: 'lower_squat' };

// goal: good reps to reach. seconds: for holding still.
export function createTalker(id, { goal = 10, seconds } = {}) {
  const at = {}; // when each line was last said
  let lastFix = -1e9, lastWord = -1e9, begun = false, okSince = 0, wrong = '', wrongAt = 0, noneSince = 0, lastRepAt = 0, second = 0, over = false;
  let nagged = 0, looks = 0, dipAt = 0, deepest = 0, grewAt = 0, clean = 0, enough = false, rising = false;

  // A correction is not repeated at once, and two never come on top of each other.
  function fix(key, now, wait = 4500) {
    if (!key || now - lastFix < 1300 || now - (at[key] ?? -1e9) < wait) return null;
    at[key] = lastFix = lastWord = now;
    return { key, kind: 'fix' };
  }
  const say = (key, kind, now) => { lastWord = now; return { key: String(key), kind }; };

  // seen: one answer of the checker. Gives the lines to say now, in order.
  return function hear(seen, now) {
    if (over) return [];
    if (seen.status === 'nobody') { noneSince ||= now; } else noneSince = 0;
    if (seen.status !== 'ok') {
      okSince = 0;
      const key = LINE[seen.status === 'nobody' ? (now - noneSince > 1500 ? 'nobody' : '') : seen.key];
      if (!key || (key === wrong && now - wrongAt < 7000 * 2 ** nagged)) return []; // the same request comes less and less often
      const line = fix(key, now, 0);
      if (line) { nagged = key === wrong ? Math.min(nagged + 1, 3) : 0; wrong = key; wrongAt = now; }
      return line ? [line] : [];
    }
    wrong = '';
    okSince ||= now;
    if (!begun) {
      if (now - okSince < 500 && !seen.event) return [];
      begun = true;
      lastRepAt = now;
      if (!seen.event) return [say('start', 'word', now)];
    }

    if (seconds) {
      const n = Math.floor(seen.held);
      const bad = seen.good ? null : fix(LINE[seen.key], now);
      if (bad) return [bad];
      if (n === second) return [];
      second = n;
      if (n >= seconds) { over = true; return [say('done', 'done', now)]; }
      const left = seconds - n;
      return left <= 5 ? [say(left, 'count', now)] : n === Math.floor(seconds / 2) ? [say('halfway', 'word', now)] : [];
    }

    if (seen.event) {
      const { full, n, keys } = seen.event;
      lastRepAt = now;
      deepest = dipAt = 0;
      enough = false;
      rising = true;
      if (!full) { const line = fix(MORE[id]?.[0], now, 2000); return line ? [line] : []; }
      const out = [say(n, 'count', now)];
      if (n >= goal) { over = true; return [...out, { key: 'done', kind: 'done' }]; }
      const wrongs = keys.map((k) => LINE[k]).filter(Boolean), line = wrongs.length ? fix(wrongs.find((k) => now - (at[k] ?? -1e9) > 4500), now) : null;
      clean = keys.length ? 0 : clean + 1;
      if (line) out.push(line);
      else if (n === goal / 2) out.push({ key: 'halfway', kind: 'word' });
      else if (n === goal - 2) out.push({ key: 'two_more', kind: 'word' });
      else if (clean && clean % 3 === 0) out.push({ key: 'good', kind: 'word' });
      return out;
    }

    // Going down, but stopping before it is deep enough: say so while there is still time to go on.
    const deep = seen.deep || 0;
    if (rising && deep > 0.15 && now - lastRepAt < 900) return []; // the last rep is counted, and the body is still on its way back
    rising = false;
    if (seen.enough) enough = true; // deep enough to count, so nothing to correct
    // A small dip that never became a rep: the person is trying, so show the way instead of saying "don't stop".
    if (deep > 0.15) dipAt ||= now;
    if (deep < 0.15) { const tried = !enough && deepest > 0.18 && now - dipAt > 500; dipAt = 0; if (tried) { deepest = 0; const line = fix(MORE[id]?.[0], now, 2500); if (line) return [line]; } }
    if (deep < 0.15) { deepest = 0; enough = false; }
    else if (deep > deepest + 0.03) { deepest = deep; grewAt = now; looks = 0; } else looks++;
    if (deep > 0.35 && !enough && deepest < 0.85 && deep > deepest - 0.1 && now - grewAt > 600 && looks > 7) // several looks, so a stuttering camera is not taken for a stop
      {
      const line = fix(MORE[id]?.[0], now, 3500);
      if (line) return [line];
    }
    if (!seen.good && seen.key) { const line = fix(LINE[seen.key], now); if (line) return [line]; }
    if (deep < 0.2 && now - Math.max(lastRepAt, lastWord) > 9000) return [say('keep_going', 'word', now)];
    return [];
  };
}
