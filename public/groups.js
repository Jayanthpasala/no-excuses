// How exercises are sorted everywhere: first by place, then by the body part they mainly work.
export const PLACES = [['home', 'At home'], ['gym', 'At the gym']];
export const PARTS = [['chest', 'Chest'], ['shoulders', 'Shoulders'], ['arms', 'Arms'], ['back', 'Back'], ['belly', 'Belly'], ['legs', 'Legs'], ['hips', 'Hips and back of legs'], ['whole', 'Whole body'], ['stretch', 'Stretches']];
const MAIN = { Chest: 'chest', Shoulders: 'shoulders', Triceps: 'arms', Biceps: 'arms', Back: 'back', Lats: 'back', Core: 'belly', Quadriceps: 'legs', Calves: 'legs', Glutes: 'hips', Hamstrings: 'hips', 'Full body': 'whole' };
const PLAIN = { Quadriceps: 'Front of thighs', Hamstrings: 'Back of thighs', Glutes: 'Glutes', Lats: 'Sides of back', Triceps: 'Back of arms', Biceps: 'Front of arms', Core: 'Belly', 'Full body': 'Whole body' };

export const partOf = (m) => (m.group === 'Stretch' ? 'stretch' : m.group === 'Cardio' ? 'whole' : MAIN[m.areas[0]]);
export const plain = (area) => PLAIN[area] ?? area;

// [{ key, title, moves }] for one place, only the parts that have something.
export const grouped = (moves, place) => PARTS.map(([key, title]) => ({ key, title, moves: moves.filter((m) => m.places.includes(place) && partOf(m) === key) })).filter((g) => g.moves.length);
