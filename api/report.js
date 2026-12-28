// A lab report: Sarvam's document AI reads the numbers, our own rules compare them with the printed range,
// and Sarvam 105B explains them in simple words. It explains; it never names an illness or a medicine.
import { ask, fail, guard, jot, LANGUAGES, many, sarvam, shape, speak, text } from './_sarvam.js';
import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { pay, PRICE } from './_meter.js';
import { person } from './_who.js';

const MAX_BYTES = 4_000_000; // the most a request may carry on our host
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };
const STARTS = { 'image/jpeg': 'ffd8ff', 'image/png': '89504e47', 'application/pdf': '25504446' }; // the first bytes of a real file, so a long PDF cannot pass as a photo
const READ = {
  type: 'object',
  properties: {
    report_date: { type: 'string', description: 'Date the sample was collected, as YYYY-MM-DD' },
    tests: { type: 'array', description: 'Every laboratory test in the report', items: { type: 'object', properties: {
      name: { type: 'string', description: 'Test name as printed' }, result: { type: 'string', description: 'Measured value, number only' },
      unit: { type: 'string' }, reference_range: { type: 'string', description: 'Normal range exactly as printed' },
    } } },
  },
};
// Sarvam charges for each page, and one PDF can hold hundreds. Only the first pages go on; whatever else is hidden in the file stays behind.
export const MAX_PAGES = 5;
export async function firstPages(bytes) {
  const from = await PDFDocument.load(bytes, { updateMetadata: false }), to = await PDFDocument.create(), pages = Math.min(MAX_PAGES, from.getPageCount());
  for (const page of await to.copyPages(from, [...Array(pages).keys()])) to.addPage(page);
  return { pages, bytes: await to.save() };
}
const num = (x) => { const m = /-?\d[\d,]*(?:\.\d+)?/.exec(String(x ?? '')); return m ? Number(m[0].replace(/,/g, '')) : NaN; };

// "13.0 - 17.0", "< 130", "Up to 40", "> 40". Anything else has no range, and then we do not judge.
export function rangeOf(printed) {
  const s = String(printed ?? '').replace(/[–—]/g, '-').replace(/,/g, '').toLowerCase();
  const all = s.match(/\d+(?:\.\d+)?\s*(?:-|to)\s*\d+(?:\.\d+)?/g);
  if (all?.length > 1) return {}; // one range for men and another for women: the person's doctor decides
  if (all) { const [low, high] = all[0].split(/-|to/).map(Number); return low < high ? { low, high } : {}; }
  const one = s.match(/\d+(?:\.\d+)?/g);
  if (one?.length !== 1) return {};
  if (/<|≤|up ?to|less|below|under/.test(s)) return { high: Number(one[0]) };
  if (/>|≥|more|above|over/.test(s)) return { low: Number(one[0]) };
  return {};
}

export function judge(tests) {
  return (Array.isArray(tests) ? tests : []).slice(0, 60).map((t) => {
    const value = num(t?.result), { low, high } = rangeOf(t?.reference_range);
    if (!t?.name || !Number.isFinite(value)) return null;
    const flag = low === undefined && high === undefined ? 'unknown' : value < low ? 'low' : value > high ? 'high' : 'fine';
    return { name: String(t.name).slice(0, 60), value, unit: String(t.unit ?? '').slice(0, 16), range: String(t.reference_range ?? '').slice(0, 60), low, high, flag };
  }).filter(Boolean);
}

async function read(bytes, type) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), `report.${TYPES[type]}`);
  form.append('schema', JSON.stringify(READ));
  form.append('language', 'en-IN');
  form.append('output_format', 'json');
  form.append('mode', 'basic');
  const { job_id: id } = await sarvam('/doc-ai/v1/job/extract', form, { wait: 20_000 });
  for (const until = Date.now() + 35_000; Date.now() < until;) {
    await new Promise((r) => setTimeout(r, 1200));
    const { status } = await sarvam(`/doc-ai/v1/job/${id}/status`);
    if (status === 'completed') return (await sarvam(`/doc-ai/v1/job/${id}/results`)).result ?? {};
    if (/fail|error|cancel/i.test(status)) break;
  }
  throw new Error('report not read');
}

// The made-up report in public/sample-report.png. It is the only one read without a login: a real one belongs to someone who has read the privacy page.
export const SAMPLE = '344068cebbfe0859ddf945a22be76da4dc0b617a9eace8d0f399a5872cd1cfd3';

export async function POST(request) {
  const no = guard(request, MAX_BYTES, 5);
  if (no) return no;
  const who = await person(request);
  if (who.no) return who.no;
  let file, lang;
  try { const form = await request.formData(); file = form.get('report'); lang = form.get('lang'); } catch { /* answered below */ }
  if (!Object.hasOwn(LANGUAGES, lang)) return fail(400, 'Please pick a language.');
  if (!(file?.size > 500) || !TYPES[file.type]) return fail(400, 'Choose a photo or a PDF of the report.');
  let bytes = new Uint8Array(await file.arrayBuffer()), pages = 1;
  if (who.guest && createHash('sha256').update(bytes).digest('hex') !== SAMPLE) return fail(401, 'Your own report needs a login. Without one, try the made-up report.');
  if (!Buffer.from(bytes.subarray(0, 4)).toString('hex').startsWith(STARTS[file.type])) return fail(400, 'Choose a photo or a PDF of the report.');
  if (TYPES[file.type] === 'pdf') {
    try { ({ bytes, pages } = await firstPages(bytes)); } catch { return fail(400, 'That PDF is locked or damaged. Take a photo of the page with the numbers.'); }
  }
  const spent = await pay(who.id, PRICE.think + pages * PRICE.page);
  if (spent) return spent;
  try {
    const found = await read(bytes, file.type), tests = judge(found.tests);
    if (!tests.length) return fail(422, 'No lab results were found in that. Try a clearer photo of the page with the numbers.');
    const off = tests.filter((t) => t.flag === 'low' || t.flag === 'high'), date = /^\d{4}-\d{2}-\d{2}$/.test(found.report_date) ? found.report_date : null;
    // Only the numbers go on from here, not the name on the report.
    const language = LANGUAGES[lang];
    const said = await ask(`You explain a lab report to a person with no medical knowledge. You are not a doctor. Never name an illness they might have, never name a medicine or a dose, never say they are healthy or safe. The comparison with the normal range is already done, do not change it.
about: one entry for each result listed under OUTSIDE, same name, one simple English sentence on what that test measures in the body.
questions: two or three short questions, in ${language} like say, that the person can ask their doctor about these results.
say: this one is NOT in English unless the language is English. It is spoken words in casual, everyday ${language}, written in the ${language} script, talking to the person as "you", at most four short sentences: which results are outside the range and whether low or high, what they are about, and to show the report to a doctor. Common English words are fine. No lists or symbols.`,
    `OUTSIDE: ${JSON.stringify(off.map(({ name, value, unit, range, flag }) => ({ name, value, unit, range, flag })))}\nINSIDE: ${tests.filter((t) => t.flag === 'fine').map((t) => t.name).join(', ') || 'none'}\nNOT COMPARED: ${tests.filter((t) => t.flag === 'unknown').map((t) => t.name).join(', ') || 'none'}`,
    shape({ say: text, questions: many(text), about: many(shape({ name: text, is: text }), 60) }), { tokens: 1600, wait: 30_000 }).catch(() => null);
    for (const t of off) t.about = String(said?.about?.find((a) => a.name === t.name)?.is ?? '').slice(0, 200);
    const say = String(said?.say ?? '').trim().slice(0, 700);
    const [audio] = say ? await Promise.all([speak(say, lang), pay(who.id, say.length * PRICE.letter)]) : [null];
    return Response.json({ date, tests, questions: (said?.questions ?? []).slice(0, 3).map((q) => String(q).slice(0, 160)), say, audio });
  } catch (error) {
    jot(error);
    return fail(502, 'The report could not be read just now. Try again in a minute.');
  }
}
