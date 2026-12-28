// Food: a tiffin carrier with a tier for each meal, filled by voice or photo.
import { everything, keepFresh } from '/all.js';
import { esc, post, thali } from '/bits.js';
import { addHabit, change, dayKey, habitsOn, stroke, timeText } from '/habits.js';
import { addMeal, dropMeal, eaten, eatenAt, fedBy, food, habitFor, helpWith, latest, mealName, mealOf, MEALS, missing, moveBack, moveMeal } from '/keep.js';
import { showNext } from '/then.js';

const $ = (id) => document.getElementById(id), count = (f) => (f.unit === 'g' ? `${f.grams} g` : `${+f.count.toFixed(1)} ${f.unit}${f.count > 1 && /^(piece|bowl|glass|plate|cup|slice|spoon)$/.test(f.unit) ? (f.unit === 'glass' ? 'es' : 's') : ''}`);
const clockNow = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
let found = [], fresh = '', gone = null;

function tier(name, meals) {
  const items = meals.flatMap((m) => m.items), grams = items.reduce((n, f) => n + f.grams, 0), protein = items.reduce((n, f) => n + f.protein, 0);
  const heap = items.map((f) => `<i class="${esc(f.group)}" style="flex-grow:${Math.max(0.12, f.grams / grams).toFixed(2)}"></i>`).join('');
  return `<section class="tier ${items.length ? 'full' : ''} ${meals.some((m) => m.id === fresh) ? 'fresh' : ''}"><div class="heap" aria-hidden="true">${heap}</div><div class="box"><h3>${name}</h3>${items.length ? `<span class="sum">${protein} g protein</span>${meals.map((m) => `<button type="button" class="ate" data-move="${esc(m.id)}" aria-label="Move ${esc(m.items.map((f) => f.name).join(', '))} or change the time, now ${timeText(eatenAt(m))}"><time>${timeText(eatenAt(m))}</time><span>Move or change time</span></button><ul>${m.items.map((f, i) => `<li><b>${esc(f.name)}</b><span>${esc(count(f))}</span><button type="button" data-off="${esc(m.id)} ${i}" aria-label="Take off ${esc(f.name)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16"/></svg></button></li>`).join('')}</ul>${m.photo ? '<small>A guess from your photo</small>' : ''}`).join('')}` : '<span class="sum">empty</span>'}</div></section>`;
}
function draw() {
  const all = everything(), { today, need } = all, plate = eaten(all.food, today), low = missing(plate, need), meals = all.food.days[today] ?? [], kg = latest(all.health, 'weight')?.value;
  $('total').textContent = plate.any ? `${plate.protein} g protein` : 'What did you eat?';
  $('need').textContent = `You need about ${need} g a day${kg ? ` at ${kg} kg` : ''}.`;
  $('bar').firstChild.style.width = `${Math.min(100, (plate.protein / need) * 100)}%`;
  $('tiffin').innerHTML = `<svg class="grip" viewBox="0 0 300 62" preserveAspectRatio="none" aria-hidden="true"><path d="M20 62V30Q20 12 42 12H258Q280 12 280 30V62"/><path class="hold" d="M104 12H196"/></svg>${[...(meals.some((m) => mealOf(m) === 'Late night') ? ['Late night'] : []), ...MEALS].map((name) => tier(name, meals.filter((m) => mealOf(m) === name))).join('')}`;
  $('kcal').textContent = plate.any ? `About ${plate.kcal.toLocaleString('en-IN')} kcal so far. Protein and kcal are estimates from usual home portions.` : '';
  const key = low[0], name = key && habitFor(key), have = name && habitsOn(all.book, today).some((h) => h.name === name);
  $('low').textContent = !plate.any ? 'Your plate fills up as the day goes on' : key ? `${helpWith(low).replace(/^./, (c) => c.toUpperCase())} will help` : 'Your plate looks good';
  $('plate').innerHTML = thali(plate.bowls);
  $('help').innerHTML = plate.any && key ? (have ? `<p>“${name}” is in your habits. <a class="link" href="/today">See your habits</a></p>` : `<p>Want to be reminded every day?</p><button type="button" class="btn sun" data-habit="${name}">Make it a habit</button>`) : '';
  showNext($('then'), 'food');
}
const tell = (words) => { $('said').innerHTML = words; };
// Food from a photo keeps habits too; what is said out loud does that on Speak (agent.js).
function kept() {
  const today = dayKey(), names = change((b) => fedBy(b, found, mealName(new Date().getHours()), today).map(([h, n]) => { stroke(b, h.id, today, n); return h.name; }));
  tell(names.length ? `Also marked in your <a class="link" href="/today">habits</a>: ${esc(names.join(', '))}.` : '');
}
$('main').onclick = (e) => {
  const b = e.target.closest('[data-off], [data-habit], [data-back], [data-move]');
  if (!b) return;
  const today = dayKey();
  if (b.dataset.move) return place(b.dataset.move);
  fresh = '';
  tell('');
  if (b.dataset.off) {
    const [id, i] = b.dataset.off.split(' ');
    food.change((k) => {
      const meal = k.days[today]?.find((m) => m.id === id);
      if (!meal?.items[i]) return;
      gone = { day: today, before: structuredClone(meal), made: null };
      tell(`${esc(meal.items[i].name)} is off your plate. <button type="button" class="link" data-back>Undo</button>`);
      meal.items.splice(i, 1);
      if (!meal.items.length) dropMeal(k, today, id);
    });
  }
  if ('back' in b.dataset && gone) { food.change((k) => moveBack(k, gone)); fresh = gone.before.id; gone = null; }
  if (b.dataset.habit) change((k) => addHabit(k, { name: b.dataset.habit, amount: 1, unit: 'time', slot: 'any' }, today));
  draw();
};

// ---- Breakfast at one in the afternoon: another meal, another time ----
let moving = null; // { id, meal, own } own: the person chose the meal, so a new time no longer changes it
function place(id) {
  const m = food.load().days[dayKey()]?.find((x) => x.id === id);
  if (!m) return;
  moving = { id, meal: mealOf(m), own: !!m.meal, was: m };
  $('form').innerHTML = `${m.items.length > 1 ? `<fieldset class="which"><legend>What do you want to move?</legend>${m.items.map((f, i) => `<label><input type="checkbox" name="item" value="${i}" checked> ${esc(f.name)}</label>`).join('')}</fieldset>` : `<p class="one">${esc(m.items[0].name)}</p>`}
    <div class="picks four" role="group" aria-label="Which meal was it?">${MEALS.map((name) => `<button type="button" data-meal="${name}" aria-pressed="${name === moving.meal}"><b>${name}</b></button>`).join('')}</div>
    <label class="time">I ate it at <input type="time" id="ate" value="${eatenAt(m)}" required></label><p id="lack" class="miss" role="status"></p><button class="btn">Save</button>`;
  $('place').showModal();
}
const press = () => { for (const b of $('form').querySelectorAll('[data-meal]')) b.setAttribute('aria-pressed', String(b.dataset.meal === moving.meal)); };
$('form').addEventListener('click', (e) => { const b = e.target.closest('[data-meal]'); if (b) { Object.assign(moving, { meal: b.dataset.meal, own: true }); press(); } });
$('form').addEventListener('input', (e) => { if (e.target.id === 'ate' && e.target.value && !moving.own) { moving.meal = mealName(+e.target.value.slice(0, 2)); press(); } $('lack').textContent = ''; });
$('form').onsubmit = (e) => {
  e.preventDefault();
  const boxes = [...$('form').querySelectorAll('[name="item"]')], only = boxes.filter((x) => x.checked).map((x) => +x.value), { id, meal, own, was } = moving;
  if (boxes.length && !only.length) { $('lack').textContent = 'Tick at least one food.'; return; }
  const time = $('ate').value, moved = meal !== mealOf(was);
  $('place').close();
  if (!moved && time === eatenAt(was)) return;
  gone = food.change((k) => moveMeal(k, dayKey(), id, { time: time === eatenAt(was) ? undefined : time, meal: own ? meal : undefined }, boxes.length ? only : undefined));
  if (!gone) return draw();
  fresh = gone.made ?? id;
  tell(`${moved ? `Moved to ${meal.toLowerCase()}` : `Time changed to ${timeText(time)}`}. <button type="button" class="link" data-back>Undo</button>`);
  draw();
};
$('place').querySelector('[data-close]').onclick = () => $('place').close();

// ---- A photo of the plate ----
async function smaller(file) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }), scale = Math.min(1, 1280 / Math.max(picture.width, picture.height)), canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale); canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height); // a fresh copy, so the place and time inside the photo are not sent
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.82));
}
$('snap').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  $('snap').disabled = true; $('snap').textContent = 'Looking…';
  const note = $('note').textContent;
  try {
    const form = new FormData();
    form.append('photo', await smaller(file).catch(() => { throw new Error('This phone cannot open that photo. Try another one.'); }), 'plate.jpg');
    ({ items: found } = await post('/api/photo', form));
    if (!found.length) throw new Error('I see no food in that photo. Try again from above, or say it.');
    guess();
    $('sheet').showModal();
    $('note').className = 'fine';
  } catch (error) { $('note').textContent = error.message; $('note').className = 'fine bad'; setTimeout(() => { $('note').textContent = note; $('note').className = 'fine'; }, 9000); } finally { $('snap').disabled = false; $('snap').textContent = 'Take a photo'; }
};
function guess() {
  $('found').innerHTML = found.map((f, i) => `<div class="guess"><div><b>${esc(f.name)}</b><br><span class="quiet">${f.protein} g protein</span></div><div class="step"><button type="button" data-i="${i}" data-by="-1" aria-label="Less ${esc(f.name)}">−</button><output>${esc(count(f))}</output><button type="button" data-i="${i}" data-by="1" aria-label="More ${esc(f.name)}">+</button></div></div>`).join('') + `<div class="end"><p class="quiet">This is a guess from the photo. Change what is wrong; go below one to take it off.</p><button type="button" class="btn" id="keep" ${found.length ? '' : 'disabled'}>Add to my plate</button></div>`;
}
$('found').onclick = (e) => {
  const b = e.target.closest('button');
  if (b?.id === 'keep') { food.change((k) => { fresh = addMeal(k, dayKey(), found, new Date().getHours(), { time: clockNow() }); k.days[dayKey()].find((m) => m.id === fresh).photo = true; }); kept(); $('sheet').close(); draw(); return; }
  if (!b) return;
  const i = +b.dataset.i, f = found[i], step = f.unit === 'g' ? 25 : f.count % 1 ? 0.5 : 1, now = f.count + step * b.dataset.by;
  if (now < Math.min(step, 1)) found.splice(i, 1); else { const k = now / f.count; Object.assign(f, { count: now, grams: Math.round(f.grams * k), protein: Math.round(f.protein * k), kcal: Math.round(f.kcal * k) }); }
  guess();
  $('found').querySelector(`[data-i="${i}"][data-by="${b.dataset.by}"]`)?.focus();
};
$('cancel').onclick = () => $('sheet').close();
draw();
keepFresh(draw);
