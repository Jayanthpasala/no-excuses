// Food: a tiffin carrier with a tier for each meal, filled by voice or photo.
import { everything, keepFresh } from '/all.js';
import { esc, post, thali } from '/bits.js';
import { addHabit, change, dayKey, habitsOn } from '/habits.js';
import { addMeal, dropMeal, eaten, food, habitFor, helpWith, latest, mealName, missing } from '/keep.js';

const $ = (id) => document.getElementById(id), count = (f) => (f.unit === 'g' ? `${f.grams} g` : `${+f.count.toFixed(1)} ${f.unit}${f.count > 1 && /^(piece|bowl|glass|plate|cup|slice|spoon)$/.test(f.unit) ? (f.unit === 'glass' ? 'es' : 's') : ''}`);
const TIERS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
let found = [], fresh = '', gone = null;

function tier(name, meals) {
  const items = meals.flatMap((m) => m.items.map((f, i) => ({ f, i, id: m.id }))), grams = items.reduce((n, { f }) => n + f.grams, 0), protein = items.reduce((n, { f }) => n + f.protein, 0);
  const heap = items.map(({ f }) => `<i class="${esc(f.group)}" style="flex-grow:${Math.max(0.12, f.grams / grams).toFixed(2)}"></i>`).join('');
  return `<section class="tier ${items.length ? 'full' : ''} ${meals.some((m) => m.id === fresh) ? 'fresh' : ''}"><div class="heap" aria-hidden="true">${heap}</div><div class="box"><h3>${name}</h3>${items.length ? `<span class="sum">${protein} g protein</span><ul>${items.map(({ f, i, id }) => `<li><b>${esc(f.name)}</b><span>${esc(count(f))}</span><button type="button" data-off="${esc(id)} ${i}" aria-label="Take off ${esc(f.name)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16"/></svg></button></li>`).join('')}</ul>${meals.some((m) => m.photo) ? '<small>A guess from your photo</small>' : ''}` : '<span class="sum">empty</span>'}</div></section>`;
}
function draw() {
  const all = everything(), { today, need } = all, plate = eaten(all.food, today), low = missing(plate, need), meals = all.food.days[today] ?? [], kg = latest(all.health, 'weight')?.value;
  $('total').textContent = plate.any ? `${plate.protein} g protein` : 'What did you eat?';
  $('need').textContent = `You need about ${need} g a day${kg ? ` at ${kg} kg` : ''}.`;
  $('bar').firstChild.style.width = `${Math.min(100, (plate.protein / need) * 100)}%`;
  $('tiffin').innerHTML = `<svg class="grip" viewBox="0 0 300 62" preserveAspectRatio="none" aria-hidden="true"><path d="M20 62V30Q20 12 42 12H258Q280 12 280 30V62"/><path class="hold" d="M104 12H196"/></svg>${[...(meals.some((m) => mealName(m.at) === 'Late night') ? ['Late night'] : []), ...TIERS].map((name) => tier(name, meals.filter((m) => mealName(m.at) === name))).join('')}`;
  $('kcal').textContent = plate.any ? `About ${plate.kcal.toLocaleString('en-IN')} kcal so far. Protein and kcal are estimates from usual home portions.` : '';
  const key = low[0], name = key && habitFor(key), have = name && habitsOn(all.book, today).some((h) => h.name === name);
  $('low').textContent = !plate.any ? 'Your plate fills up as the day goes on' : key ? `${helpWith(low).replace(/^./, (c) => c.toUpperCase())} will help` : 'Your plate looks good';
  $('plate').innerHTML = thali(plate.bowls);
  $('help').innerHTML = plate.any && key ? (have ? `<p>“${name}” is in your habits. <a class="link" href="/today.html">See your habits</a></p>` : `<p>Want to be reminded every day?</p><button type="button" class="btn sun" data-habit="${name}">Make it a habit</button>`) : '';
}
const tell = (words) => { $('said').innerHTML = words; };
$('main').onclick = (e) => {
  const b = e.target.closest('[data-off], [data-habit], [data-back]');
  if (!b) return;
  const today = dayKey();
  fresh = '';
  tell('');
  if (b.dataset.off) {
    const [id, i] = b.dataset.off.split(' ');
    food.change((k) => {
      const meal = k.days[today]?.find((m) => m.id === id);
      if (!meal?.items[i]) return;
      gone = structuredClone(meal);
      tell(`${esc(meal.items[i].name)} is off your plate. <button type="button" class="link" data-back>Undo</button>`);
      meal.items.splice(i, 1);
      if (!meal.items.length) dropMeal(k, today, id);
    });
  }
  if ('back' in b.dataset && gone) { food.change((k) => { k.days[today] = [...(k.days[today] ?? []).filter((m) => m.id !== gone.id), gone].sort((x, y) => x.at - y.at); }); fresh = gone.id; gone = null; }
  if (b.dataset.habit) change((k) => addHabit(k, { name: b.dataset.habit, amount: 1, unit: 'time', slot: 'any' }, today));
  draw();
};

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
  if (b?.id === 'keep') { food.change((k) => { fresh = addMeal(k, dayKey(), found, new Date().getHours()); k.days[dayKey()].find((m) => m.id === fresh).photo = true; }); $('sheet').close(); draw(); return; }
  if (!b) return;
  const i = +b.dataset.i, f = found[i], step = f.unit === 'g' ? 25 : f.count % 1 ? 0.5 : 1, now = f.count + step * b.dataset.by;
  if (now < Math.min(step, 1)) found.splice(i, 1); else { const k = now / f.count; Object.assign(f, { count: now, grams: Math.round(f.grams * k), protein: Math.round(f.protein * k), kcal: Math.round(f.kcal * k) }); }
  guess();
  $('found').querySelector(`[data-i="${i}"][data-by="${b.dataset.by}"]`)?.focus();
};
$('cancel').onclick = () => $('sheet').close();
draw();
keepFresh(draw);
