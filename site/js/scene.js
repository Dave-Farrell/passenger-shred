// Everything on the canvas. Costly things (sky, palms, notes, score) are painted once and stamped each frame,
// because path drawing and text layout are what make a tablet miss frames.
import { $, S, KIT, app, LANES, SHADE, still, clamp, mm } from './core.js';
import { au } from './audio.js';
import { drawWord } from './lettering.js';
import * as show from './show.js';

export const FACE = 'Futura,"Futura PT","Century Gothic","URW Gothic","Avenir Next","Trebuchet MS",sans-serif';
const cv = $('cv');
// "desynchronized" lets the browser put pixels on screen without waiting for the page compositor, where supported.
const g = cv.getContext('2d', { alpha: false, desynchronized: S.fast });
const K = 4;                                                // how strongly the road narrows with distance
export const view = { W: 0, H: 0, D: 1, cx: 0, hy: 0, sy: 0, hw: 0 };
let bg, mode = 'menu', place = 'malibu', drums = false, qual = 1;

/* ---------- four places, each a flat-colour poster: rings of sky around a low sun or moon ---------- */
const PLACES = {
  malibu: { name: 'Malibu, 1974', sun: [.33, '#fff4d2'], sky: ['#6b2c25', '#97391f', '#c54d20', '#e47025', '#f29637', '#f9bd58', '#fddb8c'],
    sea: ['#e79a4c', '#a9764f', '#5c7466', '#2c5f61', '#1a464d'], ground: ['#c9793f', '#7c3a26', '#3a1812'], road: ['#5c3a30', '#2c1a18', '#1a0f0f'], ink: '#2b110d', items: ['fan', 'pole', 'fan2', 'fan'] },
  miami: { name: 'Miami Beach, 1977', sun: [.34, '#fffbe8'], sky: ['#12858c', '#3aa7a3', '#79c8b6', '#b9dfc2', '#f4e8c4', '#fcd6a8', '#fcbd8c'],
    sea: ['#a5dfcb', '#5cc4b9', '#24a4a8', '#14848e', '#0e6675'], ground: ['#f7dba6', '#dfa877', '#8c5a50'], road: ['#6a5a62', '#35303f', '#1e1b28'], ink: '#0c4a4c', items: ['palm', 'palm2', 'lamp', 'palm'] },
  mulholland: { name: 'Mulholland, midnight', sun: [.7, '#f8efd2'], sky: ['#0c1322', '#122038', '#1a304d', '#274661', '#3d6072', '#5f8086'],
    ground: ['#1d2430', '#11151f', '#090b11'], road: ['#343441', '#1c1d28', '#101118'], ink: '#06080d', items: ['fan', 'lamp', 'fan2', 'pole'] },
  mojave: { name: 'Mojave, 1971', sun: [.62, '#fff0c4'], sky: ['#47202f', '#742d36', '#a63f36', '#d05d36', '#ea833d', '#f6ac58', '#fcd187'],
    ground: ['#cf6f45', '#8d3b32', '#431820'], road: ['#69413f', '#33222b', '#1d1319'], ink: '#34131b', items: ['pole', 'cactus', 'pole', 'cactus2'] },
};
export const PLACE_NAMES = Object.entries(PLACES).map(([k, p]) => [k, p.name]);

const blank = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const seeded = s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, (s >>> 0) / 4294967296);

/* ---------- roadside sprites, 300 x 600, standing on the bottom edge ---------- */
const sprites = {};
function sprite(name, ink) {
  const id = name + ink; if (sprites[id]) return sprites[id];
  const flip = /2$/.test(name), kind = name.replace('2', ''), c = blank(300, 600), x = c.getContext('2d'), r = seeded(name.length * 977 + 5);
  if (flip) { x.translate(300, 0); x.scale(-1, 1); }
  x.fillStyle = x.strokeStyle = ink; x.lineCap = 'round';
  const trunk = (bx, tx, ty, w0, w1) => { x.beginPath(); x.moveTo(bx - w0, 600); x.quadraticCurveTo(bx - w1 + (tx - bx) * .15, ty + 260, tx - w1, ty); x.lineTo(tx + w1, ty); x.quadraticCurveTo(bx + w1 + (tx - bx) * .15, ty + 260, bx + w0, 600); x.fill(); };
  if (kind === 'palm') {                                    // coconut palm: long feathered fronds
    trunk(110, 172, 150, 13, 6);
    for (const a of [-3.05, -2.65, -2.2, -1.75, -1.3, -.85, -.42, -.05, .35, 2.8]) {
      const L = 118 + r() * 22, ex = 172 + Math.cos(a) * L, ey = 148 + Math.sin(a) * L * .72 + Math.abs(Math.cos(a)) * 62, mx = 172 + Math.cos(a) * L * .55, my = 148 + Math.sin(a) * L * 1.02 - 8;
      x.lineWidth = 4; x.beginPath(); x.moveTo(172, 148); x.quadraticCurveTo(mx, my, ex, ey); x.stroke(); x.lineWidth = 2.4;
      for (let t = .12; t <= 1; t += .045) { const u = 1 - t, px = u * u * 172 + 2 * u * t * mx + t * t * ex, py = u * u * 148 + 2 * u * t * my + t * t * ey, l = 38 * Math.sin(Math.PI * Math.min(1, t * .82 + .14)); for (const s of [-.35, .5]) { x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l * .55 + s * 10, py + l * (s > 0 ? .95 : .2)); x.stroke(); } }
    }
    for (const [dx, dy] of [[-8, 8], [6, 11], [0, 16]]) { x.beginPath(); x.arc(172 + dx, 148 + dy, 7, 0, 7); x.fill(); }
  } else if (kind === 'fan') {                              // the tall skinny Los Angeles palm, with its dead-leaf skirt
    trunk(150, 158, 96, 8, 4.5); x.beginPath(); x.moveTo(150, 92); x.lineTo(138, 168); x.lineTo(158, 178); x.lineTo(178, 164); x.lineTo(166, 92); x.fill();
    for (let a = -3.5; a < .42; a += .27) { const L = 60 + r() * 14, ex = 158 + Math.cos(a) * L, ey = 90 + Math.sin(a) * L * .95 + 6; x.lineWidth = 2.6; x.beginPath(); x.moveTo(158, 92); x.lineTo(ex, ey); x.stroke(); for (let j = -3; j <= 3; j++) { x.lineWidth = 2.2; x.beginPath(); x.moveTo(158 + (ex - 158) * .55, 92 + (ey - 92) * .55); x.lineTo(ex + Math.cos(a + j * .33) * 20, ey + Math.sin(a + j * .33) * 20 + 7); x.stroke(); } }
  } else if (kind === 'pole') {
    x.fillRect(146, 130, 8, 470); x.fillRect(92, 152, 116, 7); x.fillRect(104, 186, 92, 6); for (const i of [98, 122, 172, 196]) x.fillRect(i, 142, 5, 12);
  } else if (kind === 'lamp') {
    x.fillRect(147, 170, 6, 430); x.lineWidth = 6; x.beginPath(); x.moveTo(150, 175); x.quadraticCurveTo(150, 128, 206, 126); x.stroke();
    const q = x.createRadialGradient(214, 136, 2, 214, 136, 62); q.addColorStop(0, '#fff3c8'); q.addColorStop(.18, '#ffdf94cc'); q.addColorStop(1, '#ffcf7000'); x.fillStyle = q; x.fillRect(150, 74, 128, 128);
  } else if (kind === 'cactus') {
    x.lineWidth = 30; x.beginPath(); x.moveTo(150, 600); x.lineTo(150, 372); x.stroke(); x.lineWidth = 20; x.lineJoin = 'round'; x.beginPath(); x.moveTo(150, 500); x.lineTo(98, 500); x.lineTo(98, 424); x.moveTo(150, 470); x.lineTo(200, 470); x.lineTo(200, 398); x.stroke();
  }
  return sprites[id] = c;
}

/* The waterline stays outside the row of palms, so none of them stand in the sea. */
const shoreAt = y => view.cx - (y - view.hy) * view.hw * 2.1 / (view.sy - view.hy);

const sunSize = () => Math.max(view.H * .062, Math.min(view.W, view.H) * .07), sunAt = () => [view.W * PLACES[place].sun[0], view.hy - sunSize() * (place === 'mulholland' ? 2.1 : .72)];

/* ---------- the painted backdrop ---------- */
function paint() {
  const { W, H, D, cx, hy, sy, hw } = view, P = PLACES[place]; bg = blank(W * D, H * D); const c = bg.getContext('2d', { alpha: false }), r = seeded(place.length * 131 + 7); c.scale(D, D); const shore = y => shoreAt(y);
  const R = sunSize(), [sx, syy] = sunAt();
  c.fillStyle = P.sky[0]; c.fillRect(0, 0, W, H);
  const n = P.sky.length; for (let i = 1; i < n; i++) { c.fillStyle = P.sky[i]; c.beginPath(); c.arc(sx, syy, R * (1.5 + (n - 1 - i) * (W > H ? 1.35 : 1.1)), 0, 7); c.fill(); }
  c.fillStyle = P.sun[1]; c.beginPath(); c.arc(sx, syy, R, 0, 7); c.fill();
  const shape = (col, pts) => { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0][0] * W, hy + 1); for (const [x, y] of pts) c.lineTo(x * W, hy - y * H); c.lineTo(pts[pts.length - 1][0] * W, hy + 1); c.fill(); };
  const ridge = (col, x0, x1, h0, h1, bumps) => { c.fillStyle = col; c.beginPath(); c.moveTo(x0 * W, hy + 1); const N = 60; for (let i = 0; i <= N; i++) { const t = i / N, h = h0 + (h1 - h0) * t + bumps.reduce((s, [f, a, q]) => s + Math.sin(t * f + q) * a * t ** .6, 0); c.lineTo((x0 + (x1 - x0) * t) * W, hy - Math.max(0, h) * H); } c.lineTo(x1 * W, hy + 1); c.fill(); };

  // ground first, then sea or city on top of it
  let q = c.createLinearGradient(0, hy, 0, H); P.ground.forEach((x, i) => q.addColorStop([0, .3, 1][i], x)); c.fillStyle = q; c.fillRect(0, hy, W, H - hy);
  if (P.sea) {
    const rows = P.sea.length;
    c.save(); c.beginPath(); c.moveTo(0, hy); c.lineTo(cx, hy); c.lineTo(shore(H), H); c.lineTo(0, H); c.fill(); c.clip();
    for (let i = 0; i < rows; i++) { const y = hy + (H - hy) * .62 * (i / rows) ** 1.7; c.fillStyle = P.sea[i]; c.fillRect(0, y, W, H); }
    c.fillStyle = P.sky[n - 1]; for (let i = 0; i < 15; i++) { const y = hy + 3 + i * i * H * .0021, w = R * (1.5 - i * .075) * (.6 + r() * .7); c.globalAlpha = .85 - i * .045; c.beginPath(); c.ellipse(sx + (r() - .5) * R * .5, y, Math.max(2, w), 1.2 + i * .28, 0, 0, 7); c.fill(); } c.globalAlpha = 1;
    c.restore(); c.strokeStyle = '#fff3d6'; c.lineWidth = 2; c.globalAlpha = .6; c.beginPath(); c.moveTo(cx, hy); c.lineTo(shore(H), H); c.stroke(); c.globalAlpha = 1;
  }
  if (place === 'malibu') {
    ridge('#b14e2a', .5, 1.02, 0, .17, [[7, .018, 0], [19, .008, 1]]); ridge('#7d3221', .54, 1.02, 0, .115, [[9, .016, 2], [23, .006, 0]]); ridge('#48201a', .6, 1.02, 0, .062, [[8, .012, 1], [31, .004, 0]]);
    for (let i = 0; i < 16; i++) { const x = (.7 + r() * .3) * W, y = hy - (.012 + r() * .055 * (x / W - .5) * 2) * H, w = W * .012; c.fillStyle = '#3a1712'; c.fillRect(x, y - w * .55, w * 1.5, w * .55); c.fillStyle = '#ffd98a'; c.fillRect(x + w * .25, y - w * .4, w * .3, w * .22); if (r() > .4) c.fillRect(x + w * .8, y - w * .4, w * .3, w * .22); }
  } else if (place === 'miami') {                           // Ocean Drive hotels: stepped fronts, eyebrow ledges, fins
    const col = ['#f7b59c', '#fdeac0', '#86cdbf', '#f08f7c', '#f9d27f', '#b9e0cd']; let x = .555;
    for (let i = 0; x < 1.02; i++) {
      const w = .045 + i * .012, h = (.05 + i * .017 + r() * .014), X0 = x * W, Y0 = hy - h * H, ww = w * W, hh = h * H; c.fillStyle = col[i % 6]; c.fillRect(X0, Y0, ww, hh + 1); c.fillRect(X0 + ww * .3, Y0 - hh * .16, ww * .4, hh * .17); c.fillRect(X0 + ww * .42, Y0 - hh * .34, ww * .16, hh * .2);
      c.fillStyle = '#00000022'; c.fillRect(X0 + ww * .86, Y0, ww * .14, hh); c.fillStyle = '#ffffffb0'; const fl = 3 + (i > 2); for (let k = 1; k <= fl; k++) c.fillRect(X0, Y0 + hh * k / (fl + 1) - hh * .05, ww * .86, Math.max(1, hh * .025));
      c.fillStyle = '#0f6a70'; for (let k = 0; k < fl; k++) for (let j = 0; j < 4; j++) c.fillRect(X0 + ww * (.07 + j * .2), Y0 + hh * (k + .32) / (fl + 1) + hh * .05, ww * .12, hh / (fl + 1) * .42); x += w + .006;
    }
  } else if (place === 'mulholland') {                      // the city grid, laid out below the ridge road
    c.fillStyle = '#e8a75a'; c.globalAlpha = .28; c.fillRect(0, hy - H * .006, W, H * .012); c.globalAlpha = 1;
    // avenues run away to the horizon, cross streets lie flat: dots placed in perspective, far rows first
    for (let z = 90; z >= 0; z -= .5) {
      const p = 1 / (1 + z * .16), y = hy + 1 + p * (H - hy) * .74, cross = z % 6 === 0;
      for (let k = -40; k <= 40; k++) {
        const x = cx + k * W * .3 * p; if (x < -4 || x > W + 4) continue; const main = k % 3 === 0;
        if (cross) { const n = Math.min(14, 2 + p * 30 | 0); for (let j = 0; j < n; j++) { if (r() < .22) continue; c.globalAlpha = .4 + r() * .5; c.fillStyle = r() > .85 ? '#e8653c' : '#ffce7d'; const d = .9 + p * 2.6; c.fillRect(x + j / n * W * .3 * p, y, d, d * .8); } }
        if (r() < .16) continue; const d = (main ? 1.3 : .9) + p * (main ? 4 : 2.6); c.globalAlpha = main ? .95 : .55; c.fillStyle = main ? (r() > .3 ? '#ffb45a' : '#fff0c8') : '#ffd894'; c.fillRect(x - d / 2, y, d, d * .8);
      }
    } c.globalAlpha = 1;
    ridge('#0a0e17', -.02, .36, .05, 0, [[8, .012, 2]]); ridge('#070a11', .62, 1.02, 0, .075, [[7, .014, 0], [21, .005, 1]]);
    c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { c.globalAlpha = r() * .7; c.fillRect(r() * W, r() * hy * .75, 1.4, 1.4); } c.globalAlpha = 1;
    q = c.createLinearGradient(0, H * .62, 0, H); q.addColorStop(0, '#090b1100'); q.addColorStop(1, '#090b11'); c.fillStyle = q; c.fillRect(0, H * .55, W, H * .45);
  } else {
    shape('#b34b3d', [[0, .05], [.07, .06], [.1, .12], [.23, .125], [.26, .05], [.36, .035], [.42, .012], [.6, .012], [.66, .04], [.7, .095], [.79, .1], [.82, .045], [1, .06]]);
    shape('#742b33', [[0, .09], [.05, .095], [.08, .04], [.2, .025], [.34, .004], [.7, .004], [.84, .025], [.9, .075], [.97, .08], [1, .07]]);
  }
  // the road
  const pb = (H - hy) / (sy - hy), tri = (w, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(cx, hy); c.lineTo(cx + hw * w * pb, H); c.lineTo(cx - hw * w * pb, H); c.fill(); };
  tri(1.16, P.road[0]); tri(1.05, '#f6e7c4'); q = c.createLinearGradient(0, hy, 0, H); P.road.forEach((x, i) => q.addColorStop([0, .35, 1][i], x)); tri(1.02, q);
  if (mode === 'play') { c.strokeStyle = '#f6e7c4'; c.globalAlpha = .2; c.lineWidth = 2; for (let i = 0; i < 5; i++) { const x = (i - 2) * .4 * hw; c.beginPath(); c.moveTo(cx, hy); c.lineTo(cx + x * pb, H); c.stroke(); } c.globalAlpha = 1; }
  if (mode === 'play' && app.keys && matchMedia('(any-hover:hover) and (any-pointer:fine)').matches) {   // which key plays which lane
    const s = hw * .165, keys = drums ? [...app.keys.slice(0, 4), app.kick] : app.keys; c.fillStyle = '#f6e7c4'; c.font = `700 ${Math.round(s * .5)}px ${getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let f = 0; f < 5; f++) c.fillText(keys[f], X(f, 1), sy + s * 1.1);
  } else if (mode === 'play' && drums) { const s = hw * .165; c.fillStyle = '#f6e7c4'; c.font = `700 ${Math.round(s * .5)}px ${getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Kick', X(4, 1), sy + s * 1.1); }
  if (S.grain) {                                            // film grain, baked into the picture so it costs nothing per frame
    const t = blank(220, 220), x = t.getContext('2d'), im = x.createImageData(220, 220); for (let i = 0; i < im.data.length; i += 4) { const v = r() > .5 ? 255 : 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = r() * 17; }
    x.putImageData(im, 0, 0); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = c.createPattern(t, 'repeat'); c.fillRect(0, 0, bg.width, bg.height);
  }
}

/* ---------- note stamps: every colour and kind painted once at full size ---------- */
let gems, gw, gh; const KINDS = ['strum', 'hopo', 'tap'], GOLD = ['#bff3ea', '#2b8f8a'], DEAD = ['#6d5f5c', '#3b302f'];
function stampGems() {
  const { hw, D } = view, r = hw * .165; gw = r * 2.5; gh = r * 1.62; gems = blank(gw * D * 7, gh * D * 8); const c = gems.getContext('2d'); c.scale(D, D);
  const ell = (x, y, rr, col, k = .42) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rr, rr * k, 0, 0, 7); c.fill(); };
  const cell = (col, row, top, side, kind, glow) => {
    const x = (col + .5) * gw, y = (row + .5) * gh; ell(x, y + r * .26, r * 1.02, '#00000055'); ell(x, y + r * .17, r, side); ell(x, y, r, top);
    c.strokeStyle = '#ffffff70'; c.lineWidth = r * .05; c.beginPath(); c.ellipse(x, y - r * .01, r * .93, r * .38, 0, 3.4, 6); c.stroke();
    if (kind === 'tap') ell(x, y - r * .08, r * .62, '#1c1010'); else if (kind === 'hopo') ell(x, y - r * .08, r * .72, '#fffaf0'); else { ell(x, y - r * .05, r * .54, '#1c1010'); ell(x, y - r * .12, r * .42, '#fff3d6'); }
    if (glow) { c.strokeStyle = '#eafffb'; c.lineWidth = Math.max(1.5, r * .11); c.beginPath(); c.ellipse(x, y, r * 1.13, r * .5, 0, 0, 7); c.stroke(); }
  };
  // rows: strum, hopo, tap, then the same three glowing for star phrases, then the two states of the target ring. columns: 5 lanes, star power, missed
  for (let k = 0; k < 3; k++) for (const glow of [0, 1]) { for (let f = 0; f < 5; f++) cell(f, k + glow * 3, LANES[f], SHADE[f], KINDS[k], glow); cell(5, k + glow * 3, ...GOLD, KINDS[k], glow); cell(6, k + glow * 3, ...DEAD, KINDS[k], 0); }
  for (let f = 0; f < 5; f++) for (const on of [0, 1]) { const x = (f + .5) * gw, y = (6.5 + on) * gh, q = r * 1.06; ell(x, y + q * .13, q, SHADE[f]); ell(x, y, q, LANES[f]); ell(x, y, q * .77, on ? LANES[f] : '#1c1010'); if (on) ell(x, y, q * .42, '#fffaf0'); }
}
const stamp = (col, row, x, y, p) => g.drawImage(gems, col * gw * view.D, row * gh * view.D, gw * view.D, gh * view.D, x - gw * p / 2, y - gh * p / 2, gw * p, gh * p);

/* ---------- sizing and quality ---------- */
export function size() {
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight, dash = document.querySelector('.dash').offsetTop || H * .56, D = dpr * (S.qual === 'low' ? .6 : S.qual === 'high' ? 1 : qual);
  cv.width = Math.round(W * D); cv.height = Math.round(H * D);
  Object.assign(view, { W, H, D, cx: W / 2, hy: mode === 'play' ? H * .27 : Math.min(H * .42, dash * .74), sy: H * .84, hw: Math.min(W * .47, H * .46) });
  hudKey = ''; words.clear(); paint(); stampGems(); if (mode === 'play') show.prepare(view, ...sunAt(), blank);
}
let timer = 0; addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(size, 60); });
// Safari can report the old size just after the iPad is turned, or say nothing at all, so look again now and then.
setInterval(() => { if (view.W && (innerWidth !== view.W || innerHeight !== view.H)) size(); }, 400);
export function setScene(m, where, kit = false) { const p = PLACES[where] ? where : 'malibu'; if (m === mode && p === place && kit === drums && bg) return; mode = m; place = p; drums = kit; size(); }
export const curtain = show.reset;                          // a new song starts with an empty stage
/** Draw fewer pixels when the device can't keep up: a softer picture beats a late note. */
export function pace(G, dt) {
  G.fr++; G.ft += dt; if (dt > .021) G.slow++;
  if (G.fr % 90 === 0) { if (S.qual === 'auto' && G.slow > 45 && qual > .6) { qual *= .82; size(); } G.slow = 0; }
}
export const quality = () => qual;

/* ---------- geometry shared with touch ---------- */
const look = () => 1.7 / S.spd * (app.G ? au.rate : 1), persp = z => 1 / (1 + K * z), Y = p => view.hy + (view.sy - view.hy) * p;
const X = (l, p) => view.cx + (S.lefty ? 2 - l : l - 2) * .4 * view.hw * p;
export function laneAt(x, y) {
  const p = Math.max(.75, (y - view.hy) / (view.sy - view.hy)); let l = Math.round((x - view.cx) / (.4 * view.hw * p) + 2);
  if (y < view.H * .4 || l < -1 || l > 5) return -1; l = clamp(l, 0, 4); return S.lefty ? 4 - l : l;
}

/* ---------- score panel, redrawn only when a number changes ---------- */
let hud = null, hudKey = ''; const words = new Map();
const text = (c, s, x, y, z, col = '#fff6e0', a = 'left') => { c.font = `700 ${z}px ${FACE}`; c.textAlign = a; c.fillStyle = col; c.fillText(s, x, y); };
const shade = (c, s, x, y, z, col, a) => { text(c, s, x + 1.5, y + 2, z, '#1c0c08b0', a); text(c, s, x, y, z, col, a); };
function drawHud(G, mult, t) {
  const { W, D } = view, z = clamp(W * .045, 20, 34), key = G.mode === 'play' ? `${G.score}|${mult}|${G.streak}|${G.spOn}` : `${G.mode}|${mm(Math.max(0, t))}|${G.count}`;
  if (key !== hudKey) {
    hudKey = key; if (!hud || hud.width !== Math.round(320 * D)) hud = blank(320 * D, 170 * D); const c = hud.getContext('2d'); c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, 320, 170); c.fillStyle = '#1c0c0899'; c.beginPath(); c.moveTo(0, 4); c.lineTo(Math.min(186, W * .3 + 16) + 14, 4); c.lineTo(Math.min(186, W * .3 + 16) + 14, z * 2 + 88); c.quadraticCurveTo(Math.min(186, W * .3 + 16) + 14, z * 2 + 100, Math.min(186, W * .3 + 16) + 2, z * 2 + 100); c.lineTo(0, z * 2 + 100); c.fill();
    if (G.mode === 'play') { shade(c, G.score.toLocaleString(), 16, z + 12, z); drawWord(c, mult + '×', 24, z + 28, z * 1.05, G.spOn ? ['#06302f', '#eafffb', '#2b8f8a', '#6fd0c4', '#eafffb'] : undefined); shade(c, G.streak + ' in a row', 16, z * 2 + 62, Math.max(15, z * .52)); }
    else { shade(c, G.mode === 'rec' ? 'Recording' : 'Preview', 16, z + 12, z); shade(c, mm(Math.max(0, t)), 16, z * 2.3 + 12, z, '#fbca55'); if (G.mode === 'rec') shade(c, G.count + ' notes', 16, z * 3.1 + 14, Math.max(15, z * .55)); }
  }
  g.drawImage(hud, 0, 0, 320, 170);
  if (G.mode !== 'play') return;
  const bw = Math.min(170, W * .3), by = z * 2 + 76; g.fillStyle = '#1c0c08a0'; g.fillRect(16, by, bw, 12); g.fillStyle = G.sp >= .5 || G.spOn ? '#8ff0e2' : '#4fa39c'; g.fillRect(16, by, bw * G.sp, 12); g.fillStyle = '#fff6e0'; g.fillRect(15 + bw / 2, by, 2, 12);
  g.fillStyle = '#1c0c0880'; g.fillRect(0, 0, W, 4); g.fillStyle = '#ee8326'; g.fillRect(0, 0, W * clamp(t / G.end, 0, 1), 4);
}
/* The word flashed after a hit, painted once per word. */
function flash(G, ms) {
  const w = G.word; if (!w || !w.name) return; const a = (ms - w.at) / 420; if (a >= 1) return; let c = words.get(w.name); const h = view.H * .03;
  if (!c) { c = blank(h * w.name.length * 1.15 * view.D + 20, h * 1.7 * view.D); const x = c.getContext('2d'); x.scale(view.D, view.D); c.cssW = drawWord(x, w.name, h * .25, h * .3, h) + h * .5; words.set(w.name, c); }
  g.globalAlpha = 1 - a * a; g.drawImage(c, view.cx - c.cssW / 2, view.sy - view.H * .13 - a * 16, c.width / view.D, c.height / view.D); g.globalAlpha = 1;
}
/* Film leader: the sweeping countdown at the head of a reel. */
function leader(left) {
  const n = Math.max(1, Math.ceil(left)), r = Math.min(view.H * .115, view.W * .17), x = view.cx, y = view.H * .19, a = (n - left) * 2 * Math.PI;
  g.fillStyle = '#efe2c2'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#cdbb95'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + a); g.fill();
  g.strokeStyle = '#2a120c'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); g.moveTo(x + r * .82, y); g.arc(x, y, r * .82, 0, 7); g.moveTo(x + r * .74, y); g.arc(x, y, r * .74, 0, 7); g.stroke();
  g.save(); g.translate(x, y); g.scale(r / 150, r / 150); drawWord(g, String(n), n === 1 ? -12 : -28, -50, 100, ['#2a120c', '#2a120c', '#2a120c', '#2a120c', '#2a120c']); g.restore();
}

/* ---------- one frame ---------- */
function roadside(s) {
  const P = PLACES[place], gap = .17, k = Math.floor(s / gap), { hw, H, cx } = view;
  for (let i = 9; i >= 0; i--) {
    const n = k + i, z = (n + 1) * gap - s, p = persp(z); if (z < -.06) continue;
    for (const side of [-1, 1]) {
      const kind = P.items[(n * 2 + (side > 0 ? 1 : 0)) % P.items.length], sp = sprite(kind, P.ink), h = H * (mode === 'play' ? .78 : .86) * p, w = h / 2, x = cx + side * hw * (1.5 + (n * 7 % 5) * .11) * p;
      if (x + w < 0 || x - w > view.W) continue; g.drawImage(sp, x - w / 2, Y(p) - h, w, h);
    }
  }
}
function trail(G, n, z0, z1) {
  const a = persp(Math.max(z0, 0)), b = persp(Math.min(z1, 1)); if (b >= a) return; const w = view.hw * .055, ya = Y(a), yb = Y(b);
  for (let f = 0; f < 5; f++) if (n.m >> f & 1) { const xa = X(f, a), xb = X(f, b); g.fillStyle = n.st === 2 || n.st === 1 && !n.held ? '#85767a' : G.spOn ? GOLD[0] : LANES[f]; g.beginPath(); g.moveTo(xa - w * a, ya); g.lineTo(xb - w * b, yb); g.lineTo(xb + w * b, yb); g.lineTo(xa + w * a, ya); g.fill(); }
}
function gem(G, n, p) {
  const y = Y(p), dim = n.st === 2;
  const kick = G.drums && n.m === 16;
  if (!n.m || kick) {                                       // a bar right across the road: an open strum, or the kick drum
    const h = view.hw * .072 * p, w = view.hw * .97 * p, [top, side] = dim ? DEAD : !kick ? ['#b06be0', '#5d2a86'] : G.spOn ? GOLD : [LANES[4], SHADE[4]];
    g.fillStyle = side; g.fillRect(view.cx - w, y - h * .2, w * 2, h); g.fillStyle = top; g.fillRect(view.cx - w, y - h * .7, w * 2, h);
    if (kick && !dim && n.sp >= 0 && G.ph[n.sp] > 0) { g.fillStyle = '#eafffb'; g.fillRect(view.cx - w, y - h * .7, w * 2, h * .34); } return;
  }
  const row = (n.tap ? 2 : n.hopo ? 1 : 0) + (n.sp >= 0 && G.ph[n.sp] > 0 && !dim ? 3 : 0);
  for (let f = 0; f < 5; f++) if (n.m >> f & 1) stamp(dim ? 6 : G.spOn ? 5 : G.drums ? KIT[f] : f, row, X(f, p), y, p);
}
export function draw(t, ms, mult) {
  const { W, H, D, cx, sy, hw } = view, G = app.G; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); g.setTransform(D, 0, 0, D, 0, 0); const L = look(), s = still() ? .06 : Math.max(0, t + 5) / L * .55;
  if (PLACES[place].sea && !still()) { g.fillStyle = PLACES[place].sun[1]; const sx = W * PLACES[place].sun[0]; for (let i = 0; i < 12; i++) { const a = Math.sin(ms / 420 + i * 2.4); if (a < .1) continue; g.globalAlpha = a * .7; const y = view.hy + 5 + i * i * H * .0024; const x = sx + Math.sin(i * 9.1) * H * .05 - 6 - i, w = 12 + i * 2.4; if (x + w < shoreAt(y)) g.fillRect(x, y, w, 1.5 + i * .14); } g.globalAlpha = 1; }
  if (G && mode === 'play') show.beamsAt(g, G, ms);
  roadside(s);
  if (!G) {                                                 // menus: just the open road and its centre line
    g.fillStyle = '#f3b93f'; for (let i = 9; i >= 0; i--) { const z = i * .13 + .13 - s % .13, a = persp(z), b = persp(z - .055); if (z < -.1) continue; g.beginPath(); g.moveTo(cx - hw * .022 * a, Y(a)); g.lineTo(cx + hw * .022 * a, Y(a)); g.lineTo(cx + hw * .022 * b, Y(b)); g.lineTo(cx - hw * .022 * b, Y(b)); g.fill(); }
    return;
  }
  if (mode === 'play') show.stripes(g, G, s, persp);
  const B = G.song.chart.beats; while (G.beat < B.length && B[G.beat] < t) G.beat++;
  for (let i = G.beat; i < B.length && B[i] < t + L; i++) { const p = persp((B[i] - t) / L); g.fillStyle = i % 4 ? '#f6e7c422' : '#f6e7c466'; g.fillRect(cx - hw * p, Y(p) - p * 1.5, hw * 2 * p, p * 3); }
  const h = app.held | app.touchHeld; for (let f = 0; f < 5; f++) stamp(G.drums ? KIT[f] : f, h >> f & 1 ? 7 : 6, X(f, 1), sy, 1);
  const N = G.notes; while (G.draw < N.length && N[G.draw].t + N[G.draw].len < t - .4) G.draw++;
  let e = G.draw; while (e < N.length && N[e].t < t + L) e++;
  for (let i = e - 1; i >= G.draw; i--) { const n = N[i]; if (n.len && n.t + n.len > t && (n.st !== 1 || n.held)) trail(G, n, (n.t - t) / L, (n.t + n.len - t) / L); }
  for (let i = e - 1; i >= G.draw; i--) { const n = N[i], z = (n.t - t) / L; if (n.st !== 1 && z > -.06) gem(G, n, persp(z)); }
  for (let f = 0; f < 5; f++) {
    const a = (ms - app.fx[f]) / 220;
    if (a >= 0 && a < 1) { g.globalAlpha = 1 - a; g.strokeStyle = '#fff3d6'; g.lineWidth = 6 * (1 - a) + 1; g.beginPath(); g.ellipse(X(f, 1), sy - a * 12, hw * .18 * (1 + a * .7), hw * .08 * (1 + a * .7), 0, 0, 6.3); g.stroke(); g.globalAlpha = 1; }
    else if (G.sus && G.sus.m >> f & 1) { const r = hw * (.1 + .02 * Math.sin(ms / 40)); g.fillStyle = '#fff3d6'; g.beginPath(); g.ellipse(X(f, 1), sy, r, r * .42, 0, 0, 6.3); g.fill(); }
  }
  if (mode === 'play') show.front(g, G, ms, X);
  flash(G, ms); drawHud(G, mult, t);
  if (t < au.from && app.state === 'play') leader((au.from - t) / au.rate);
  if (app.state === 'count') leader(Math.max(.01, (app.countEnd - ms) / 500));
  if (S.fps && G.ft) shade(g, `${Math.round(G.fr / G.ft)} fps at ${Math.round(D * 100) / 100}x`, W - 76, 40, 14, '#fff6e0', 'right');
}
