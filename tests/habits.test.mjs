import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addHabit, amountText, change, dayKey, editHabit, emptyBook, goalOf, habitsOn, load, nextUp, READY, removeHabit, setDone, setHabitTime, stateOn, streak, stroke, strokeOf, strokes, timeText, weekday } from '../public/habits.js';

const D = '2026-12-25'; // a Friday
const box = (start = {}) => { const m = { ...start }; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, m }; };
const one = (extra = {}, from = D) => { const b = emptyBook(); const id = addHabit(b, { name: 'Walk', amount: 1, unit: 'time', slot: 'any', ...extra }, from); return [b, b.habits[0], id]; };
const mark = (b, id, from, pattern) => [...pattern].forEach((c, i) => { if (c === 'x') stroke(b, id, addDays(from, i), 99); if (c === 'h') stroke(b, id, addDays(from, i), 1); });

test('days are calendar days, across months, years and leap days', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(weekday(D), 5);
  assert.equal(dayKey(new Date(2026, 11, 25, 0, 5)), D);
  assert.equal(dayKey(new Date(2026, 11, 25, 23, 55)), D);
});

test('no habit needs more than ten strokes, and strokes add up to the amount', () => {
  for (let a = 1; a <= 200; a++) { assert.ok(a / strokeOf(a) <= 10, String(a)); assert.equal((a / strokeOf(a)) % 1, 0, String(a)); }
  for (const [, list] of READY) for (const h of list) assert.ok(goalOf(h) <= 10 && h.name, h.name);
  const names = READY.flatMap(([, l]) => l.map((h) => h.name));
  assert.equal(new Set(names).size, names.length);
  assert.equal(amountText({ amount: 1, unit: 'time' }), 'Once');
  assert.equal(amountText({ amount: 8, unit: 'glass' }), '8 glasses');
});

test('a day is full, half, missed, open or off', () => {
  const [b, h, id] = one({ amount: 3, days: [5, 6] });
  assert.equal(stateOn(b, h, D, D), 'open');
  stroke(b, id, D);
  assert.equal(stateOn(b, h, D, D), 'half');
  stroke(b, id, D, 9);
  assert.equal(strokes(b, h, D), 3);
  assert.equal(stateOn(b, h, D, D), 'full');
  assert.equal(stateOn(b, h, addDays(D, 1), addDays(D, 5)), 'missed');
  assert.equal(stateOn(b, h, addDays(D, 2), addDays(D, 5)), 'off');
  assert.equal(stateOn(b, h, addDays(D, -1), D), 'off');
  stroke(b, id, D, -9);
  assert.equal(stateOn(b, h, D, D), 'open');
});

test('one missed day keeps the streak, two in a row end it, a half day saves it', () => {
  const run = (p) => { const from = addDays(D, 1 - p.length); const [b, h, id] = one({ amount: 2 }, from); mark(b, id, from, p); return streak(b, h, D); };
  assert.equal(run('xxx').run, 3);
  assert.deepEqual(run('xxx.'), { run: 3, atRisk: false }); // today is not over
  assert.deepEqual(run('xx..'), { run: 2, atRisk: true });
  assert.equal(run('xx.x').run, 3);
  assert.equal(run('xx..x').run, 1);
  assert.equal(run('xx.h.x').run, 3);
  assert.equal(run('...').run, 0);
});

test('days that are not planned do not break a streak', () => {
  const from = addDays(D, -14), [b, h, id] = one({ days: [5] }, from);
  for (const back of [14, 7, 0]) stroke(b, id, addDays(D, -back));
  assert.equal(streak(b, h, D).run, 3);
});

test('changing a habit leaves the past as it was', () => {
  const from = addDays(D, -2), [b, h, id] = one({ amount: 30, unit: 'minute', days: [3] }, from);
  stroke(b, id, D, 1); // not planned, but noted
  mark(b, id, from, 'x');
  editHabit(b, id, { name: 'Walk', amount: 60, unit: 'minute', slot: 'any', days: [0, 1, 2, 3, 4, 5, 6] }, D);
  assert.equal(stateOn(b, h, from, D), 'full');
  assert.equal(stateOn(b, h, addDays(D, -1), D), 'off');
  assert.equal(stateOn(b, h, D, D), 'half');
  removeHabit(b, id, D);
  assert.equal(habitsOn(b, D).length, 0);
  assert.equal(stateOn(b, h, from, D), 'full');
});

test('what to do now follows the time of day', () => {
  const b = emptyBook(), add = (name, slot) => addHabit(b, { name, amount: 1, unit: 'time', slot }, D);
  add('m', 'morning'); add('any', 'any'); add('n', 'night'); add('e', 'evening');
  assert.equal(nextUp(b, D, 8).name, 'm');
  assert.equal(nextUp(b, D, 18).name, 'e');
  assert.equal(nextUp(b, D, 13).name, 'm'); // late, still open
  stroke(b, 'h1', D);
  assert.equal(nextUp(b, D, 13).name, 'any');
  for (const id of ['h2', 'h3', 'h4']) stroke(b, id, D);
  assert.equal(nextUp(b, D, 13), undefined);
});

test('the book is kept, and a damaged one is put aside, not lost', () => {
  const s = box();
  change((b) => addHabit(b, { name: ' Yoga ', amount: 20, unit: 'minute', slot: 'morning' }, D), s);
  assert.equal(load(s).habits[0].name, 'Yoga');
  const bad = box({ habits: '{oops' });
  assert.deepEqual(load(bad), emptyBook());
  assert.equal(bad.m['habits.broken'], '{oops');
});

test('a camera set adds one set of exercise, up to the goal', () => {
  const s = box();
  assert.equal(setDone(s, D), undefined);
  change((b) => addHabit(b, READY[0][1][0], D), s);
  for (let i = 1; i <= 3; i++) { assert.equal(setDone(s, D), 'Exercise'); assert.equal(strokes(load(s), load(s).habits[0], D), i); }
  assert.equal(setDone(s, D), undefined);
});
test('no ready habit comes with a time; the person sets their own, and it orders the day', () => {
  for (const [, list] of READY) for (const h of list) { assert.equal(h.slot, 'any', h.name); assert.equal(h.time, undefined); }
  const b = emptyBook(), add = (name) => addHabit(b, { name, amount: 1, unit: 'time', slot: 'any' }, D), late = add('late'), soon = add('soon'), free = add('free');
  setHabitTime(b, late, '21:30'); setHabitTime(b, soon, '06:15');
  assert.deepEqual(habitsOn(b, D).map((h) => h.name), ['soon', 'free', 'late']); assert.equal(b.habits[0].slot, 'night');
  setHabitTime(b, late, ''); assert.deepEqual([b.habits[0].slot, b.habits[0].time], ['any', undefined]); assert.ok(free);
  assert.deepEqual(['00:05', '06:15', '12:00', '18:30'].map(timeText), ['12:05 AM', '6:15 AM', '12:00 PM', '6:30 PM']);
});
test('times we gave to old habits are taken back once; times the person chose stay', () => {
  const old = { v: 1, log: {}, habits: [{ id: 'h1', name: 'Walk', amount: 30, unit: 'minute', slot: 'evening', plan: [], from: D }, { id: 'h2', name: 'Walk', amount: 30, unit: 'minute', slot: 'morning', plan: [], from: D }] };
  assert.deepEqual(load(box({ habits: JSON.stringify(old) })).habits.map((h) => h.slot), ['any', 'morning']);
  assert.equal(load(box({ habits: JSON.stringify({ ...old, ownTimes: true }) })).habits[0].slot, 'evening');
});
