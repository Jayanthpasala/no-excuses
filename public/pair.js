// Links this phone or laptop to a big screen: from the scanned code (/pair#ABC234) or typed by hand. Then the person picks an exercise and this device is the camera.
import { hasCamera, join, leave, paired } from '/screen.js';
import { dayKey } from '/habits.js';
import { idsFor, leftOn, loadPlan, weekdayOf } from '/plan.js';

const $ = (id) => document.getElementById(id), today = dayKey(), known = !!localStorage.getItem('account');
$('where').textContent = `${location.host}/tv`;
if (!known) $('out').href = '/welcome';

async function ready() {
  $('ask').hidden = true; $('ready').hidden = false; $('title').textContent = 'Screen connected';
  $('eye').textContent = (await hasCamera()) ? 'This device is the camera. Pick an exercise, then put it where it sees your whole body, and look at the big screen.' : 'This device has no camera, so it can only count along with you. To have your form checked, open the code on a phone or laptop with a camera.';
  const { moves } = await (await fetch('/moves.json')).json(), plan = known ? loadPlan(today) : null, left = plan ? leftOn(plan, today, moves) : [];
  const more = [['squat', 'Squats'], ['push_up', 'Push-ups'], ['jumping_jack', 'Jumping jacks']].map(([id, name], i) => `<a class="btn ${left.length || i ? 'open' : ''}" href="/live#${id}:10">10 ${name.toLowerCase()}</a>`).join('');
  $('go').innerHTML = (left.length ? `<a class="btn" href="/live#${left.join(',')}">${left.length < idsFor(plan, weekdayOf(today), moves).length ? 'Carry on with today' : 'Start today’s exercises'}</a>` : '') + more;
}
async function link(code) {
  $('status').textContent = ''; $('ask').querySelector('button').disabled = true;
  try { await join(code); await ready(); } catch (error) { $('status').textContent = error.message; } finally { $('ask').querySelector('button').disabled = false; }
}
$('ask').onsubmit = (e) => { e.preventDefault(); link($('code').value.replace(/[^a-z0-9]/gi, '').toUpperCase()); };
$('leave').onclick = () => { leave(); $('ready').hidden = true; $('ask').hidden = false; $('title').textContent = 'Use a big screen'; $('code').value = ''; $('code').focus(); };

const code = /^#([A-Za-z0-9]{6})$/.exec(location.hash)?.[1]?.toUpperCase();
if (code) history.replaceState(null, '', '/pair'); // the code works once, so it should not stay in the address
if (code && paired()?.code !== code) { $('code').value = code; link(code); } else if (paired()) ready();
