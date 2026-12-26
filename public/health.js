// Health: a lab report in simple words, and the few numbers worth writing down.
import { everything, keepFresh } from '/all.js';
import { esc, lang, langName, post } from '/bits.js';
import { dayKey } from '/habits.js';
import { addNumber, health, latest, NUMBERS } from '/keep.js';
import { hush, play, wake } from '/sound.js';

const $ = (id) => document.getElementById(id), PLAY = '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg></i>';
const date = (k, year) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', ...(year && { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(`${k}T00:00Z`));
let voice = null; // the spoken explanation, kept only while this page is open

// The normal part is always the middle of the line, so one look is enough.
function scale(t) {
  const { value, low, high } = t, span = low !== undefined && high !== undefined ? high - low : (high ?? low) * 0.6 || 1, from = Math.min(value, low ?? high - span) - span * 0.35, to = Math.max(value, high ?? low + span) + span * 0.35, at = (x) => Math.max(0, Math.min(100, ((x - from) / (to - from)) * 100)), bad = t.flag !== 'fine';
  return `<div class="test"><div class="head"><h3>${esc(t.name)}</h3><b class="${bad ? 'miss' : ''}">${esc(value)} ${esc(t.unit)}</b></div><div class="scale"><i style="left:${low === undefined ? 0 : at(low)}%;right:${high === undefined ? 0 : 100 - at(high)}%"></i><u class="${bad ? 'bad' : ''}" style="left:${at(value)}%"></u></div><div class="ends"><span>${{ low: 'Low', high: 'High', fine: 'In range' }[t.flag]}</span><span>Normal ${esc(t.range)}</span></div>${t.about ? `<p>${esc(t.about)}</p>` : ''}</div>`;
}

function draw() {
  const { health: book, today } = everything(), r = book.report, off = r?.tests.filter((t) => t.flag === 'low' || t.flag === 'high') ?? [], rest = r?.tests.filter((t) => t.flag === 'fine' || t.flag === 'unknown') ?? [], words = ['', 'One thing', 'Two things', 'Three things', 'Four things', 'Five things'];
  $('report').innerHTML = !r ? `<h1>Understand your lab report</h1><p class="lead">Take a photo of it. You get every result against its normal range, in simple words, and you can hear it in ${esc(langName())}.</p><button type="button" class="btn wide" data-act="add">Add a lab report</button><button type="button" class="link" data-act="sample">Try it with a made-up report</button><p class="quiet small">We ask before anything is sent. This explains a report. It is not a diagnosis.</p>`
    : `<h1>${off.length ? `${words[off.length] ?? `${off.length} things`} to ask your doctor` : 'Every compared result is in its range'}</h1><p class="lead quiet">${r.sample ? 'From a made-up report. ' : `From your lab report${r.date ? ` of ${date(r.date, true)}` : ''}. `}This explains the report. It is not a diagnosis. If you feel unwell, see a doctor even when the numbers look fine.</p>
    ${r.say ? `<button type="button" class="play" data-act="hear">${PLAY}<span>Hear it explained in ${esc(r.lang)}</span></button><p class="lead" hidden id="words">${esc(r.say)}</p>` : ''}
    <div class="gap">${off.map(scale).join('')}</div>
    ${rest.length ? `<details class="fine" ${off.length ? '' : 'open'}><summary>${rest.length} other ${rest.length === 1 ? 'result' : 'results'}</summary><dl>${rest.map((t) => `<dt>${esc(t.name)}</dt><dd>${esc(t.value)} ${esc(t.unit)}<br><span class="quiet">${t.flag === 'fine' ? 'In range' : 'Range not clear'}</span></dd>`).join('')}</dl></details>` : ''}
    ${off.length && r.questions.length ? `<div class="askdoc"><h3>Ask your doctor</h3><ul lang="${esc(r.code.slice(0, 2))}">${r.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul></div>` : ''}
    <button type="button" class="btn wide" data-act="add">Add another report</button><button type="button" class="link" data-act="forget">Remove this report</button>`;
  $('nums').innerHTML = Object.entries(NUMBERS).map(([k, [name, unit]]) => { const n = latest(book, k); return `<button type="button" data-num="${k}"><span>${name}</span>${n ? `<span class="big">${typeof n.value === 'number' ? n.value.toLocaleString('en-IN') : esc(n.value)} <small>${unit}</small></span><span class="quiet">${n.day === today ? 'Today' : date(n.day)}</span>` : '<span class="big addit">Add</span>'}</button>`; }).join('');
}

function sheet(title, html) { $('sheetname').textContent = title; $('inside').innerHTML = html; if (!$('sheet').open) $('sheet').showModal(); }
$('cancel').onclick = () => $('sheet').close();

// ---- The report. Nothing leaves the device before the person says yes. ----
let file = null, sample = false;
$('report').onclick = async (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'add') { sample = false; $('file').click(); }
  if (act === 'sample') { sample = true; file = new File([await (await fetch('/sample-report.png')).blob()], 'sample.png', { type: 'image/png' }); consent(); }
  if (act === 'hear') hear(e.target.closest('button'));
  if (act === 'forget') sheet('Remove this report?', '<p>It is deleted here and, if you are logged in, from your account. Your numbers below stay.</p><button type="button" class="btn" data-go="forget">Remove it</button>');
};
$('file').onchange = () => { file = $('file').files[0]; $('file').value = ''; if (file) consent(); };
function consent() {
  if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.type)) return sheet('That file will not work', '<p>Choose a JPG or PNG photo, or a PDF.</p>');
  sheet(sample ? 'Send the made-up report?' : 'Send this report?', `<ul><li>The file goes to Sarvam, an Indian AI company, to be read.</li>${file.type === 'application/pdf' ? '<li>Only the first 5 pages are read.</li>' : ''}<li>Sarvam keeps files for up to 45 days. We could not find a way to delete them sooner.</li><li>${sample ? 'This page is made up. It is nobody’s report.' : 'To keep your name private, cover it or cut it out of the photo first.'}</li><li>The result is kept on this phone, and in your account if you log in. Other users cannot open it.</li></ul><button type="button" class="btn" data-go="send">Yes, read it</button><p class="busy" id="busy" role="status"></p>`);
}
async function smaller(f) {
  if (f.type === 'application/pdf') return f;
  // A photo is drawn again even when it is small: that drops the place, time and phone hidden inside the file.
  const picture = await createImageBitmap(f, { imageOrientation: 'from-image' }), scale = Math.min(1, 2400 / Math.max(picture.width, picture.height)), canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale); canvas.height = Math.round(picture.height * scale);
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
}
$('inside').onclick = async (e) => {
  const go = e.target.closest('[data-go]');
  if (go?.dataset.go === 'forget') { health.change((b) => { b.report = null; }); hush(); voice = null; $('sheet').close(); draw(); }
  if (go?.dataset.go !== 'send') return;
  wake();
  go.disabled = true;
  $('busy').className = 'busy';
  $('busy').textContent = 'Reading the report. This takes about ten seconds.';
  try {
    const small = await smaller(file).catch(() => { throw new Error('This phone cannot open that photo. Try another one.'); });
    if (small.size > 3_900_000) throw new Error('That file is too big. Take a photo of the page with the numbers.');
    const form = new FormData();
    form.append('lang', lang());
    form.append('report', small, 'report');
    const { audio, ...r } = await post('/api/report', form);
    voice = audio;
    health.change((b) => { b.report = { ...r, sample, lang: langName(), code: lang(), at: dayKey() }; });
    file = null;
    $('sheet').close();
    draw();
    scrollTo({ top: 0 });
  } catch (error) { if ($('busy')) { $('busy').className = 'wrong'; $('busy').textContent = error.message; } go.disabled = false; }
};
async function hear(b) {
  $('words').hidden = false;
  $('words').lang = health.load().report.code?.slice(0, 2) ?? '';
  if (!voice) { b.querySelector('span').textContent = 'The words are here. The voice plays only right after a report is read.'; return; }
  await play(voice).catch(console.error);
}

// ---- Numbers ----
$('nums').onclick = (e) => {
  const k = e.target.closest('[data-num]')?.dataset.num;
  if (!k) return;
  const [name, unit] = NUMBERS[k];
  sheet(name, `<form id="number"><label for="value">${k === 'sleep' ? 'Hours you slept last night' : k === 'pressure' ? 'Today, like 118/76' : `Today${unit ? `, in ${unit}` : ''}`}</label><input id="value" ${k === 'pressure' ? 'inputmode="text"' : 'inputmode="decimal"'} autocomplete="off"><p class="wrong" id="bad" role="alert"></p><button class="btn wide">Save</button></form>`);
  $('value').focus();
  $('number').onsubmit = (ev) => {
    ev.preventDefault();
    const wrong = health.change((b) => addNumber(b, k, $('value').value, dayKey()));
    if (wrong) { $('bad').textContent = wrong; return; }
    $('sheet').close();
    draw();
  };
};
draw();
keepFresh(draw);
