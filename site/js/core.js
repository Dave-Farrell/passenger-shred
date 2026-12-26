// Shared constants, saved settings, and the one mutable "app" object every module reads.
export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export const LANES = ['#35b45c', '#e5392c', '#f8c528', '#2f8ae0', '#f5831f'];
export const SHADE = ['#125c2c', '#7e140d', '#98710a', '#114a86', '#944408'];
export const KIT = [1, 2, 3, 0, 4];                         // drum lanes left to right, as colours above: red, yellow, blue, green, and orange for the kick
export const DIFF = ['Easy', 'Medium', 'Hard', 'Expert'];
export const PARTS = { guitar: 'Guitar', bass: 'Bass', drums: 'Drums' };
export const WINDOWS = [120, 90, 60];                       // hit window each way in ms: relaxed, standard, tight
export const pop = m => { let n = 0; while (m) { n += m & 1; m >>= 1; } return n; };
export const top1 = m => 31 - Math.clz32(m);
export const mm = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : n < 1e9 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB' : (n / 1e9).toFixed(n < 1e10 ? 1 : 0) + ' GB';

/* The self-test opens the game with ?test=name so it never touches the real library or scores. */
export const KEY = (/[?&]test=(\w+)/.exec(location.search) || []).slice(1).map(x => 'pshred-test-' + x)[0] || 'pshred';

/* ---------- settings: same localStorage key as the first version, so old settings and scores load ---------- */
export const DEFAULTS = {
  spd: 1, off: 0, inp: 0, strum: true, keystrum: true, diff: 1, part: 'guitar', best: {}, bind: null,
  out: 0, offs: [null, null, null],                         // lag correction remembered per output (speaker, wired, Bluetooth)
  win: 1, rate: 1, lefty: false,
  band: 1, gtr: 1, fxv: .5,
  place: 'auto', qual: 'auto', still: false, grain: true, combo: true, fast: true, fps: false,
  stars: {}, last: null, sort: 'title',
};
export const S = { ...DEFAULTS };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
if (!Array.isArray(S.offs)) S.offs = [null, null, null];
export const save = () => { S.offs[S.out] = S.off; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
export const winS = () => (WINDOWS[S.win] || 90) / 1000;

export const reduced = matchMedia('(prefers-reduced-motion:reduce)');
export const still = () => S.still || reduced.matches;

/* ---------- app state ---------- */
export const app = {
  state: 'menu',                                            // menu, play, pause, count, end, studio, tap, cal
  G: null, held: 0, touchHeld: 0, now: -3,
  fx: new Float64Array(5).fill(-1e9),                       // when each lane last flashed
};

const SCREENS = ['menu', 'lib', 'sett', 'cal', 'map', 'paus', 'end', 'studio', 'tap'];
export let screen = 'menu';
export function show(id) {
  screen = id;
  for (const i of SCREENS) $(i).hidden = i !== id;
  const playing = app.state === 'play';
  $('pauseB').hidden = !playing;
  $('spB').hidden = !playing || !app.G || app.G.mode !== 'play';
  document.body.classList.toggle('playing', !id);
}
