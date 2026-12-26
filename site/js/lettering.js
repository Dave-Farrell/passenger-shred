// Striped 1970s lettering, drawn from scratch so there is no font to download.
// Each letter is a single line (its skeleton). Stroking that line several times, each time thinner and in the next
// colour, turns it into parallel stripes, the way sign painters did it.
const SK = {                                                // [width, skeleton] on a 100-unit-high grid
  A: [60, 'M0 100V30A30 30 0 0 1 60 30V100M0 62H60'], B: [58, 'M0 0H32A24 24 0 0 1 32 48H0M32 48A26 26 0 0 1 32 100H0V0'],
  C: [58, 'M58 24A29 29 0 0 0 0 29V71A29 29 0 0 0 58 76'], D: [60, 'M0 0H24A36 36 0 0 1 60 36V64A36 36 0 0 1 24 100H0Z'],
  E: [54, 'M54 0H28A28 28 0 0 0 0 28V72A28 28 0 0 0 28 100H54M0 50H48'], F: [54, 'M54 0H28A28 28 0 0 0 0 28V100M0 50H46'],
  G: [60, 'M58 22A30 30 0 0 0 0 30V70A30 30 0 0 0 60 70V54H34'], H: [58, 'M0 0V100M58 0V100M0 50H58'], I: [0, 'M0 0V100'],
  J: [46, 'M46 0V74A23 26 0 0 1 0 74'], K: [56, 'M0 0V100M56 0L2 56M22 38L56 100'], L: [50, 'M0 0V72A28 28 0 0 0 28 100H50'],
  M: [84, 'M0 100V21A21 21 0 0 1 42 21V100M42 21A21 21 0 0 1 84 21V100'], N: [58, 'M0 100V29A29 29 0 0 1 58 29V100'],
  O: [60, 'M0 30A30 30 0 0 1 60 30V70A30 30 0 0 1 0 70Z'], P: [58, 'M0 100V0H29A29 29 0 0 1 29 58H0'], Q: [60, 'M0 30A30 30 0 0 1 60 30V70A30 30 0 0 1 0 70ZM34 68L62 104'],
  R: [58, 'M0 100V0H29A28 28 0 0 1 29 56H0M29 56A29 29 0 0 1 58 85V100'], S: [56, 'M54 22A26 24 0 0 0 28 0A25 25 0 0 0 28 50A25 25 0 0 1 28 100A26 24 0 0 1 2 78'],
  T: [60, 'M0 0H60M30 0V100'], U: [58, 'M0 0V71A29 29 0 0 0 58 71V0'], V: [60, 'M0 0L30 100L60 0'], W: [84, 'M0 0V79A21 21 0 0 0 42 79V0M42 79A21 21 0 0 0 84 79V0'],
  X: [58, 'M0 0L58 100M58 0L0 100'], Y: [58, 'M0 0V28A29 28 0 0 0 58 28V0M29 56V100'], Z: [58, 'M0 0H58L0 100H58'],
  0: [58, 'M0 29A29 29 0 0 1 58 29V71A29 29 0 0 1 0 71Z'], 1: [22, 'M0 20L22 0V100'], 2: [56, 'M0 28A28 28 0 0 1 56 28C56 54 0 70 0 100H56'],
  3: [54, 'M2 16A26 24 0 1 1 28 48H22M28 48A26 26 0 1 1 0 82'], 4: [58, 'M42 100V0L0 68H58'], 5: [54, 'M50 0H4V42H26A28 29 0 0 1 26 100A28 24 0 0 1 0 84'],
  6: [56, 'M48 2C14 14 0 40 0 72A28 28 0 1 0 28 44C12 44 0 56 0 72'], 7: [56, 'M0 0H56L20 100'], 8: [56, 'M28 48A24 24 0 1 1 28.1 48A28 26 0 1 1 28 48'], 9: [56, 'M8 98C42 86 56 60 56 28A28 28 0 1 0 28 56C44 56 56 44 56 28'],
  '×': [40, 'M0 44L40 96M40 44L0 96'], '%': [50, 'M50 0L0 100M8 12V14M42 86V88'], '-': [34, 'M0 52H34'], ' ': [16, ''],
};
/* Letters that end in an open arm look too far from their neighbours, so tuck them in: [left, right]. */
const TUCK = { T: [15, 15], E: [0, 13], F: [0, 16], L: [0, 15], Z: [12, 12], X: [6, 6], V: [6, 6], K: [0, 6], C: [0, 6], S: [3, 3], J: [8, 0], 7: [10, 8], 2: [0, 8], 4: [0, 6] };
export const SUNSET = ['#2a0f0a', '#f8e6bd', '#c23c1f', '#ee8326', '#fbca55'];
export const WEIGHT = [38, 29, 22, 14, 6];

/** Place the letters of a word: [{d, x}] plus the total width. */
export function setWord(text, gap = 42) {
  const out = []; let x = 0;
  for (const ch of text.toUpperCase()) { const [w, d] = SK[ch] || SK[' '], [l, r] = TUCK[ch] || [0, 0]; if (out.length) x -= l; out.push({ d, x, w }); x += w + gap - r; }
  return { glyphs: out, width: x - gap };
}
const bands = (inner, colors, weight, extra = '') => `<g fill="none" stroke-linejoin="round" ${extra}>` +
  `<g transform="translate(5 7)" stroke="${colors[0]}" stroke-width="${weight[0]}">${inner}</g>` +
  colors.map((c, i) => `<g stroke="${c}" stroke-width="${weight[i]}">${inner}</g>`).join('') + '</g>';

export function wordSvg(text, colors = SUNSET) {
  const { glyphs, width } = setWord(text), inner = glyphs.map(g => `<path transform="translate(${g.x} 0)" d="${g.d}"/>`).join('');
  return `<svg class="word" viewBox="-20 -20 ${width + 46} 148" role="img" aria-label="${text}">${bands(inner, colors, WEIGHT)}</svg>`;
}
/** The title. The last leg of PASSENGER runs down past SHRED and off the edge of the screen like a painted wall stripe. */
export function logoSvg() {
  const a = setWord('PASSENGER'), b = setWord('SHRED'), r = a.glyphs[a.glyphs.length - 1], x = r.x + r.w;
  r.d = 'M0 100V0H29A28 28 0 0 1 29 56H0M29 56A29 29 0 0 1 58 85V100';
  const inner = a.glyphs.map(g => `<path transform="translate(${g.x} 0)" d="${g.d}"/>`).join('') + b.glyphs.map(g => `<path transform="translate(${g.x} 152)" d="${g.d}"/>`).join('') + `<path d="M${x} 98V198A54 54 0 0 0 ${x + 54} 252H4000"/>`;
  return `<svg class="logo" viewBox="-20 -20 ${a.width + 46} 300" role="img" aria-label="Passenger Shred">${bands(inner, SUNSET, WEIGHT)}</svg>`;
}
/** Draw striped text on a canvas. h is the letter height in canvas units; returns the width used. */
export function drawWord(c, text, x, y, h, colors = SUNSET) {
  const { glyphs, width } = setWord(text), k = h / 100; c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = 'round';
  colors.forEach((col, i) => { c.strokeStyle = col; c.lineWidth = WEIGHT[i]; for (const g of glyphs) { c.save(); c.translate(g.x, 0); c.stroke(new Path2D(g.d)); c.restore(); } });
  c.restore(); return width * k;
}
