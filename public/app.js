const $ = (id) => document.getElementById(id);
const button = $('talk');
const status = $('status');
const MAX_SECONDS = 15;

let context, recorder, timer, playing;

$('lang').value = localStorage.getItem('lang') || 'te-IN';
if (!$('lang').value) $('lang').value = 'te-IN';
$('lang').onchange = () => localStorage.setItem('lang', $('lang').value);

const show = (label, message = '', busy = false) => {
  button.textContent = label;
  button.disabled = busy;
  button.classList.toggle('on', label === 'Tap when done');
  status.textContent = message;
};

button.onclick = async () => {
  if (recorder?.state === 'recording') return recorder.stop();
  playing?.stop();
  context ??= new AudioContext();
  context.resume(); // phones only allow sound that starts from a tap

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return show('Tap and talk', 'I need your microphone. Allow it in the browser and try again.');
  }
  const parts = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (event) => parts.push(event.data);
  recorder.onstop = () => {
    clearTimeout(timer);
    stream.getTracks().forEach((track) => track.stop());
    send(new Blob(parts));
  };
  recorder.start();
  timer = setTimeout(() => recorder.state === 'recording' && recorder.stop(), MAX_SECONDS * 1000);
  show('Tap when done', 'Listening...');
};

async function send(recording) {
  show('Thinking...', '', true);
  try {
    const res = await fetch(`/api/talk?lang=${$('lang').value}`, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: await toWav(recording) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    $('heard').textContent = data.heard;
    $('reply').textContent = data.reply;
    $('chat').hidden = false;
    show('Answer back');
    await play(data.audio);
  } catch (error) {
    show('Tap and talk', error instanceof TypeError || error instanceof SyntaxError ? 'No connection. Check your internet and try again.' : error.message);
  }
}

async function play(base64) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  playing = new AudioBufferSourceNode(context, { buffer: await context.decodeAudioData(bytes.buffer) });
  playing.connect(context.destination);
  playing.start();
}

// Every browser records differently, so we always send plain 16 kHz WAV.
async function toWav(recording) {
  const source = await context.decodeAudioData(await recording.arrayBuffer());
  const offline = new OfflineAudioContext(1, Math.ceil(source.duration * 16000), 16000);
  const node = new AudioBufferSourceNode(offline, { buffer: source });
  node.connect(offline.destination);
  node.start();
  const samples = (await offline.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true); view.setUint32(28, 32000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return view.buffer;
}
