// Draws the form lines over an exercise drawing: the body as straight lines, and the angle of the joint that matters.
// The joints come from the 3D figures the drawings were made with, so they are exact.
const CHAIN = [[2, 1], [1, 0], [0, 3], [3, 4], [4, 5], [5, 6]]; // wrist, elbow, shoulder, hip, knee, ankle, toes
const JOINT = { elbow: [0, 1, 2], shoulder: [3, 0, 1], hip: [0, 3, 4], knee: [3, 4, 5], ankle: [4, 5, 6] };
const MARK = '#c4124f', HALO = '#ffffff';

export async function loadForm(id) {
  const answer = await fetch(`/form/${id}.json`);
  if (!answer.ok) throw new Error(`No form lines for ${id}`);
  return answer.json();
}

export function formLines(form, who, view) {
  const { frames, angle } = form[who], rows = form[who][view];

  return (ctx, t) => {
    let k = 0;
    while (k < frames.length - 2 && frames[k + 1] <= t) k++;
    const f = Math.min(1, Math.max(0, (t - frames[k]) / (frames[k + 1] - frames[k])));
    const now = rows[k].map((v, i) => v + (rows[k + 1][i] - v) * f);
    const at = (row, j) => [row[j * 2], row[j * 2 + 1]];
    const line = (row, pairs, width, colour) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const [a, b] of pairs) { ctx.moveTo(...at(row, a)); ctx.lineTo(...at(row, b)); }
      ctx.stroke();
    };

    ctx.globalAlpha = 1;
    ctx.lineCap = ctx.lineJoin = 'round';
    line(now, CHAIN, 9, HALO);
    line(now, CHAIN, 4, MARK);
    if (!form.key) return;

    const [a, b, c] = JOINT[form.key];
    const [x, y] = at(now, b);
    const one = Math.atan2(at(now, a)[1] - y, at(now, a)[0] - x), two = Math.atan2(at(now, c)[1] - y, at(now, c)[0] - x);
    let turn = two - one;
    turn -= Math.round(turn / (2 * Math.PI)) * 2 * Math.PI; // the short way round
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, 52, one, one + turn, turn < 0);
    ctx.closePath();
    ctx.fillStyle = 'rgb(196 18 79 / .28)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, 7);
    ctx.fillStyle = HALO;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = MARK;
    ctx.stroke();

    // the number sits on the open side of the joint, clear of the body
    const mid = one + turn / 2, text = `${Math.round(angle[k] + (angle[k + 1] - angle[k]) * f)}°`;
    ctx.font = '700 44px "Anek Latin", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tx = Math.min(670, Math.max(50, x + Math.cos(mid) * 104)), ty = Math.min(690, Math.max(30, y + Math.sin(mid) * 104));
    ctx.lineWidth = 10;
    ctx.strokeStyle = HALO;
    ctx.strokeText(text, tx, ty);
    ctx.fillStyle = MARK;
    ctx.fillText(text, tx, ty);
  };
}
