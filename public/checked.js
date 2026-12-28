// Depth and counting agreed with the exact 3D figures in tests (push-ups: only straight from the side). The others still make mistakes.
export const CHECKED = new Set('squat push_up knee_push_up reverse_lunge glute_bridge deadlift wall_push_up triceps_pushdown band_row lat_pulldown biceps_curl dead_bug leg_raise chair_squat forward_lunge step_up db_split_squat box_step_up single_leg_bridge kb_swing leg_curl lateral_raise pull_up hammer_curl hanging_knee_raise jumping_jack plank'.split(' '));

// What the camera says about a fault. The last one of each exercise is remembered as a tip (plan.js).
export const FIX = {
  turn_side: 'Turn sideways to the camera.',
  turn_front: 'Turn to face the camera.',
  tall: 'Chest up. The weight in front needs an upright back.',
  chest: 'Chest up. You are leaning too far forward.',
  upright: 'Keep your back upright.',
  knees: 'Push your knees out. They are falling in.',
  sag: 'Lift your hips. Your back is sagging.',
  pike: 'Lower your hips. They are too high.',
  hinge: 'Push your hips back and bend your knees less.',
  legs: 'Keep your legs straighter.',
  swing: 'Keep your body still. You are swinging.',
  elbows: 'Keep your elbows by your sides.',
  high: 'Stop at shoulder height.',
  up: 'Stand up straight to start.',
  down: 'Get down on the floor, face down, on your hands.',
  back: 'Lie on your back to start.',
  side: 'Lie on your side, on one arm.',
};
export const sayFix = (key) => FIX[key];
export const tipText = (key) => FIX[key] ?? { even: 'Do both sides the same.', short: 'Go all the way, slowly.' }[key] ?? '';
