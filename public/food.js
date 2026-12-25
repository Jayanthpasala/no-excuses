// Food: a plate that fills up, by voice or photo.
import { everything, keepFresh } from '/all.js';
import { esc, post, thali } from '/bits.js';
import { addHabit, change, dayKey, habitsOn } from '/habits.js';
import { addMeal, dropMeal, eaten, food, habitFor, helpWith, latest, mealName, missing } from '/keep.js';

const $ = (id) => document.getElementById(id), count = (f) => (f.unit === 'g' ? `${f.grams} g` : `${+f.count.toFixed(1)} ${f.unit}${f.count > 1 && /^(piece|bowl|glass|plate|cup|slice|spoon)$/.test(f.unit) ? (f.unit === 'glass' ? 'es' : 's') : ''}`);
let found = [], said = '';

function draw() {
  const all = everything(), { today, need } = all, plate = eaten(all.food, today), low = missing(plate, need), meals = all.food.days[today] ?? [], kg = latest(all.health, 'weight')?.value;
  $('total').textContent = plate.any ? `${plate.protein} g protein` : 'What did you eat?';
  $('need').textContent = plate.any ? `You need about ${need} g a day${kg ? ` at ${kg} kg` : ''}. ${low.length ? `Next, ${helpWith(low)}.` : 'Your plate looks good.'}` : 'Say it like you would tell a friend. The plate fills up as the day goes on.';
  $('plate').innerHTML = thali(plate.bowls);
  $('kcal').textContent = plate.any ? `about ${plate.kcal.toLocaleString('en-IN')} kcal` : '';
  $('meals').innerHTML = (said ? `<p class="lead" role="status">${said}</p>` : '') + (meals.map((m) => `<div class="meal"><b>${mealName(m.at)}</b><span>${m.items.reduce((n, f) => n + f.protein, 0)} g</span><button type="button" class="link" data-drop="${m.id}" aria-label="Remove ${mealName(m.at).toLowerCase()}">Remove</button><small>${m.items.map((f) => esc(`${f.name}, ${count(f)}`)).join('; ')}${m.photo ? '. A guess from your photo' : ''}</small></div>`).join('') || '<p class="lead">Nothing noted yet today.</p>') + (meals.length ? '<p class="quiet small">Protein and kcal are estimates from usual home portions.</p>' : '');
  const key = low[0], name = key && habitFor(key), have = name && habitsOn(all.book, today).some((h) => h.name === name);
  $('help').innerHTML = plate.any && key ? `<div class="next"><p class="big">${helpWith(low).replace(/^./, (c) => c.toUpperCase())} will help.</p>${have ? '<a class="btn" href="/today.html">It is in your habits</a>' : `<button type="button" class="btn" data-habit="${name}">Make it a habit</button>`}</div>` : '';
  said = '';
}
$('main').onclick = (e) => {
  const b = e.target.closest('[data-drop], [data-habit], [data-back]');
  if (!b) return;
  const today = dayKey();
  if (b.dataset.drop) { gone = structuredClone(food.load().days[today].find((m) => m.id === b.dataset.drop)); food.change((k) => dropMeal(k, today, b.dataset.drop)); said = 'Removed. <button type="button" class="link" data-back>Undo</button>'; }
  if ('back' in b.dataset && gone) { food.change((k) => { (k.days[today] ??= []).push(gone); k.days[today].sort((x, y) => x.at - y.at); }); gone = null; }
  if (b.dataset.habit) { change((k) => addHabit(k, { name: b.dataset.habit, amount: 1, unit: 'time', slot: 'any' }, today)); said = `“${b.dataset.habit}” is in your habits.`; }
  draw();
};
let gone = null;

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
    $('note').className = 'quiet small';
  } catch (error) { $('note').textContent = error.message; $('note').className = 'wrong small'; setTimeout(() => { $('note').textContent = note; $('note').className = 'quiet small'; }, 9000); } finally { $('snap').disabled = false; $('snap').textContent = 'Take a photo'; }
};
function guess() {
  $('found').innerHTML = found.map((f, i) => `<div class="guess"><div><b>${esc(f.name)}</b><br><span class="quiet">${f.protein} g protein</span></div><div class="step"><button type="button" data-i="${i}" data-by="-1" aria-label="Less ${esc(f.name)}">−</button><output>${esc(count(f))}</output><button type="button" data-i="${i}" data-by="1" aria-label="More ${esc(f.name)}">+</button></div></div>`).join('') + `<div class="end"><p class="quiet">This is a guess from the photo. Change what is wrong; go below one to take it off.</p><button type="button" class="btn" id="keep" ${found.length ? '' : 'disabled'}>Add to my plate</button></div>`;
}
$('found').onclick = (e) => {
  const b = e.target.closest('button');
  if (b?.id === 'keep') { food.change((k) => { const id = addMeal(k, dayKey(), found, new Date().getHours()); k.days[dayKey()].find((m) => m.id === id).photo = true; }); $('sheet').close(); draw(); return; }
  if (!b) return;
  const i = +b.dataset.i, f = found[i], step = f.unit === 'g' ? 25 : f.count % 1 ? 0.5 : 1, now = f.count + step * b.dataset.by;
  if (now < Math.min(step, 1)) found.splice(i, 1); else { const k = now / f.count; Object.assign(f, { count: now, grams: Math.round(f.grams * k), protein: Math.round(f.protein * k), kcal: Math.round(f.kcal * k) }); }
  guess();
  $('found').querySelector(`[data-i="${i}"][data-by="${b.dataset.by}"]`)?.focus();
};
$('cancel').onclick = () => $('sheet').close();
draw();
keepFresh(draw);
