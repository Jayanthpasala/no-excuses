// The body, front and back, with every muscle as its own shape, and which muscles each exercise uses.
// Only the right half is drawn here; the left half is the same shape mirrored.
export const MUSCLES = {
  chest: 'Chest', shoulders: 'Shoulders', rear: 'Back of shoulders', biceps: 'Biceps, front of arm', triceps: 'Triceps, back of arm', forearms: 'Forearms',
  abs: 'Belly', sides: 'Sides of belly', hipflex: 'Front of hips', traps: 'Neck and mid back', upperback: 'Upper back', lats: 'Sides of back', lowback: 'Lower back',
  glutes: 'Glutes', quads: 'Front of thighs', inner: 'Inner thighs', hams: 'Back of thighs', calves: 'Calves', shins: 'Shins',
};
const SKIN = 'M-.6 7C13 7 19 17 19 31C19 42 15 51 9 57L10 67C14 74 29 77 41 81C53 85 58 96 58 110C60 121 63 132 65 144C68 153 70 162 71 172C74 187 77 203 79 217C84 224 87 234 85 246C83 254 77 256 73 250C70 242 68 232 69 222C64 206 58 190 55 174C52 164 50 156 48 146C46 136 43 127 41 119C40 131 37 146 33 158C31 170 34 183 38 197C42 214 42 234 39 254C37 272 34 286 32 300C35 314 35 328 32 344C29 358 27 368 27 380C29 388 34 393 33 398C27 402 16 401 13 398C13 392 14 386 14 380C12 362 8 344 8 326C8 314 10 306 10 298C8 280 5 256 2 222L-.6 220Z';
const FRONT = [
  ['traps', 'M10 65C15 73 26 76 38 80.500C28 84 17 83 7 80Z'],
  ['shoulders', 'M40.500 82.500C52 85 57 96 56.500 110C56 117 53 121 50 123C48 112 43 102 36 94C35 88 36 84 40.500 82.500Z'],
  ['chest', 'M1.500 87C12 83 26 85 34 91.500C41 99 45 108 45.500 115C38 125 24 128 12 124.500C6 122.500 1.500 119 1.500 114Z'],
  ['biceps', 'M49 126C53 122.500 57 123 59 129C62.500 141 65.500 152 65 162C61 166.500 57.500 165 55.500 159C51.500 148 48.500 138 49 126Z'],
  ['forearms', 'M56.500 169C60 166 66 166 68.500 172C73 187 75.500 202 76.500 216C74 218 71.500 217.500 70.500 214.500C65 200 58.500 186 56.500 169Z'],
  ['abs', 'M1.500 128C8 128 14 129.500 17 133C18.500 150 18 170 15.500 188C12.500 200 6.500 210 1.500 215Z'],
  ['sides', 'M20 132C28 131.500 34 129 38.500 124C37.500 137 34.500 149 31 159C29.500 171 32 181 35 190.500C28 193 22 196 17.500 200C20.500 184 21.500 160 20 132Z'],
  ['hipflex', 'M35.500 194C36 199 29 209 19 220C13 225 8 224 5 219C10 212 14 206 17 203.500C23 198 29 195.500 35.500 194Z'],
  ['quads', 'M37 202C40.500 218 40.500 238 37.500 257C35.500 272 33 282 30 290C26 294 18.500 294 15.500 290C12.500 276 13 256 16.500 239C20.500 226 29.500 214 37 202Z'],
  ['inner', 'M4.500 224C9 227 14 226 18.500 223C13.500 236 11.500 254 12 276C8 260 5.500 242 4.500 224Z'],
  ['shins', 'M14.500 313C18 308 22.500 310 24.500 315C27 331 26 348 23 366C20.500 369 18 367 17.500 362C13 346 12 328 14.500 313Z'],
  ['calves', 'M28 311C33.500 322 33 337 28.500 352C26.500 340 27.500 325 28 311Z'],
];
const BACK = [
  ['traps', 'M1 62L9 65C13 73 26 77 37 81.500C28 87 20 96 14.500 107C10 118 5 128 1 139Z'],
  ['rear', 'M39.500 82.500C46 84 50 88 51.500 95C51 103 50.500 112 48.500 120C45 111 37 101 28 93.500C31 88 35 84.500 39.500 82.500Z'],
  ['shoulders', 'M53.500 92C57 98 58 106 56.500 113C55.500 117.500 53.500 120 51 121.500C53 113 54 102 53.500 92Z'],
  ['upperback', 'M25.500 95.500C35 102 42.500 110 45.500 120C38 122 27 120.500 16 116C18.500 108 21.500 101 25.500 95.500Z'],
  ['lats', 'M14.500 119C25 124 36 125 42 123C41 136 37.500 148 33 158C28 166 20 172 12.500 177C8.500 164 6 151 5 141C8.500 133 11.500 126 14.500 119Z'],
  ['lowback', 'M2 146C5 160 8 171 10.500 181C18 178 26 172 31.500 165C31 174 32.500 181 35 190C24 188 12 191 2 199Z'],
  ['triceps', 'M50 125.500C54.500 122.500 58 125 60 131C64 143 66.500 154 65.500 164C61.500 167.500 57.500 166 55.500 160C51.500 149 49 138 50 125.500Z'],
  ['forearms', 'M57 170.500C60.500 167.500 66 168 68.500 173C73 187 75.500 202 76.500 216C74 218 71.500 217.500 70.500 214.500C65 200 59 187 57 170.500Z'],
  ['glutes', 'M1.500 204C12 194 26 191.500 36 195C41.500 206 41.500 221 39 231C29 240 14 240 2.500 231Z'],
  ['hams', 'M4 237C14 244 29 243.500 39.500 237C39.500 255 36 273 32 290C30.500 295 28.500 298 26.500 298C24.500 292 22 288 20 288C18 288.500 15.500 293 13.500 298C10 290 6 262 4 237Z'],
  ['calves', 'M11.500 307C15 302.500 19.500 304 21 309C23 303.500 28 302.500 31.500 307C35 320 34 334 30 346C27 352.500 23.500 352 21.500 346C19.500 351.500 15.500 350 13.500 344C9.500 332 9.500 318 11.500 307Z'],
];
// Thin lines inside the big muscles.
const FRONT_LINES = 'M1.500 146.500C8 144.500 13 145 17.500 147M1.500 164.500C8 163 13 163.500 17.500 165M1.500 183C8 182 12 182 16 183.500M26 222C27.500 244 26.500 264 24 284M13 280C17 272 19 266 20 258';
const BACK_LINES = 'M21.500 244C23 260 22.500 274 20 288M21 309C22.500 322 22.500 334 21.500 346';

// main: does most of the work (or is stretched). help: works along.
const T = `squat:quads glutes>hams inner|chair_squat:quads glutes>hams|jump_squat:quads glutes>calves hams|wall_sit:quads>glutes|reverse_lunge:quads glutes>hams inner|forward_lunge:quads glutes>hams inner|side_lunge:quads glutes inner>hams|step_up:quads glutes>hams calves|goblet_squat:quads glutes>inner abs|sumo_squat:quads glutes inner>hams|db_split_squat:quads glutes>hams inner|db_walking_lunge:quads glutes>hams forearms|box_step_up:quads glutes>hams calves|back_squat:quads glutes>hams inner lowback|front_squat:quads>glutes abs upperback|leg_press:quads glutes>hams inner|leg_extension:quads|glute_bridge:glutes>hams abs|single_leg_bridge:glutes>hams sides|donkey_kick:glutes>hams abs|bw_single_leg_deadlift:hams glutes>lowback calves|good_morning:hams lowback>glutes|db_rdl:hams glutes>lowback forearms|kb_swing:glutes hams>lowback abs shoulders|deadlift:hams glutes lowback>quads traps lats forearms|romanian_deadlift:hams glutes>lowback forearms|hip_thrust:glutes>hams quads|leg_curl:hams>calves|wall_push_up:chest>triceps shoulders|incline_push_up:chest>triceps shoulders|knee_push_up:chest>triceps shoulders|push_up:chest triceps>shoulders abs|wide_push_up:chest>shoulders triceps abs|decline_push_up:chest shoulders>triceps abs|pike_push_up:shoulders triceps>chest traps|chair_dip:triceps>shoulders chest|diamond_push_up:triceps chest>shoulders abs|db_shoulder_press:shoulders triceps>traps|db_floor_press:chest triceps>shoulders|db_bench_press:chest>triceps shoulders|bench_press:chest>triceps shoulders|incline_db_press:chest shoulders>triceps|db_fly:chest>shoulders|overhead_press:shoulders triceps>traps abs|lateral_raise:shoulders>traps|front_raise:shoulders>chest|reverse_fly:rear upperback>traps|triceps_pushdown:triceps|overhead_triceps:triceps|triceps_kickback:triceps|superman:lowback glutes>hams|prone_y_raise:traps upperback>rear shoulders|db_row:lats upperback>biceps rear forearms|band_row:upperback lats>biceps rear|band_pull_apart:rear upperback>traps|band_assisted_pull_up:lats>biceps upperback forearms|pull_up:lats upperback>biceps forearms|lat_pulldown:lats>biceps upperback|seated_cable_row:upperback lats>biceps rear|barbell_row:upperback lats>biceps rear lowback|face_pull:rear upperback>traps|biceps_curl:biceps>forearms|hammer_curl:biceps forearms|barbell_curl:biceps>forearms|plank:abs>sides shoulders glutes|side_plank:sides>abs glutes shoulders|dead_bug:abs>hipflex sides|bird_dog:abs lowback>glutes shoulders|crunch:abs>sides|bicycle_crunch:abs sides>hipflex|leg_raise:abs>hipflex|russian_twist:sides abs>hipflex|cable_crunch:abs>sides|hanging_knee_raise:abs hipflex>sides forearms|farmers_carry:forearms traps>abs sides glutes|calf_raise:calves|march:hipflex quads>abs calves|jumping_jack:calves shoulders>quads glutes inner|high_knees:hipflex quads>calves abs glutes|butt_kicks:hams>calves quads|mountain_climber:abs hipflex>shoulders chest quads|skater_hop:glutes quads>calves hams inner|burpee:quads chest>glutes triceps shoulders abs calves|thruster:quads shoulders>glutes triceps abs|arm_circles:shoulders>rear traps|leg_swings:hipflex hams>glutes|inchworm:hams abs>shoulders calves chest|cat_cow:lowback abs>upperback|hamstring_stretch:hams>calves|quad_stretch:quads>hipflex|hip_flexor_stretch:hipflex>quads|calf_stretch:calves|childs_pose:lowback lats>glutes|chest_stretch:chest>shoulders biceps`;
export const WORKS = Object.fromEntries(T.split('|').map((row) => { const [id, all] = row.split(':'), [main, help] = all.split('>'); return [id, { main: main.split(' '), help: help ? help.split(' ') : [] }]; }));

export const nameOf = (m) => MUSCLES[m].split(',')[0];
export const inWords = (list) => list.map((m, i) => (i ? nameOf(m)[0].toLowerCase() + nameOf(m).slice(1) : nameOf(m))).join(', ').replace(/, ((?!.* and )[^,]*)$/, ' and $1'); // "Forearms, neck and mid back": one "and" is enough

const both = (inside) => `<g>${inside}</g><g transform="scale(-1 1)">${inside}</g>`;
const half = (parts, lines, state) => both(`<path class="skin" d="${SKIN}"/>${parts.map(([m, d]) => `<path class="m ${state(m)}" data-m="${m}" d="${d}"/>`).join('')}<path class="fibre" d="${lines}"/>`);

// One picture with the front and the back. sides: 'both', 'front' or 'back'.
export function bodySvg({ main = [], help = [] } = {}, sides = 'both') {
  const state = (m) => (main.includes(m) ? 'main' : help.includes(m) ? 'help' : '');
  const front = half(FRONT, FRONT_LINES, state), back = half(BACK, BACK_LINES, state);
  const label = main.length ? `Main muscles: ${inWords(main)}.${help.length ? ` Helpers: ${inWords(help)}.` : ''}` : 'The muscles of the body, front and back';
  const wide = sides === 'both';
  return `<svg class="body" viewBox="${wide ? '-92 0 386 408' : '-92 0 184 408'}" role="img" aria-label="${label}">${sides === 'back' ? back : front}${wide ? `<g transform="translate(202 0)">${back}</g>` : ''}</svg>`;
}
// For a small picture: the side where the main muscle can be seen best.
export const bestSide = ({ main }) => (BACK.some(([m]) => m === main[0]) && !FRONT.some(([m]) => m === main[0]) || ['calves', 'traps'].includes(main[0]) ? 'back' : 'front');
