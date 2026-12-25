// Copies the exercise library from the Truth app: drawings to public/moves, details to public/moves.json.
// Only reads from Truth. Run: node tools/copy-moves.mjs <drawings folder> <moves.dart> <move_motion.dart>
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const [drawings, movesFile, motionFile] = process.argv.slice(2);
const dart = readFileSync(movesFile, 'utf8').replaceAll('\r', '');
const motion = readFileSync(motionFile, 'utf8');

const gearNames = Object.fromEntries([...dart.match(/enum Gear \{([\s\S]*?);/)[1].matchAll(/(\w+)\('([^']+)'\)/g)].map((m) => [m[1], m[2]]));
const areaNames = Object.fromEntries([...dart.match(/enum Area \{([\s\S]*?);/)[1].matchAll(/(\w+)\('([^']+)'\)/g)].map((m) => [m[1], m[2]]));

const group = (m, first) => {
  if (m.pattern === 'conditioning') return 'Cardio';
  if (m.pattern === 'mobility') return 'Stretch';
  if (m.pattern === 'core' || m.pattern === 'carry') return 'Core';
  if (m.pattern === 'push') return 'Chest';
  if (m.pattern === 'pull') return 'Back';
  if (m.pattern === 'hip') return 'Glutes';
  if (m.pattern === 'knee') return m.jumps ? 'Cardio' : 'Legs';
  if (['quads', 'calves'].includes(first)) return 'Legs';
  if (['hamstrings', 'glutes'].includes(first)) return 'Glutes';
  if (['chest', 'shoulders', 'triceps'].includes(first)) return 'Chest';
  return 'Back';
};

const list = dart.slice(dart.indexOf('static const List<Move> all'));
const moves = list.split(/^ {4}Move\($/m).slice(1).map((entry) => {
  const body = entry.split(/^ {4}\),$/m)[0];
  const text = (key) => body.match(new RegExp(`^ {6}${key}: '((?:\\\\'|[^'])*)'`, 'm'))?.[1].replaceAll("\\'", "'");
  const word = (key) => body.match(new RegExp(`^ {6}${key}: (?:\\w+\\.)?([\\w.]+),`, 'm'))?.[1];
  const words = (key) => [...(body.match(new RegExp(`^ {6}${key}: [\\[{]([^\\]}]*)`, 'm'))?.[1] ?? '').matchAll(/\w+\.(\w+)/g)].map((m) => m[1]);
  const tips = [...body.match(/^ {6}tips: \[([\s\S]*)\]/m)[1].matchAll(/'((?:\\'|[^'])*)'|"([^"]*)"/g)].map((m) => (m[1] ?? m[2]).replaceAll("\\'", "'"));
  const m = { id: text('id'), name: text('name'), pattern: word('pattern'), jumps: word('jumps') === 'true' };
  const move = motion.match(new RegExp(`'${m.id}': MoveMotion\\((\\d+)([^)]*)\\)`));
  if (!m.id || !m.name || !move || tips.length < 2) throw new Error(`Could not read ${m.id ?? body.slice(0, 80)}`);
  const areas = words('areas');
  const places = words('places');
  return {
    ...m,
    group: group(m, areas[0]),
    areas: areas.map((a) => areaNames[a]),
    level: Number(word('level')),
    places: places.length ? places : ['home', 'gym'],
    gear: words('gear'),
    anyGear: words('anyGear'),
    hold: word('dose') === 'seconds',
    perSide: word('perSide') === 'true',
    loads: words('loads'),
    warmUp: word('warmUp') === 'true',
    coolDown: word('coolDown') === 'true',
    easier: text('easier'),
    harder: text('harder'),
    loops: move[2].includes('loops: true'),
    tips,
  };
});

mkdirSync('public/moves', { recursive: true });
const have = new Set(readdirSync(drawings));
for (const m of moves) for (const who of ['man', 'woman']) for (const side of ['a', 'b']) {
  const file = `${who}_${m.id}_${side}.mv`;
  if (!have.has(file)) throw new Error(`Missing drawing ${file}`);
  copyFileSync(`${drawings}/${file}`, `public/moves/${file}`);
}
// The key joint and its angles, and 13 more exercises, were added later in this repo: keep them.
for (const old of JSON.parse(readFileSync('public/moves.json')).moves) {
  const m = moves.find((x) => x.id === old.id);
  if (m && old.joint) Object.assign(m, { joint: old.joint, angles: old.angles });
  if (!m) moves.push(old);
}
writeFileSync('public/moves.json', JSON.stringify({ gear: gearNames, moves }, null, 1) + '\n');
console.log(moves.length, 'exercises');
