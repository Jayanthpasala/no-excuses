// What the coach can do for a person, and how it is asked. Plain rules, so they can be tested without calling anyone.
import { typical } from './_foods.js';
import { clamp, many, number, pick, shape, text } from './_sarvam.js';
import library from '../public/moves.json' with { type: 'json' };

const ALL = library.moves.map((m) => m.id), NAME = Object.fromEntries(library.moves.map((m) => [m.id, m.name.toLowerCase()]));
export const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const UNITS = ['time', 'minute', 'glass', 'set', 'page', 'round', 'serving', 'hour'], SLOTS = ['any', 'morning', 'afternoon', 'evening', 'night'];
const TRAINING = { push: 'push', pull: 'pull', legs: 'legs', 'upper body': 'upper', 'whole body': 'whole', core: 'core', cardio: 'cardio', stretch: 'stretch', rest: 'rest', 'coach picks': '' };
const NUMBERS = { sleep: 'sleep_hours', weight: 'weight_kg', steps: 'steps', sugar: 'fasting_sugar' }; // and blood pressure, which is two numbers
const PAGES = { habits: '/today', food: '/food', health: '/health', 'my exercise week': '/myweek', 'my report': '/week', 'all exercises': '/library', 'my walks, runs and rides': '/move' };
const OUTSIDE = { walk: 'walk', run: 'run', cycle: 'ride', mix: 'mix' };
const REASONS = ['tired', 'no time', 'guests', 'weather', 'work or study', 'no mood', 'other'];

// Small ones that need nothing but a floor, a wall or a chair. The first ones are the easiest.
export const OFFERS = { march: 'steps on the spot', calf_raise: 'calf raises', chair_squat: 'chair squats', wall_push_up: 'wall push-ups', glute_bridge: 'glute bridges', squat: 'squats', knee_push_up: 'knee push-ups', jumping_jack: 'jumping jacks', reverse_lunge: 'backward lunges' };
const ANGLES = [
  'Act like a judge: hear the case, then pass the sentence.',
  'Agree completely, then show that this very excuse is the best reason to move.',
  'Compare how long it takes with something small they surely did today, such as scrolling the phone or waiting for tea.',
  'Speak like an excited cricket commentator describing this excuse.',
  'Open your big book of excuses and give this one marks out of ten.',
  'Make a cheeky deal, like bargaining at a vegetable market.',
  'Be playfully shocked, like a grandmother who has heard this one before.',
];

// ---- What did they mean? One sentence can hold several things at once. ----
export const AREAS = {
  did: 'Does the person report something useful they already did, such as drinking water, walking, reading, yoga, meditation, studying or housework?',
  food: 'Does the person say what they ate, or that they drank something other than water?',
  meal: 'Does the person ask to move food that is already noted to another meal, such as from lunch to breakfast, or say that it was noted under the wrong meal or at the wrong time?',
  numbers: 'Does the person say how long they slept, what they weigh, how many steps they walked, or their blood pressure or sugar value?',
  moves: 'Does the person say they already finished a gym or body exercise, such as squats, push-ups or a plank?',
  habits: 'Does the person want to add, change, rename or stop a daily habit such as water, walking or reading? Choosing exercise days or leg day, push day and so on does not count.',
  week: 'Does the person say on which weekdays or at what time they exercise, or ask to move, change or cancel an exercise day such as leg day or push day, or to make a day a rest day?',
  excuse: 'Is the person trying to get out of exercising: saying they are too tired, busy or lazy to do it, refusing what the coach offered, or bargaining for less?',
  open: 'Does the person ask to open or show a page of the app, such as their food, their report or their past runs, or ask to start an exercise, a walk, a run or a bicycle ride right now?',
  undo: 'Does the person say that the coach wrote something down wrongly, or ask to undo or cancel the last note?',
  unwell: 'Does the person say they are ill, injured, dizzy, or in pain?',
  danger: 'Does the person describe a possible medical emergency, such as chest pain, fainting or trouble breathing?',
};
const MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'], EATEN = [...MEALS, 'Late night'];
const WRITES = ['did', 'food', 'meal', 'numbers', 'moves', 'habits', 'week'];
const AGREE = 'Does the person agree to do the exercise the coach offered?';
const PLAN = 'Does the person name a weekday, or a clock time, for exercise?';
const LATER = 'Does the person put off starting to exercise until some later day, such as from Monday, from tomorrow, from next week or after New Year?';
const PAST = 'Does the person clearly say that this happened yesterday or on an earlier day, not today?';
export const questions = Object.fromEntries(Object.entries(AREAS).map(([k, instructions]) => [k, { type: 'noul', instructions }]).concat([['past', { type: 'noul', instructions: PAST }], ['later', { type: 'noul', instructions: LATER }], ['agree', { type: 'noul', instructions: AGREE }], ['plan', { type: 'noul', instructions: PLAN }]]));
export function areasOf(answers, { last, round } = {}) {
  if (answers.danger?.noul > 0.6) return ['danger'];
  const sure = (k) => answers[k]?.noul ?? 0, on = Object.keys(AREAS).filter((k) => sure(k) > (k === 'undo' ? 0.7 : 0.5));
  if (on.includes('week') && on.includes('habits')) on.splice(on.indexOf(sure('week') >= sure('habits') ? 'habits' : 'week'), 1); // the two are easily mixed up
  const drop = (k) => on.includes(k) && on.splice(on.indexOf(k), 1);
  if (on.includes('open') && on.includes('habits')) drop(sure('open') > sure('habits') ? 'habits' : 'open'); // "start a walk for twenty minutes" starts it now and changes no habit
  if (sure('later') > 0.85 && sure('week') < 0.92 && sure('habits') < 0.85) { drop('week'); drop('habits'); if (!on.includes('excuse')) on.push('excuse'); } // "I will start from Monday" is the oldest excuse, not a new week
  if (sure('habits') >= 0.85 && sure('habits') > sure('excuse')) drop('excuse');
  if (on.includes('meal')) { drop('undo'); drop('week'); drop('did'); drop(sure('food') > sure('meal') ? 'meal' : 'food'); }
  if (on.includes('excuse')) { // "no exercise today" is an excuse, not a new week and not an undo; "move leg day to Friday" is a new week, not an excuse
    if (on.includes('week')) drop(sure('plan') > 0.5 ? 'excuse' : 'week');
    if (on.includes('undo')) drop(sure('excuse') > 0.6 ? 'undo' : 'excuse');
    if (sure('habits') < 0.85) drop('habits');
  }
  if (on.includes('undo') && sure('undo') > sure('habits')) drop('habits');
  if (round > 0 && !on.includes('unwell')) { // in the middle of a push-back: yes means start, anything else unclear is one more excuse
    if (sure('agree') > 0.6 && sure('agree') > sure('excuse')) return ['agree'];
    if (!on.length) return ['excuse'];
  }
  return on.filter((k) => k !== 'danger' && !(on.includes('unwell') && ['excuse', 'open', 'habits', 'week', 'moves'].includes(k)) && !(k === 'undo' && !last && WRITES.some((w) => on.includes(w))) && !(k === 'excuse' && on.includes('did') && sure('did') > sure('excuse'))); // someone in pain is never pushed to move
}

// ---- The one question for the model, made only of the parts that are needed ----
const foodShape = many(shape({ name: text, count: number, unit: text, grams: number, protein_g: number, kcal: number, group: pick(['grain', 'protein', 'vegetable', 'fruit', 'dairy', 'other']), meal: pick([...MEALS, 'not said']), time: text }));
const any = (list, n) => { const left = [...list], out = []; while (left.length && out.length < n) out.push(...left.splice(Math.floor(Math.random() * left.length), 1)); return out; };
// Never one that was already offered today, until all of them were.
export function offersFor({ offered, round }) {
  const all = Object.keys(OFFERS), easy = round > 1 ? all.slice(0, 5) : all, fresh = easy.filter((m) => !offered.includes(m));
  return any(fresh.length ? fresh : all.filter((m) => !offered.slice(-3).includes(m)), 3);
}

const shapeOf = (names) => Object.fromEntries(names.map((n) => [n, number]));
const DAY = pick(['today', 'yesterday']);
// Each part is asked on its own, all at the same time, with its list last: short questions are answered best.
const WORK = {
  did: (about) => [`did: everything they did, one entry each; three things are three entries. name: at most three English words, such as Drink water, Read, Walk or Clean. amount and unit: as they said it; half an hour is 30 minute, an hour is 60 minute; 1 time only if they gave no amount. kind: food for eating and for drinks other than water; sleep for sleeping; gym only for exercises such as squats or push-ups; else other. Water, walking, running, cycling, yoga, reading and housework are always other. habit: the one in their list that means the same, else new.`,
    { day: DAY, did: many(shape({ name: text, amount: number, unit: pick(UNITS), kind: pick(['other', 'food', 'sleep', 'gym']), habit: pick([...new Set([...about.habits.map((h) => h.name), 'new'])]) })) }],
  food: () => ['food: each food they ate. name in simple English. count and unit: pieces, bowls, plates, cups or glasses; one normal portion when they do not say. grams, protein_g and kcal are for the whole amount, using a normal Indian home portion. group: grain (rice, roti, idli, dosa, bread), protein (dal, sambar, beans, egg, meat, fish, nuts, paneer), vegetable, fruit, dairy (curd, milk, buttermilk) or other (tea, sweets, fried snacks). Leave out plain water. meal: the meal they call it in their own words: "I had a late breakfast, two idlis" is Breakfast for the idlis; "not said" only when they name no meal at all. time: 24-hour clock like 09:30, only if they said at what time they ate it, else empty.', { day: DAY, food: foodShape }],
  meal: (about) => [`meal: food that is already noted goes to another meal or gets another time. Their meals today: ${JSON.stringify(about.meals)}. from: the meal where it is now, "not said" if unclear. to: the meal where it belongs, "as it is" when only the time changes. food: empty when they speak of the whole meal, as in "move lunch to breakfast"; one food name from the list only when they say the name of that food themselves. time: 24-hour clock like 09:30, only if they said at what time they ate, else empty.`,
    { meal: shape({ from: pick([...EATEN, 'not said']), to: pick([...MEALS, 'as it is']), food: text, time: text }) }],
  // One box for each value and no list: with a list the model kept adding empty values until its space ran out.
  numbers: () => ['Each value they gave about their sleep, weight, steps, blood pressure or fasting sugar, as a number such as 7.5 or 68. Use 0 for everything they did not say. Asleep from 11 to 6 is 7 hours; slept 6:30 hours is 6.5. Hours of walking or work are not sleep.', shapeOf(['sleep_hours', 'weight_kg', 'steps', 'pressure_upper', 'pressure_lower', 'fasting_sugar'])],
  moves: (about) => [`moves: each exercise they finished.${about.todo.length ? ` Planned for today: ${about.todo.join(', ')}.` : ''} Each exercise only once. count and unit: ten squats is 10 times, three sets of squats is 3 sets, a one minute plank is 1 minutes; 1 sets if they do not say how many. Leave out walking, food and sleep.`, { day: DAY, moves: many(shape({ move: pick([...ALL, 'not in the list']), count: number, unit: pick(['times', 'seconds', 'minutes', 'sets']) })) }],
  habits: (about) => [`habits: each daily habit to add, change or stop. Their habits now: ${JSON.stringify(about.habits)}. Use id new only for add. For a change or stop, fill in only what they asked to change and leave the rest empty, with amount 0. name: at most three English words without the amount, such as Walk or Read. amount and unit: how much each day, such as 20 minute, 10 page or 8 glass; 1 time if they do not say. time: 24-hour clock like 21:30, only if they said an exact time, else empty. part: the part of the day they said, else any. days: only if they said which days: "every day" or the English names, like "Monday, Thursday"; else empty.`,
    { habits: many(shape({ do: pick(['add', 'change', 'stop']), id: pick([...about.habits.map((h) => h.id), 'new']), name: text, amount: number, unit: pick(UNITS), time: text, part: pick([...SLOTS, '']), days: text })) }],
  week: (about) => [`week: the one change to their exercise week. Today is ${about.weekday}. Exercise days now: ${about.week.filter((d) => d.training !== 'rest').map((d) => `${d.day}: ${d.training}${d.time ? ` at ${d.time}` : ''}`).join('; ') || 'none chosen yet'}. do: "move a day" puts the training of one day on another day, from and to; "choose the whole week" when they say on which days they exercise; "change some days" for a new time, another training or rest on some days. training: the kind of day, only if they say its name in any language, such as push day, leg day, core or rest; "as it is" when they only say days or times. to: the day it should be on. from: the day it is on now, none if it is on no day. days: the English names of the days that are meant, like "Monday, Thursday", or "every exercise day". time: 24-hour clock like 18:30, only if they said a time, else empty.`,
    { week: shape({ training: pick([...Object.keys(TRAINING), 'as it is']), do: pick(['move a day', 'choose the whole week', 'change some days']), from: pick([...WEEK, 'none']), to: pick([...WEEK, 'none']), days: text, time: text }) }],
  // One plain box for each thing. With one list of everything the model kept opening a page when it should start a walk.
  open: () => ['start: the activity they want to begin now: walk, run, cycle, mix (several of these three), or exercise for a body exercise such as squats or push-ups. nothing if they want to see, open or look at something instead, also when it is about past walks or runs.\nminutes, km, times: the number they said for it, else 0. Half an hour is 30 minutes; ten squats is 10 times.\nexercise: the body exercise, none for everything else.\nlook_at: the page they want to see, none if they want to start something.',
    { start: pick(['walk', 'run', 'cycle', 'mix', 'exercise', 'nothing']), minutes: number, km: number, times: number, exercise: pick(['none', ...ALL]), look_at: pick(['none', ...Object.keys(PAGES)]) }],
};
// A long message is understood best in pieces: things that come as a list are asked for sentence by sentence, the rest from all its sentences at once.
export function sentences(said) {
  const out = [];
  for (const s of String(said).split(/(?<=[.?!।])\s+/).map((x) => x.trim()).filter(Boolean)) { if (out.length && (s.split(/\s+/).length < 3 || out.length === 8)) out[out.length - 1] += ` ${s}`; else out.push(s); }
  return out;
}
const LISTS = ['did', 'food', 'moves', 'habits'];
export function pieces(said, whole, parts) { // parts: [{ text, areas }], one for each sentence
  if (parts.length < 2 || whole.includes('danger')) return { areas: whole, work: whole.map((area) => ({ area, text: said })) };
  const hurt = whole.includes('unwell'), areas = [...whole.filter((k) => !WRITES.includes(k)), ...WRITES.filter((k) => (parts.some((p) => p.areas.includes(k)) || (whole.includes(k) && !LISTS.includes(k))) && !(hurt && ['habits', 'week', 'moves'].includes(k)))];
  const work = areas.flatMap((area) => {
    const some = parts.filter((p) => p.areas.includes(area)).map((p) => p.text), mine = WRITES.includes(area) && some.length ? some : [said];
    return LISTS.includes(area) ? mine.map((text) => ({ area, text })) : [{ area, text: mine.join(' ') }];
  });
  return { areas, work };
}
// A day the person never said is never written: the days are checked against their words in English.
export function saidDays(week, english) {
  const said = WEEK.filter((d) => new RegExp(`\\b(${d}s?|${d.slice(0, 3)})\\b`, 'i').test(english));
  if (!week || !said.length || /week ?(day|end)/i.test(english)) return week;
  const named = days(week.days).map((d) => WEEK[d]), kept = named.filter((d) => said.includes(d));
  return { ...week, to: week.to === 'none' || said.includes(week.to) ? week.to : said.length === 1 ? said[0] : 'none', days: !named.length ? week.days : (kept.length ? kept : said).join(', ') };
}
export function together(parts) {
  const out = Object.assign({}, ...parts);
  for (const k of LISTS) { const all = parts.flatMap((p) => p[k] ?? []); if (all.length) out[k] = all; }
  if (parts.some((p) => p.day === 'yesterday')) out.day = 'yesterday';
  return out;
}

export const jobs = (areas, about) => areas.filter((k) => WORK[k]).map((k) => {
  const [how, parts] = WORK[k](about), talk = about.turns.length ? `\nThe talk so far: ${JSON.stringify(about.turns.slice(-2))}` : '';
  return { system: `A person talks to the coach of their habit and exercise app. Fill in the form from their last words only. Write down only what they really said; an empty list is fine.${parts.day ? ' day: yesterday only if they clearly say yesterday or last night, else today.' : ''}${talk}\n${how}`, schema: shape(parts), area: k, tokens: ['did', 'moves', 'numbers'].includes(k) ? 450 : 900, list: ['food', 'did'].includes(k) ? k : undefined };
});
export const LOST = { did: 'what you did', food: 'the food', meal: 'the meal to move', numbers: 'the sleep or health number', moves: 'the exercise', habits: 'the change to your habits', week: 'the change to your week', open: 'the page you want' };

// "Yes, add it" answers the coach's question; it is not one more thing they did.
export const answering = (areas, heard, said) => (/[?？]\s*$/.test(said ?? '') && heard.trim().split(/\s+/).length <= 4 && areas.includes('habits') ? areas.filter((k) => k !== 'did') : areas);

// What was really written down, in words, so the coach never claims anything else.
export function wrote(found, about) {
  const habit = (id) => about.habits.find((h) => h.id === id), day = (i) => WEEK[(i + 1) % 7], kind = (k) => Object.keys(TRAINING).find((t) => TRAINING[t] === k), out = [];
  const many = (n, unit) => `${n} ${unit}${n === 1 ? '' : unit === 'glass' ? 'es' : 's'}`;
  for (const d of found.did ?? []) out.push(d.id ? `${habit(d.id).unit === 'time' ? 'done' : many(d.amount, d.unit)} for the habit "${d.name}"` : `they did ${d.name.toLowerCase()}${d.unit === 'time' ? '' : ` for ${many(d.amount, d.unit)}`}`);
  if (found.food) out.push(`they ate ${found.food.map((f) => `${f.count} ${f.name}${f.meal ? ` for ${f.meal.toLowerCase()}` : ''}`).join(' and ')}`);
  if (found.meal) { const { from, to, food, time } = found.meal; out.push(`${food || (from ? `the food from their ${from.toLowerCase()}` : 'the food they noted last')} is now ${[to && `under ${to.toLowerCase()}`, time && `eaten at ${time}`].filter(Boolean).join(', ')}`); }
  for (const n of found.numbers ?? []) out.push({ sleep: `they slept ${n.value} hours`, weight: `their weight is ${n.value} kilos`, steps: `they walked ${n.value} steps`, pressure: `their blood pressure is ${n.value.replace('/', ' over ')}`, sugar: `their fasting sugar is ${n.value}` }[n.key]);
  for (const m of found.moves ?? []) out.push(`they finished ${m.unit === 'times' ? `${m.count} ${plural(NAME[m.id])}` : `${many(m.count, m.unit.slice(0, -1))} of ${NAME[m.id]}`}`);
  for (const h of found.habits ?? []) out.push(h.do === 'stop' ? `the habit "${h.name}" is off their list` : `${h.do === 'add' ? 'a new habit' : 'the habit is changed to'} "${h.name}", ${many(h.amount, h.unit)}${h.time ? ` at ${h.time}` : h.slot === 'any' ? '' : ` in the ${h.slot}`}`);
  if (found.week) out.push(`in their exercise week, ${found.week.map((d) => `${day(d.day)} is now ${{ rest: 'a rest day', 'coach picks': 'an exercise day' }[kind(d.kind)] ?? `${kind(d.kind)} day`}${d.time ? ` at ${d.time}` : ''}`).join(', ')}`);
  return out.join('; ') + (out.length && found.yesterday ? ' (for yesterday)' : '');
}

export function answerTask(areas, language, about, found) {
  const has = (k) => areas.includes(k), want = {}, notes = wrote(found, about), offers = has('excuse') ? offersFor(about) : [], talk = [];
  const most = [10, 7, 5, 3][Math.min(3, about.round)], count = Math.max(3, most - Math.floor(Math.random() * 3));
  if (has('unwell')) talk.push('The person is unwell or in pain. No jokes and no exercise. Kindly tell them to rest today, and to see a doctor if it is strong or does not go away. Never name an illness or a medicine. Two short sentences.');
  else if (offers.length) {
    talk.push(`The person is trying to get out of exercising. Give a really funny, clever comeback to exactly what they said. ${any(ANGLES, 1)[0]} Tease the excuse, never their body, looks or weight.${about.round ? ` This is push-back number ${about.round + 1}: a completely new joke, no words from before, and say that you now offer something different and smaller.` : ''}${about.excuses.length ? ` Excuses from earlier days: ${JSON.stringify(about.excuses)}. Mention one only if it is the same excuse again.` : ''} End by asking for exactly ${count} of the move you chose: ${offers.map((m) => `${m} is "${OFFERS[m]}"`).join(', ')}. Two short, punchy sentences, at most 28 words in all. Mention no other number of exercises, and say the number only once. Never call them sir or madam.\nreason: why they want to skip. move: the one of these that suits this excuse best.`);
    Object.assign(want, { reason: pick(REASONS), move: pick(offers) });
  } else if (notes) talk.push(`${has('undo') ? 'You took back your last note and corrected it.' : 'You did what they asked.'} You wrote down exactly this: ${notes}. Tell them so as the coach who did it ("I wrote down", and "I changed" only for something that was changed), in one short, lively sentence, the way a friend says it, a little different each time. What they did is always "you" ("you ate", "you walked"), never "I ate". ${found.lost ? `You did not catch ${found.lost.map((k) => LOST[k]).join(' and ')}: ask them to say that part once more. ` : ''}${found.still ? `Their exercise week was NOT changed: ${found.still}. Say that plainly, and never say that you moved a day. ` : ''}Never read your notes out like a form, and never say the names of the notes. ${found.did?.some((d) => !d.id) ? `Then ask: do they want "${found.did.find((d) => !d.id).name}" as a daily habit?` : 'Then at most one short tip or cheer.'} You wrote, but the person ate, drank, slept and moved. Talk to them, never about them as "they". Never comment on their body or weight, never guess an illness, never claim anything else was done.`);
  else if (has('undo')) talk.push(about.last ? `You are taking back your last note: "${about.last}". Say so in one short sentence.` : 'There is nothing to take back today. Say so in one short sentence.');
  else if (has('agree')) talk.push('They agreed to do the exercise. One short, proud sentence that sends them off to start right now.');
  else if (found.open) talk.push('What they want to open is ready below. Say so in a few words.');
  else if (found.still) talk.push(`Their exercise week was not changed: ${found.still}. Say so in one short, friendly sentence, and that they can choose their days by telling you.`);
  else if (found.gone) talk.push(`Nothing was moved: ${found.gone}. Say so in one short, friendly sentence.`);
  else if (found.same) talk.push(`Nothing to change: ${found.same} is already like that. Say so in one short, friendly sentence.`);
  else if (areas.some((k) => WRITES.includes(k))) talk.push('You could not work out what to write down, or it is already like that. Ask them in one short sentence to say it once more, with how much or which day.');
  else talk.push(`Answer them in a friendly way, in two short sentences. If they ask about their day, their week or what to do, use only the facts here. If you do not know, say so. Never name an illness or a medicine for them. Facts: ${about.now || 'nothing is noted yet'}`);
  const turns = about.turns.length && !notes ? `\nThe talk so far: ${JSON.stringify(about.turns)}` : '';
  return {
    count,
    system: `You are a warm, funny coach inside a habit and exercise app, on a live voice call. The person speaks, and you do the work for them.${turns}\nsay: ${talk.join(' ')} Spoken words in casual, everyday ${language}, written in its own script; common English words are fine. You talk TO the person: call them "you". ${language === 'English' ? 'Say times the way people speak, like seven in the evening.' : 'Write every number in digits, like 7.'} No lists, emojis, dashes or symbols.${language === 'English' ? '' : ' say_english: the same words in natural English.'}`,
    schema: shape({ ...want, say: text, ...(language !== 'English' && { say_english: text }) }),
  };
}

// ---- The model's answer is checked here; nothing reaches the app unchecked. ----
const word = (x, n = 40) => String(x ?? '').trim().slice(0, n);
const clock = (t) => { const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(word(t, 8)); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };
const once = (list, key) => list.filter((x, i) => list.findIndex((y) => y[key] === x[key]) === i);
const days = (said) => { const t = String(said ?? '').toLowerCase(), named = /weekdays|week days/.test(t) ? [1, 2, 3, 4, 5] : /weekend/.test(t) ? [0, 6] : WEEK.map((d, i) => (t.includes(d.toLowerCase().slice(0, 3)) ? i : -1)).filter((i) => i >= 0); return named; };
const EVERY = [0, 1, 2, 3, 4, 5, 6];
const plural = (name) => (name.endsWith('s') ? name : `${name}s`);

export const tidyFood = (items) => (items ?? []).filter((f, i, all) => word(f.name) && all.findIndex((x) => x.name === f.name && x.count === f.count) === i).slice(0, 12).map((f) => {
  const food = { name: word(f.name), count: clamp(f.count, 0, 50) || 1, unit: word(f.unit, 16).replace(/^(piece|bowl|plate|cup|slice)s$/i, '$1').replace(/^glasses$/i, 'glass'), grams: clamp(Math.round(f.grams), 1, 1500) };
  if (/^(g|gm|grams?|ml)$/i.test(food.unit)) Object.assign(food, { unit: 'g', count: food.grams });
  return { ...food, protein: Math.round(clamp(f.protein_g, 0, food.grams * 0.4)), kcal: Math.round(clamp(f.kcal, 0, food.grams * 9)), ...typical(food), group: f.group, ...(MEALS.includes(f.meal) && { meal: f.meal }), ...(clock(f.time) && { time: clock(f.time) }) };
});

// The change they asked for, as the days that will be different.
function weekAfter({ do: what, from, to, days: named, training, time: said }, now) {
  const at = (d) => now.find((x) => x.day === d) ?? { training: 'rest', time: '' }, time = clock(said), next = {}, asked = days(named).map((d) => WEEK[d]), kind = Object.hasOwn(TRAINING, training) ? training : null;
  // "Make Friday leg day", with leg day on Wednesday, moves it.
  const same = kind && !['rest', 'coach picks'].includes(kind) ? now.filter((d) => d.training === kind).map((d) => d.day) : [], moved = what === 'change some days' && asked.length === 1 && same.length === 1 && !asked.includes(same[0]);
  const swap = kind && from !== to && WEEK.includes(to) && WEEK.includes(from) && at(from).training === kind; // it said so itself, whatever it called it
  const real = kind && !['rest', 'coach picks'].includes(kind); // "make Thursday push day" does not move leg day
  if (what === 'move a day' || moved || swap) {
    const old = !moved && WEEK.includes(from) && at(from).training !== 'rest' && (!real || at(from).training === kind) ? from : same[0], target = WEEK.includes(to) ? to : asked.find((d) => d !== old);
    if (!old && target && real && !same.length) return [{ day: (WEEK.indexOf(target) + 6) % 7, kind: TRAINING[kind], time: time || at(target).time }].filter((n) => kind !== at(target).training || n.time !== at(target).time); // it was on no day yet, so it starts there
    if (!old || !target || old === target) return [];
    next[old] = at(target).training === 'rest' ? { training: 'rest', time: '' } : at(target); // two exercise days change places
    next[target] = { training: at(old).training, time: time || at(old).time };
  } else {
    const list = asked.length ? asked : now.filter((d) => d.training !== 'rest').map((d) => d.day);
    if (what === 'choose the whole week' && asked.length) for (const d of WEEK) next[d] = { training: 'rest', time: '' };
    for (const d of list) { const t = kind && kind !== 'coach picks' ? kind : at(d).training !== 'rest' && kind !== 'coach picks' ? at(d).training : 'coach picks'; next[d] = { training: t, time: t === 'rest' ? '' : time || at(d).time }; }
  }
  return Object.entries(next).filter(([d, n]) => n.training !== at(d).training || n.time !== at(d).time).map(([d, n]) => ({ day: (WEEK.indexOf(d) + 6) % 7, kind: TRAINING[n.training], time: n.time }));
}

export function tidy(a, about, past = true) {
  const out = {}, put = (k, list) => { if (list?.length) out[k] = list; };
  // The amount must be in the habit's own unit; hours and minutes are changed into each other, anything else is not believed.
  const fits = (h, { amount, unit }) => (h.unit === 'time' ? 1 : unit === h.unit ? amount : h.unit === 'minute' && unit === 'hour' ? amount * 60 : h.unit === 'hour' && unit === 'minute' ? amount / 60 : 0);
  // The same words, or the habit the model named when the amount fits it.
  const stems = (s) => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 2 && w !== 'drink').map((w) => w.replace(/(ing|ed|es|s)$/, ''));
  const habitOf = (d) => about.habits.find((h) => h.id === d.id) ?? about.habits.find((h) => fits(h, d) > 0 && stems(h.name).some((w) => stems(word(d.name)).includes(w))) ?? about.habits.find((h) => h.name === d.habit && fits(h, d) > 0);
  put('did', once((a.did ?? []).filter((d) => d.amount > 0 && ((d.kind ?? 'other') === 'other' || (d.kind === 'gym' && /yoga|walk|run|cycl|medita|swim|danc/i.test(d.name)))).map((d) => {
    const h = habitOf(d), amount = Math.round(clamp(h ? fits(h, d) : d.amount, 0, 1000) * 2) / 2;
    return h ? { id: h.id, name: h.name, amount, unit: h.unit } : { id: null, name: word(d.name), amount: amount > 300 ? 1 : amount || 1, unit: UNITS.includes(d.unit) ? d.unit : 'time' };
  }).filter((d) => d.name && d.amount > 0 && !(!d.id && /^(no|not|skip\w*|miss\w*) /i.test(d.name)) && (d.id || !(a.moves ?? []).some((m) => NAME[m.move] && d.name.toLowerCase().includes(NAME[m.move].split(/[ -]/)[0])))), 'name'));
  put('food', tidyFood(a.food));
  const stem = (s) => s.toLowerCase().replace(/e?s$/, '');
  if (out.food && out.did) { out.did = out.did.filter((d) => d.id || !out.food.some((f) => stem(f.name) === stem(d.name))); if (!out.did.length) delete out.did; } // a food is not a habit as well
  if (a.meal) {
    const { from, to } = a.meal, noted = about.meals, time = clock(a.meal.time), next = MEALS.includes(to) ? to : '', only = word(a.meal.food).toLowerCase();
    const old = EATEN.includes(from) && from !== next ? from : '', here = noted.filter((m) => !old || m.meal === old), some = only && here.some((m) => m.foods.some((f) => f.toLowerCase() === only)) && here.some((m) => m.foods.length > 1) ? only : '';
    if (!noted.length || !here.length) out.gone = old ? `${old.toLowerCase()} is empty today` : 'no food is noted today';
    else if (next || time) out.meal = { from: old, to: next, food: some, time };
  }
  const value = (n) => (n > 0 ? String(Math.round(n * 10) / 10) : '');
  put('numbers', [...Object.entries(NUMBERS).map(([key, box]) => ({ key, value: value(a[box]) })), { key: 'pressure', value: a.pressure_upper > 0 && a.pressure_lower > 0 ? `${Math.round(a.pressure_upper)}/${Math.round(a.pressure_lower)}` : '' }].filter((n) => n.value));
  put('moves', once((a.moves ?? []).filter((m) => NAME[m.move] && m.count > 0).map((m) => ({ id: m.move, count: clamp(Math.round(m.count), 1, 1000), unit: m.unit === 'sets' && m.count > 8 ? 'times' : m.unit })), 'id')); // nobody does twenty sets
  put('habits', (a.habits ?? []).slice(0, 8).map((h) => {
    const twin = h.do === 'add' && about.habits.find((x) => x.name.toLowerCase() === word(h.name).toLowerCase()), old = twin || about.habits.find((x) => x.id === h.id), said = days(h.days), time = clock(h.time);
    if (h.do === 'add' && !twin) return word(h.name) && { do: 'add', id: null, name: word(h.name), amount: clamp(Math.round(h.amount), 1, 1000), unit: UNITS.includes(h.unit) ? h.unit : 'time', time, slot: SLOTS.includes(h.part) ? h.part : 'any', days: said.length ? said : EVERY };
    if (!old) return null;
    if (h.do === 'stop') return { do: 'stop', id: old.id, name: old.name };
    // what was not said stays as it is
    const amount = Math.round(h.amount) > 0 ? clamp(Math.round(h.amount), 1, 1000) : 0, slot = time ? 'any' : SLOTS.includes(h.part) && h.part !== 'any' ? h.part : '';
    const next = { do: 'change', id: old.id, name: word(h.name) || old.name, amount: amount || old.amount, unit: amount && UNITS.includes(h.unit) ? h.unit : old.unit, time: time || (slot && slot !== old.part ? '' : old.time), slot: slot || old.part, days: said.length ? said : days(old.days).length ? days(old.days) : EVERY };
    const before = { name: old.name, amount: old.amount, unit: old.unit, time: old.time, slot: old.part, days: days(old.days).length ? days(old.days) : EVERY };
    return Object.keys(before).every((k) => String(before[k]) === String(next[k])) ? void (out.same = `the habit "${old.name}"`) : next; // nothing would be different
  }).filter(Boolean));
  if (a.week) { // nothing to change is said out loud, or the coach would repeat the wish as if it were done
    put('week', weekAfter(a.week, about.week ?? []));
    const { training: t, do: what } = a.week, named = (k) => Object.hasOwn(TRAINING, k) && !['rest', 'coach picks'].includes(k), has = (about.week ?? []).some((d) => (named(t) ? d.training === t : d.training !== 'rest'));
    if (!out.week) out.still = what === 'move a day' && !has ? `there is no ${named(t) ? `${t} day` : 'exercise day'} in your week yet` : 'your week is already like that, or the day was not clear';
  }
  if ((out.did || out.food || out.moves) && a.day === 'yesterday' && past) out.yesterday = true;
  if (a.start) out.open = opened(a);
  return out;
}
function opened({ start, minutes, km, times, exercise, look_at: page }) {
  const whole = (n, high) => (n > 0 ? clamp(Math.round(n), 1, high) : 0);
  if (Object.hasOwn(OUTSIDE, start)) {
    const far = whole(km, 300), long = far ? 0 : whole(minutes, 600);
    return { href: `/move#${start}${far ? `:${far}km` : long ? `:${long}m` : ''}`, name: `Start a ${far ? `${far} km ` : long ? `${long} minute ` : ''}${OUTSIDE[start]}` };
  }
  if (NAME[exercise] && (start === 'exercise' || page === 'none')) { const n = whole(times, 50); return { href: `/live#${exercise}${n ? `:${n}` : ''}`, name: `Start ${n ? `${n} ` : ''}${plural(NAME[exercise])}` }; }
  return PAGES[page] ? { href: PAGES[page], name: `Open ${page}` } : undefined;
}
// "Yes, fine": the exercise that was offered last, ready to start.
export const agreed = ({ offered }, count) => { const move = offered.at(-1); return move ? { href: `/live#${move}:${count}`, name: `Start ${count} ${OFFERS[move]}` } : undefined; };
export const excuseOf = (a, count) => (Object.hasOwn(OFFERS, a.move) ? { reason: REASONS.includes(a.reason) ? a.reason : 'other', move: a.move, moveName: OFFERS[a.move], count } : undefined);

// Only what the coach needs, cut to size.
export function readAbout(raw) {
  let a = {};
  try { a = JSON.parse(raw || '{}') ?? {}; } catch { /* treated as empty */ }
  const list = (x, n) => (Array.isArray(x) ? x.slice(-n) : []);
  return {
    habits: list(a.habits, 40).map((h) => ({ id: word(h?.id, 8), name: word(h?.name), amount: clamp(h?.amount, 0, 1000), unit: word(h?.unit, 10), time: clock(h?.time), part: SLOTS.includes(h?.part) ? h.part : 'any', days: list(h?.days, 7).length === 7 ? 'every day' : list(h?.days, 7).map((d) => WEEK[d]).filter(Boolean).join(', ') })).filter((h) => /^h\d{1,6}$/.test(h.id)),
    week: list(a.week, 7).map((d) => ({ day: d?.day >= 0 && d.day < 7 ? WEEK[(d.day + 1) % 7] : '', training: Object.keys(TRAINING).find((k) => TRAINING[k] === d?.kind) ?? 'rest', time: clock(d?.time) })).filter((d) => d.day),
    weekday: WEEK[a.weekday] ?? '', // week days count from Monday here, as in the app; habit days from Sunday
    meals: list(a.meals, 12).map((m) => ({ meal: word(m?.meal, 12), time: clock(m?.time), foods: list(m?.foods, 12).map((f) => word(f)).filter(Boolean) })).filter((m) => EATEN.includes(m.meal)),
    todo: list(a.todo, 12).map((id) => NAME[id]).filter(Boolean),
    excuses: list(a.excuses, 5).map((e) => ({ day: word(e?.day, 12), said: word(e?.said, 120) })),
    offered: list(a.offered, 20).filter((m) => typeof m === 'string' && Object.hasOwn(OFFERS, m)),
    round: clamp(Math.floor(a.round), 0, 20),
    count: clamp(Math.round(a.count), 0, 50) || 5,
    last: word(a.last, 160),
    now: word(a.now, 1100),
    turns: list(a.turns, 6).map((t) => ({ who: t?.who === 'coach' ? 'coach' : 'person', said: word(t?.said, 300) })),
  };
}
