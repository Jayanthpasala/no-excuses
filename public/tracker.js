// The body tracker (MediaPipe Pose), running on this device. The picture never leaves it.
let clock = 0;

// The two big files come down once, with their progress, and are then handed over ready.
const SIZE = 23_200_000, got = {}, files = {};
let tell = () => {};
export const onProgress = (f) => { tell = f; report(); };
const report = () => tell(Math.min(99, Math.round((Object.values(got).reduce((a, b) => a + b, 0) / SIZE) * 100)));
const grab = (name) => (files[name] ??= (async () => {
  const answer = await fetch(`/pose/${name}`);
  if (!answer.ok) throw new Error(`${name} ${answer.status}`);
  const parts = [], reader = answer.body.getReader();
  got[name] = 0;
  for (let part; !(part = await reader.read()).done;) { parts.push(part.value); got[name] += part.value.length; report(); }
  const whole = new Uint8Array(got[name]);
  let at = 0;
  for (const part of parts) { whole.set(part, at); at += part.length; }
  return whole;
})().catch((error) => { delete files[name]; delete got[name]; throw error; }));

let built;
async function make(model, delegate) {
  const [{ PoseLandmarker }, wasm, task] = await Promise.all([import('/pose/vision_bundle.mjs'), grab('vision_wasm_internal.wasm'), grab(`${model}.task`)]);
  const program = await (built ??= WebAssembly.compile(wasm));
  // the tracker takes it from here instead of loading it again
  self.Module = { instantiateWasm: (imports, done) => { WebAssembly.instantiate(program, imports).then((run) => done(run, program), console.error); return {}; } };
  const tracker = await PoseLandmarker.createFromOptions({ wasmLoaderPath: '/pose/vision_wasm_internal.js', wasmBinaryPath: '/pose/vision_wasm_internal.wasm' }, { baseOptions: { modelAssetBuffer: task.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1 });
  const blank = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }); // the first look is slow: spend it here
  blank.getContext('2d').fillRect(0, 0, 64, 64);
  tracker.detectForVideo(blank, ++clock);
  return tracker;
}

// Some phones get stuck on the graphics chip. Then the processor does the work, and this phone remembers it.
const slow = (ms) => new Promise((_, no) => setTimeout(() => no(new Error('The graphics chip did not answer')), ms));
async function best(model) {
  await Promise.all([grab('vision_wasm_internal.wasm'), grab(`${model}.task`)]);
  if (!localStorage.getItem('nogpu')) {
    localStorage.setItem('nogpu', '1'); // stays if the page freezes or is closed half way
    try { const tracker = await Promise.race([make(model, 'GPU'), slow(20_000)]); localStorage.removeItem('nogpu'); return tracker; } catch (error) { console.warn(error); }
  }
  return make(model, 'CPU');
}
let ready;
export const getTracker = () => (ready ??= best('full').catch((error) => { ready = undefined; throw error; }));

// Gives { image, world }: 33 points in the picture and the same 33 in metres, or nothing when nobody is seen.
export function look(tracker, picture) {
  clock = Math.max(clock + 1, Math.round(performance.now())); // it needs time that only goes up
  const { landmarks, worldLandmarks } = tracker.detectForVideo(picture, clock);
  return { image: landmarks[0], world: worldLandmarks[0] };
}
export const getLighter = () => best('lite');
