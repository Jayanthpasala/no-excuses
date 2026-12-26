// A photo of a plate: which foods, and about how much. The photo is read once and not kept by us.
import { ask, fail, guard, many, number, pick, shape, text } from './_sarvam.js';
import { pay, PRICE } from './_meter.js';
import { person } from './_who.js';
import { tidyFood } from './_agent.js';

const MAX_BYTES = 1_500_000;
const ASK = `This is a photo of food eaten in India. List each food you can see. name in simple English, using the Indian name when there is one. count and unit: how many pieces, bowls or glasses. grams, protein_g and kcal are your best guess for the whole amount of that food. group: grain (rice, roti, idli, dosa, bread), protein (dal, sambar, beans, egg, meat, fish, nuts, paneer), vegetable, fruit, dairy (curd, milk, buttermilk) or other (tea, sweets, fried snacks). Count the same food once. Leave out empty bowls and plates. If there is no food, the list is empty.`;
const SHAPE = shape({ items: many(shape({ name: text, count: number, unit: text, grams: number, protein_g: number, kcal: number, group: pick(['grain', 'protein', 'vegetable', 'fruit', 'dairy', 'other']) }), 20) });

export async function POST(request) {
  const no = guard(request, MAX_BYTES, 2);
  if (no) return no;
  const who = await person(request);
  if (who.no) return who.no;
  let photo;
  try { photo = (await request.formData()).get('photo'); } catch { /* answered below */ }
  if (!(photo?.size > 1000) || photo.type !== 'image/jpeg') return fail(400, 'That photo could not be read. Try another one.');
  const spent = await pay(who.id, PRICE.photo);
  if (spent) return spent;
  try {
    const url = `data:image/jpeg;base64,${Buffer.from(await photo.arrayBuffer()).toString('base64')}`;
    const seen = await ask(ASK, [{ type: 'text', text: 'What is on this plate?' }, { type: 'image_url', image_url: { url } }], SHAPE, { model: 'glm5.3-flash', tokens: 2000, wait: 40_000 });
    return Response.json({ items: tidyFood(seen.items) });
  } catch (error) {
    console.error(error.name, error.message);
    return fail(502, 'The photo could not be read just now. Try again, or say what you ate.');
  }
}
