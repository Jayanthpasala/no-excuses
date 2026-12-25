// Page designs with example content. Nothing here is saved and nothing calls the AI.
import { showDrawing } from '/drawing.js';
import { grouped } from '/groups.js';
const { moves } = await (await fetch('/moves.json')).json();
const ICON = { home: 'M3 11 12 4l9 7M5.5 9.5V20h13V9.5', habits: 'M5 5 4 19M10 5 9 19M15 5l-1 14M20 5l-1 14M2 15 22 8', train: 'M3 9v6M6.5 6v12M6.5 12h11M17.5 6v12M21 9v6', food: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z', mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21' };
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
document.querySelector('.nav').innerHTML = `<a class="brand" href="#home">No Excuses</a><a href="#home">${icon('home')}Home</a><a href="#habits">${icon('habits')}Habits</a><a class="speak" href="#talk"><i>${icon('mic')}</i>Speak</a><a href="#train">${icon('train')}Exercise</a><a href="#food">${icon('food')}Food</a><a class="far" href="#health">Health</a><a class="far" href="#week">Week</a>`;

const fig = (name) => `<div class="fig" data-m="${name}" aria-hidden="true"></div>`;
const tally = (goal, n, red) => {
  let s = '', w = 0;
  for (let i = 0; i < goal; i++) { const g = Math.floor(i / 5) * 56 + 5, k = i % 5, c = `pen${i < n ? '' : ' todo'}`, st = red ? 'style="stroke:var(--red)"' : ''; s += k === 4 ? `<path class="${c}" ${st} d="M${g - 5} 31Q${g + 16} 19 ${g + 40} 5"/>` : `<path class="${c}" ${st} d="M${g + k * 11 + 1} 3Q${g + k * 11 - 1} 18 ${g + k * 11 - .5} 33"/>`; w = k === 4 ? g + 42 : Math.max(w, g + k * 11 + 6); }
  return `<svg viewBox="0 0 ${w} 36" style="aspect-ratio:${w}/36" role="img" aria-label="${n} of ${goal}">${s}</svg>`;
};
const TICK = '<svg viewBox="0 0 36 36" style="aspect-ratio:1" aria-hidden="true"><path class="pen DONE" d="M4 21 13 31 32 5"/></svg>';
const tick = (on) => TICK.replace('DONE', on ? '' : 'todo');

const DAYS = [['Sa', 19], ['Su', 20], ['Mo', 21], ['Tu', 22], ['We', 23], ['Th', 24], ['Fr', 25]], EARLY = [['Sa', 12], ['Su', 13], ['Mo', 14], ['Tu', 15], ['We', 16], ['Th', 17], ['Fr', 18]];
const register = (rows, long) => `<table class="reg"><thead><tr><th></th>${[...(long ? EARLY : []), ...DAYS].map(([d, n], i, all) => `<th scope="col" class="${i === all.length - 1 ? 'is' : ''} ${long && i < 7 ? 'wide' : ''}">${d}<br>${n}</th>`).join('')}</tr></thead><tbody>${rows.map(([name, ...v]) => `<tr><th scope="row">${name}</th>${v.map((x, i) => `<td class="${x === 'A' ? 'miss' : ''} ${i === v.length - 1 ? 'is' : ''} ${v.length > 7 && i < 7 ? 'wide' : ''}">${x === 'v' ? tick(1).replace('style="', 'style="height:1.5rem;vertical-align:middle;') : x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

// A steel thali seen from above. Each bowl fills as the day goes on.
const thali = (label = true) => {
  const bowl = (x, y, r, full, colour, name) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#b4c1c9"/><circle cx="${x}" cy="${y}" r="${r - 4}" fill="#e6ecef"/><circle cx="${x}" cy="${y}" r="${(r - 7) * Math.sqrt(full)}" fill="${colour}"/>${label ? `<text x="${x}" y="${y + 4}" ${full > .3 && colour !== '#fff8e6' && colour !== '#f0c74a' ? 'style="fill:#fff"' : ''}>${name}</text>` : ''}`;
  return `<svg class="thali" viewBox="0 0 320 320" role="img" aria-label="Today's food: grains full, dal half, vegetables some, curd and fruit empty"><circle cx="160" cy="160" r="156" fill="#aebbc4"/><circle cx="160" cy="160" r="150" fill="#d3dce1"/><circle cx="160" cy="160" r="138" fill="none" stroke="#bcc8cf" stroke-width="2"/>
  <g><ellipse cx="128" cy="216" rx="50" ry="41" fill="#fffdf6"/><ellipse cx="189" cy="223" rx="47" ry="39" fill="#f8f4e6"/><path d="M92 204q30-20 66-4M160 208q26-16 58-2" stroke="#e4ddc7" stroke-width="3" fill="none"/>${label ? '<text x="156" y="224">Rice, idli, roti</text>' : ''}</g>
  ${bowl(70, 128, 40, .55, '#c8661c', 'Dal')}${bowl(124, 66, 36, .42, '#3f7f3b', label ? 'Veg' : '')}${bowl(200, 66, 36, 0, '#fff8e6', 'Curd')}${bowl(252, 128, 40, 0, '#d1373a', 'Fruit')}</svg>`;
};

const scale = (name, value, low, high, min, max, unit, bad, say) => { const at = (x) => ((x - min) / (max - min)) * 100; return `<div class="test"><div class="head"><h3>${name}</h3><b class="${bad ? 'miss' : ''}">${value} ${unit}</b></div><div class="scale"><i style="left:${at(low)}%;right:${100 - at(high)}%"></i><u class="${bad ? 'bad' : ''}" style="left:${at(value)}%"></u></div><div class="ends"><span>${say}</span><span>Normal ${low} to ${high}</span></div></div>`; };

const FIVE = [['Water', '5 of 8', .62], ['Walk', 'Done', 1], ['Read', 'Done', 1], ['Squats', '0 of 10', 0], ['Sleep', 'By 11', 0]];
const TILT = [[14, 4, 10, 96], [11, 3, 14, 97], [15, 5, 11, 95], [12, 3, 13, 97], [16, 4, 10, 96]];
const PAGES = {
  home: ['home', `
    <section class="now"><p class="date">Friday, 25 December</p><h1>Ten squats before dinner.</h1><div class="low"><div class="say"><p>The walk and the reading are done. This is the hard one.</p><a class="btn" href="#coach">Start squats</a><a class="link" href="#talk">I have an excuse</a></div>${fig('man_squat_a')}</div></section>
    <section class="pad"><div class="head"><h2>Today</h2><a class="link" href="#habits">2 of 5 done</a></div><div class="five">${FIVE.map(([n, t, on], i) => { const [a, b, c, d] = TILT[i]; return `<button type="button" data-tap><svg viewBox="0 0 25 100" aria-hidden="true"><path class="pen todo" d="M${a} ${b}Q${a - 4} 50 ${c} ${d}"/><path class="pen mark" pathLength="1" style="stroke-dasharray:${on ? `${on} 2` : '0 2'}" ${on ? '' : 'hidden'} d="M${a} ${b}Q${a - 4} 50 ${c} ${d}"/></svg>${n}<small>${t}</small></button>`; }).join('')}</div></section>
    <section class="pad week"><div class="head"><h2>This week</h2><a class="link" href="#week">Hear my week</a></div>${register([['Habits', 4, 5, 3, 'A', 5, 4, 2], ['Exercise', 30, 45, 20, 'A', 40, 30, ''], ['Protein', 48, 52, 39, 41, 55, 47, 31], ['Sleep', 7, 8, 6, 6, 7, 5, 6.5]])}</section>
    <section class="pad eat"><a class="plate" href="#food" style="text-decoration:none">${thali(false)}<div><h2>Your plate needs curd and fruit</h2><p class="quiet" style="margin-top:.5rem">31 of 60 g protein so far. Two eggs and dal at dinner will help.</p></div></a></section>
    <section class="note"><h3>Vitamin D is low in your report</h3><p class="quiet">Ask a doctor about it at your next visit.</p><a class="link" href="#health">Open health</a></section>`],
  habits: ['habits', `
    <section class="pad streak"><div><h1>Habits</h1><p style="margin-top:.6rem;font-size:1.2rem">No phone in bed:<br>your longest streak</p></div><p class="big count" style="color:var(--pen)">9<span style="font-size:.2em;letter-spacing:0"> days</span></p></section>
    <section class="pad"><div class="head"><h2>Today</h2><a class="link" href="#talk">Say what you did</a></div><ul class="rows">
      ${[['Drink water', '5 of 8 glasses', tally(8, 5)], ['Walk', '30 minutes', tick(1)], ['Read', '10 pages', tick(1)], ['Squats', '10, counted by the camera', tick(0)], ['No phone in bed', 'From 11 at night', tick(0)]].map(([n, t, s]) => `<li><div><b>${n}</b><span class="quiet">${t}</span></div>${s}</li>`).join('')}</ul></section>
    <section class="pad"><div class="head"><h2>Register</h2><span class="quiet">December</span></div>${register([['Water', 'v', 'v', 'v', 'A', 'v', 'v', 'v', 'v', 'v', 'v', 'A', 'v', 'v', ''], ['Walk', 'v', 'v', 'A', 'v', 'v', 'v', 'A', 'v', 'v', 'A', 'v', 'v', 'v', 'v'], ['Read', 'v', 'v', 'v', 'v', 'A', 'v', 'v', 'v', 'v', 'v', 'v', 'A', 'v', 'v'], ['Squats', '', '', '', 'v', 'v', 'A', 'v', 'v', 'v', 'v', 'A', 'v', 'v', ''], ['No phone', '', '', '', '', 'v', 'v', 'v', 'v', 'v', 'v', 'v', 'v', 'v', '']], 1)}<p class="quiet" style="margin-top:.7rem"><span class="miss">A</span> is a missed day. One is forgiven. Two in a row end the streak.</p></section>
    <section class="pad full-row"><a class="btn" href="#habits">Add a habit</a></section>`],
  train: ['train', `
    <section class="ask"><p>I have <select aria-label="Time"><option>15 minutes</option><option>5 minutes</option><option>30 minutes</option></select> in <select aria-label="Place"><option>a small room</option><option>a big room</option><option>the gym</option></select> with <select aria-label="Items"><option>no items.</option><option>dumbbells.</option><option>a band.</option></select></p><button type="button" class="btn sun">Choose my exercises</button></section>
    <section class="pad mine"><div class="head"><h2>Your set today</h2><a class="link" href="#coach">Start</a></div><div class="set"><div>${fig('man_squat_a')}<b>Squat</b><span class="quiet">10 times</span></div><div>${fig('woman_wall_push_up_a')}<b>Wall push-up</b><span class="quiet">10 times</span></div><div>${fig('man_glute_bridge_a')}<b>Glute bridge</b><span class="quiet">12 times</span></div></div></section>
    <section class="pad every"><div class="head"><h2>All exercises</h2><div class="pair"><button type="button" aria-pressed="true">Home</button><button type="button" aria-pressed="false">Gym</button></div></div><ul class="parts">${grouped(moves, 'home').map((g, i) => `<li><button type="button"><span class="big">${g.title.replace(' and back of legs', '')}<small>${g.moves.length}</small></span>${fig(`${i % 2 ? 'woman' : 'man'}_${({ chest: 'push_up', shoulders: 'lateral_raise', arms: 'biceps_curl', back: 'superman', belly: 'crunch', legs: 'reverse_lunge', hips: 'glute_bridge', whole: 'jumping_jack', stretch: 'childs_pose' })[g.key]}_a`)}</button></li>`).join('')}</ul></section>`],
  coach: ['room', `<div class="top"><b>Squat, set 1 of 3</b><a class="link" href="#home">Stop</a></div><p class="big number" aria-label="7 done">7</p>${fig('man_squat_a')}<div class="depth" aria-hidden="true"><i></i></div><div class="line"><h2>Lower. Sit back like there is a chair.</h2><div><a class="btn" href="#talk">Talk to coach</a><a class="btn open" href="#home">Something hurts</a></div></div>`, true],
  talk: ['talk', `<div class="top"><a class="link" href="#home">Close</a></div><section class="you"><p class="big" lang="te" style="color:inherit;margin:0">ఈరోజు వద్దు, చాలా అలసిపోయాను.</p><p>Not today, I am very tired.</p></section><section class="back"><p class="big">Tired? You told me that on Tuesday too. Three squats, and I will be quiet.</p>${fig('woman_squat_a')}</section><section class="answers"><a class="btn sun" href="#coach">Fine, three squats</a><div class="three"><button type="button" class="btn open">${icon('mic').replace('<svg', '<svg style="width:1.4rem;margin-right:.4rem;fill:none;stroke:currentColor;stroke-width:2.2"')}Argue</button><a class="btn open" href="#home">I am unwell</a></div></section>`, true],
  food: ['food', `
    <section class="pad"><h1>31 g protein</h1><p class="quiet" style="font-size:1.2rem;margin-top:.5rem">You need about 60 g today. Curd and fruit are still empty.</p><div class="thaliBox">${thali()}</div><div class="add"><a class="btn" href="#talk">Say it</a><button type="button" class="btn open">Take a photo</button></div></section>
    <section class="pad"><div class="head"><h2>Eaten today</h2><span class="quiet">1,240 kcal</span></div>
    ${[['Breakfast', '2 idlis, sambar, tea', '9 g'], ['Lunch', 'Rice, dal, beans curry', '17 g'], ['Snack', 'Peanuts, a small handful. This is a guess from your photo', '5 g']].map(([a, b, c]) => `<div class="meal"><b>${a}</b><span>${c}</span><small>${b}</small></div>`).join('')}
    <div class="next"><p class="big">Two eggs and a bowl of curd at dinner will help.</p><button type="button" class="btn">Make it a habit</button></div></section>`],
  health: ['health', `
    <section class="pad"><h1>Two things to ask your doctor</h1><p class="quiet" style="margin:.6rem 0 1.2rem;font-size:1.125rem">From your lab report of 12 December. This explains your report. It is not a diagnosis.</p>
    ${scale('Vitamin D', 14, 30, 100, 0, 120, 'ng/mL', 1, 'Low')}${scale('LDL cholesterol', 142, 50, 130, 30, 200, 'mg/dL', 1, 'A little high')}${scale('Haemoglobin', 14.2, 13, 17, 10, 20, 'g/dL', 0, 'Fine')}${scale('Fasting sugar', 92, 70, 100, 50, 150, 'mg/dL', 0, 'Fine')}</section>
    <section class="pad"><div class="play" style="margin:0 0 1.5rem"><i><svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg></i><span>Hear it explained in తెలుగు</span></div><div class="head"><h2>Your numbers</h2><a class="link" href="#talk">Add</a></div><div class="nums"><div><p>Weight</p><p class="big">68.4 <small>kg</small></p></div><div><p>Sleep</p><p class="big">6.5 <small>hours</small></p></div><div><p>Steps</p><p class="big">5,210</p></div><div><p>Blood pressure</p><p class="big">118/76</p></div></div><button type="button" class="btn" style="width:100%">Add a lab report</button><p class="quiet" style="margin-top:.7rem">Take a photo or choose a PDF. We ask before anything is sent.</p></section>`],
  week: ['weekly', `
    <section class="story"><p class="big">You exercised five days out of seven. That is one more than last week.</p><p class="big">Tuesday was the problem again.</p><div class="play"><i><svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg></i><span>Hear my week<br>1 minute, తెలుగు</span></div></section>
    <section class="pad"><h2 style="margin-bottom:.9rem">What stopped you</h2><dl class="why"><dt>Tired</dt><dd>${tally(6, 6, 1)}</dd><dt>No time</dt><dd>${tally(3, 3, 1)}</dd><dt>Guests</dt><dd>${tally(1, 1, 1)}</dd></dl><div class="next"><p class="big">On Tuesdays, do it in the morning.</p><button type="button" class="btn">Move Tuesday to 7 AM</button></div></section>`],
  start: ['start', `<h1>Which language do we argue in?</h1><ul class="langs">${['తెలుగు', 'हिन्दी', 'தமிழ்', 'ಕನ್ನಡ', 'മലയാളം', 'मराठी', 'বাংলা', 'ગુજરાતી', 'English'].map((l, i) => `<li><button type="button" aria-pressed="${!i}">${l}</button></li>`).join('')}</ul><div class="go"><a class="btn" href="#home">Continue</a></div>`, true],
};

let players = [], turn = 0;
async function show() {
  const key = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'home', [cls, html, full] = PAGES[key], mine = ++turn;
  for (const p of players) p?.destroy();
  players = [];
  const main = document.querySelector('main');
  main.className = cls;
  main.innerHTML = html;
  document.body.classList.toggle('full', !!full);
  for (const a of document.querySelectorAll('.nav a')) a.getAttribute('href') === `#${key}` && !a.classList.contains('brand') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  scrollTo(0, 0);
  parent !== window && parent.postMessage({ page: key }, location.origin);
  for (const box of main.querySelectorAll('.fig')) {
    const id = box.dataset.m.replace(/^(wo)?man_|_[ab]$/g, '');
    const p = await showDrawing(box, box.dataset.m, moves.find((m) => m.id === id)?.loops, () => mine === turn).catch(() => null);
    if (mine === turn) players.push(p);
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tap], .langs button, .pair button');
  if (!b) return;
  if (b.hasAttribute('data-tap')) { const p = b.querySelector('.mark'), full = p.style.strokeDasharray.startsWith('1'); p.toggleAttribute('hidden', full); p.style.strokeDasharray = full ? '0 2' : '1 2'; p.classList.toggle('fresh', !full); return; }
  for (const o of b.closest('ul, .pair').querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b));
});
addEventListener('hashchange', show);
show();
