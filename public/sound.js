// Microphone in, coach's voice out.
let context, playing, session;
export const wake = () => { context ??= new AudioContext(); context.resume(); return context; }; // phones only allow sound that starts from a tap
export const hush = () => { try { playing?.stop(); } catch { /* it had ended */ } playing = null; };

export async function play(base64, ended = () => {}) {
  hush();
  if (!base64) return ended();
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), node = new AudioBufferSourceNode(wake(), { buffer: await wake().decodeAudioData(bytes.buffer) });
  node.connect(context.destination);
  node.onended = () => { if (playing === node) playing = null; ended(); };
  playing = node;
  node.start();
}

// Listens until the person stops talking, taps again, or 18 seconds pass. level(0..1) moves the picture.
export async function listen({ level = () => {}, max = 18, pause = 1700 } = {}) {
  hush();
  wake();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const recorder = new MediaRecorder(stream), parts = [], ear = context.createAnalyser(), source = context.createMediaStreamSource(stream), wave = new Float32Array(1024);
  ear.fftSize = 1024;
  source.connect(ear);
  return new Promise((resolve, reject) => {
    const began = performance.now();
    let floor = 0.01, heardAt = 0, spoke = false, dropped = false;
    const timer = setInterval(() => {
      ear.getFloatTimeDomainData(wave);
      const loud = Math.hypot(...wave) / Math.sqrt(wave.length), now = performance.now();
      if (now - began < 300) floor = Math.max(floor, Math.min(loud, 0.03));
      level(Math.min(1, loud * 8));
      if (loud > floor * 2.2) { heardAt = now; if (now - began > 300) spoke = true; }
      if ((spoke && now - heardAt > pause) || now - began > max * 1000) stop();
    }, 60);
    const stop = () => { if (recorder.state === 'recording') recorder.stop(); };
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.onstop = async () => {
      clearInterval(timer);
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      session = null;
      if (dropped) return resolve(null);
      try { resolve(await toWav(new Blob(parts))); } catch (error) { reject(error); }
    };
    session = { stop, drop() { dropped = true; stop(); } };
    recorder.start();
  });
}
export const stopListening = () => session?.stop();
export const dropListening = () => session?.drop();

// Every browser records differently, so we always send plain 16 kHz WAV.
export async function toWav(recording) {
  const source = await wake().decodeAudioData(await recording.arrayBuffer()), offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(source.duration * 16000)), 16000), node = new AudioBufferSourceNode(offline, { buffer: source });
  node.connect(offline.destination);
  node.start();
  const samples = (await offline.startRendering()).getChannelData(0), view = new DataView(new ArrayBuffer(44 + samples.length * 2)), text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true); view.setUint32(28, 32000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Blob([view.buffer], { type: 'audio/wav' });
}
