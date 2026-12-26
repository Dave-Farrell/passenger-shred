// The show that builds up during a long run of notes: stars off every hit, stripes racing beside the road, sunbeams, and the
// words for a great run. When it happens is decided in rules.js. Everything detailed is painted once by prepare() and stamped after that.
import { S, app, LANES, still, clamp } from './core.js';
import { drawWord, setWord } from './lettering.js';
import { heatOf, SHOUT } from './rules.js';

const SUN = ['#fbca55', '#ee8326', '#c23c1f'], STAR = ['#eafffb', '#6fd0c4', '#2b8f8a'], INK = '#2a0f0a';
const N = 72, px = new Float32Array(N), py = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N), size = new Float32Array(N), col = new Uint8Array(N), born = new Float64Array(N).fill(-1e9);
const seen = new Float64Array(5), LIFE = 620;
let v = null, stars = null, cell = 0, beams = [], sides = [], words = null, box = null, next = 0, long = 0, bright = 0, was = 0, run = 0, last = 0;

/* ---------- painted once per screen size ---------- */
export function prepare(view, sunX, sunY, blank) {
  v = view; const { W, D, hy, hw } = v, r = hw * .05; cell = r * 2.6;
  stars = blank(cell * D * 6, cell * D); let c = stars.getContext('2d'); c.scale(D, D); c.lineJoin = 'round';
  [...LANES, SUN[0]].forEach((f, i) => {
    c.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, q = k % 2 ? r * .46 : r; c.lineTo((i + .5) * cell + Math.cos(a) * q, cell / 2 + Math.sin(a) * q); } c.closePath();
    c.strokeStyle = INK; c.lineWidth = r * .42; c.stroke(); c.strokeStyle = '#fff3d6'; c.lineWidth = r * .2; c.stroke(); c.fillStyle = f; c.fill();
  });
  // the stripes beside the road, left side only: the right side is the same picture flipped. Once in sunset colours, once for star power.
  sides = [SUN, STAR].map(C => {
    const b = blank(v.cx * D, (v.H - hy) * D), x = b.getContext('2d'), k = v.sy - hy, far = (v.H - hy) / k; x.scale(D, D);
    [[INK, 1.06, 1.27], ...C.map((f, i) => [f, 1.08 + i * .057, 1.137 + i * .057])].forEach(([f, w0, w1]) => { x.fillStyle = f; x.beginPath(); x.moveTo(v.cx, 0); x.lineTo(v.cx - hw * w0 * far, k * far); x.lineTo(v.cx - hw * w1 * far, k * far); x.fill(); }); return b;
  });
  // two sets of sunbeams that take turns, at half size because they have no detail
  beams = [0, 1].map(o => {
    const b = blank(W / 2, hy / 2), x = b.getContext('2d'), far = W + hy; x.scale(.5, .5); x.fillStyle = '#fff3d6';
    for (let k = o; k < 32; k += 2) { const a = k * Math.PI / 16, e = a + Math.PI / 16; x.beginPath(); x.moveTo(sunX, sunY); x.lineTo(sunX + Math.cos(a) * far, sunY + Math.sin(a) * far); x.lineTo(sunX + Math.cos(e) * far, sunY + Math.sin(e) * far); x.fill(); } return b;
  });
  // the words go in the open sky: beside the score where there is room, under it on a narrow screen. One line or two, whichever comes out bigger.
  const z = clamp(W * .045, 20, 34), panel = Math.min(186, W * .3 + 16) + 14, beside = W - panel - 96 >= 330, x0 = beside ? panel + 16 : 12, x1 = beside ? W - 80 : W - 12, y0 = beside ? 14 : z * 2 + 112, y1 = Math.max(y0 + 60, hy - 4);
  const w = SHOUT.split(' '), fit = lines => Math.min((x1 - x0) * 100 / (Math.max(...lines.map(t => setWord(t).width)) + 60), (y1 - y0) / (lines.length * 1.5));
  const lines = [[SHOUT], [w.slice(0, -1).join(' '), w[w.length - 1]]].sort((a, b) => fit(b) - fit(a))[0], h = Math.min(fit(lines), 84), wide = lines.map(t => setWord(t).width * h / 100), bw = Math.max(...wide) + h * .6, bh = lines.length * h * 1.5;
  words = blank(bw * D, bh * D); c = words.getContext('2d'); c.scale(D, D); lines.forEach((t, i) => drawWord(c, t, (bw - wide[i]) / 2, h * (.25 + i * 1.5), h));
  box = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: bw, h: bh };
}
export function reset() { born.fill(-1e9); seen.set(app.fx); long = bright = was = run = last = 0; }

/* ---------- stars: where they are follows from when they were thrown, so nothing is updated between frames ---------- */
function toss(x, y, n, c, ms, push = 1, side = 0) {
  if (still()) return;                                      // "only the notes move", for people who get carsick
  for (let k = 0; k < n; k++) {
    const i = next = (next + 1) % N; px[i] = x; py[i] = y; col[i] = c; born[i] = ms; size[i] = .55 + Math.random() * .5;
    vx[i] = v.hw * ((Math.random() - .5) * 1.5 + side) * push; vy[i] = -v.hw * (.55 + Math.random() * .6) * push;
  }
}

/** Behind the palms and the notes. s is how far the road has rolled, edge(z) how big things are at a distance. */
export function beamsAt(g, G, ms) {
  const hot = S.combo && G && G.mode === 'play', heat = hot ? heatOf(G.streak) : 0, dt = Math.min(.1, (ms - last) / 1000) * (last ? 1 : 0); last = ms;
  const ease = Math.min(1, dt * (heat ? 2.6 : 6)); long += ((heat > 2 ? 1 : heat > 1 ? .5 : 0) - long) * ease; bright += ((heat > 3 ? 1 : 0) - bright) * ease;
  if (!hot) return; const cry = shouting(G, ms), a = bright * .13 + cry * .2; if (a < .01) return;
  g.globalAlpha = a; g.drawImage(beams[still() ? 0 : G.beat >> 1 & 1], 0, 0, v.W, v.hy); g.globalAlpha = 1;
}
const shouting = (G, ms) => { const a = (ms - G.shout) / 2300; return a >= 0 && a < 1 ? Math.min(1, a * 12, (1 - a) * 6) : 0; };

export function stripes(g, G, s, persp) {
  if (long < .02) return; const { cx, hw, hy, D } = v, k = v.sy - hy, near = (v.H - hy) / k, far = near * (1 - long) ** 1.5, b = sides[G.spOn ? 1 : 0], top = Math.round(k * far * D), y0 = Math.round(hy * D) / D;
  const side = () => { const h = b.height - top; if (h > 0) g.drawImage(b, 0, top, b.width, h, 0, y0 + top / D, b.width / D, h / D); };
  side(); g.save(); g.translate(b.width * 2 / D, 0); g.scale(-1, 1); side(); g.restore();
  if (still()) return; g.fillStyle = '#fff3d6';               // the dashes that race past: a slanted fillRect each, so no shapes are traced while playing
  for (let i = 0; i < 9; i++) { const z = i * .13 + .13 - s % .13, a = persp(z), e = persp(Math.max(-.12, z - .05)); if (a > far) for (const d of [-hw, hw]) { g.save(); g.transform(d * .015 * (a + e), 0, d * 1.15 * (e - a), k * (e - a), cx + d * 1.15 * a, hy + k * a); g.fillRect(0, 0, 1, 1); g.restore(); } }
}

/** In front of the notes: new stars for new hits, the stars in the air, and the words. */
export function front(g, G, ms, X) {
  if (!S.combo || G.mode !== 'play') return; const heat = heatOf(G.streak), { W, D, cx, sy, hw } = v;
  for (let f = 0; f < 5; f++) if (app.fx[f] !== seen[f]) {
    seen[f] = app.fx[f]; if (!heat) continue; const n = [0, 3, 4, 5, 6][heat];
    if (G.drums && f === 4) { toss(cx - hw, sy, n >> 1, 4, ms, 1, -.3); toss(cx + hw, sy, n >> 1, 4, ms, 1, .3); } else toss(X(f, 1), sy, n, G.drums ? [1, 2, 3, 0][f] : f, ms);
  }
  if (heat > was && heat < 4) toss(60, clamp(W * .045, 20, 34) * 1.6 + 28, 9, 5, ms, .8);                 // the multiplier went up
  if (Math.floor(G.streak / 50) > run) { toss(cx - hw * 1.1, sy, 12, 5, ms, 1.9, .1); toss(cx + hw * 1.1, sy, 12, 5, ms, 1.9, -.1); }   // every fifty: a fountain on each side
  was = heat; run = Math.floor(G.streak / 50);
  for (let i = 0; i < N; i++) {
    const a = ms - born[i]; if (a < 0 || a > LIFE) continue; const t = a / 1000, q = cell * size[i] * (1 - a / LIFE * .5);
    g.globalAlpha = Math.min(1, (1 - a / LIFE) * 2.2); g.drawImage(stars, col[i] * cell * D, 0, cell * D, cell * D, px[i] + vx[i] * t - q / 2, py[i] + vy[i] * t + hw * 1.5 * t * t - q / 2, q, q);
  }
  g.globalAlpha = 1; const on = shouting(G, ms); if (!on) return;
  const t = (ms - G.shout) / 1000, k = still() ? 1 : t < .13 ? .6 + t / .13 * .5 : t < .24 ? 1.1 - (t - .13) / .11 * .1 : 1 + Math.sin(t * 9) * .012;
  if (G.cried !== G.shout) { G.cried = G.shout; for (let i = 0; i < 5; i++) toss(box.x + (i - 2) * box.w * .22, box.y, 4, 5, ms, 1.3); }
  g.globalAlpha = on; g.drawImage(words, box.x - box.w * k / 2, box.y - box.h * k / 2, box.w * k, box.h * k); g.globalAlpha = 1;
}
