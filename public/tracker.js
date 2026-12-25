// The body tracker (MediaPipe Pose), running on this device. The picture never leaves it.
let clock = 0;

async function make(model, delegate) {
  const { FilesetResolver, PoseLandmarker } = await import('/pose/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks('/pose');
  const tracker = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `/pose/${model}.task`, delegate }, runningMode: 'VIDEO', numPoses: 1 });
  const blank = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }); // the first look is slow: spend it here
  blank.getContext('2d').fillRect(0, 0, 64, 64);
  tracker.detectForVideo(blank, ++clock);
  return tracker;
}

let ready;
export const getTracker = () => (ready ??= make('full', 'GPU').catch(() => make('full', 'CPU')).catch((error) => { ready = undefined; throw error; }));

// Gives { image, world }: 33 points in the picture and the same 33 in metres, or nothing when nobody is seen.
export function look(tracker, picture) {
  clock = Math.max(clock + 1, Math.round(performance.now())); // it needs time that only goes up
  const { landmarks, worldLandmarks } = tracker.detectForVideo(picture, clock);
  return { image: landmarks[0], world: worldLandmarks[0] };
}
export const getLighter = () => make('lite', 'GPU').catch(() => make('lite', 'CPU'));
