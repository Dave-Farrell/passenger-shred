// The soundtrack's band, as a background worker (a plain script, so every browser with workers can run it).
// The browser's own offline renderer visits every scheduled note for the whole length of the song, which took up to
// 30 seconds a song. Here each note only touches the samples it sounds in, and the game's thread never stops for it.
const SR = 32000, HI = SR * 2;                              // the guitar is distorted at double rate, then halved, to keep it clean
const hz = s => 82.407 * 2 ** (s / 12);

const DRUMS = {                                             // k kick, s snare (g quiet), c clap, h closed hat, o open hat
  boogie: { k: 'x.....x.x..x....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  big:    { k: 'x.x.....x.x.....', s: '....x.......x...', o: 'x...x...x...x...' },
  funk:   { k: 'x..x....x.x.....', s: '....x..g.g..x..g', h: 'x.xxx.x.x.xxx.x.' },
  disco:  { k: 'x...x...x...x...', c: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', o: '..x...x...x...x.' },
  slow:   { k: 'x......x..x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
};
const BASS = {                                              // [step, length, semitones above the root]
  eighth: Array.from({ length: 8 }, (_, i) => [i * 2, 1.8, 0]),
  octave: Array.from({ length: 8 }, (_, i) => [i * 2, 1.5, i % 2 ? 12 : 0]),
  funk: [[0, 2, 0], [3, 1, 12], [6, 1, 0], [7, 1, 0], [8, 2, 0], [10, 1, 10], [12, 1, 12], [14, 2, 7]],
  slow: [[0, 5, 0], [6, 2, 0], [8, 4, 7], [13, 3, 0]],
};

let seed = 22222; const rnd = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
/* Rounds off the corner of a sawtooth or square, which is what stops digital notes from whistling. */
const blep = (p, d) => p < d ? (p /= d, p + p - p * p - 1) : p > 1 - d ? (p = (p - 1) / d, p * p + p + p + 1) : 0;
const WAVE = {
  saw: (p, d) => 2 * p - 1 - blep(p, d),
  square: (p, d) => (p < .5 ? 1 : -1) + blep(p, d) - blep(p < .5 ? p + .5 : p - .5, d),
  tri: p => 1 - 4 * Math.abs(p - .5),
  sine: p => Math.sin(p * 6.283185307),
};
/** Add one note. o.a attack, o.ring lets it die away, o.vib vibrato after a moment, o.to slides the pitch (kick drum). */
function note(buf, sr, wave, f, t, l, v, o = {}) {
  const w = WAVE[wave], n0 = Math.round(t * sr), n = Math.min(Math.round(l * sr), buf.length - n0), at = Math.max(1, (o.a || .004) * sr), rel = Math.min(n, .03 * sr), k = o.ring ? Math.exp(-6.9 / n) : 1; let p = o.ph || 0, e = v, fr = f; const slide = o.to ? (o.to / f) ** (1 / (.11 * sr)) : 1;
  for (let i = 0; i < n; i++) {
    if (o.to && fr > o.to) fr *= slide; else if (o.vib && i > .15 * sr) fr = f * (1 + .009 * Math.sin((i / sr - .15) * 36));
    const d = fr / sr; e *= k; buf[n0 + i] += w(p, d) * e * (i < at ? i / at : 1) * (!o.ring && i > n - rel ? (n - i) / rel : 1); p += d; if (p >= 1) p -= 1;
  }
}
/* Second-order filter, run in place. */
function filter(buf, sr, type, f, q = .707) {
  const w = 6.283185307 * f / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a, hp = type === 'high'; let b0 = (hp ? 1 + c : 1 - c) / 2, b1 = hp ? -(1 + c) : 1 - c, b2 = b0;
  if (type === 'band') { b0 = a; b1 = 0; b2 = -a; } let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) { const x = buf[i], y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; buf[i] = y; } return buf;
}

function perform({ bpm, tone, bars, ev }) {
  const st = 15 / bpm, len = Math.ceil((bars.length * 16 * st + 2) * SR), out = new Float32Array(len), low = new Float32Array(len), pad = new Float32Array(len), hi = new Float32Array(len * 2);
  // lead guitar, on its own track so it can drop out when you miss
  for (const e of ev) {
    const t = e.s * st, l = e.l * st * .94, f = hz(e.p), chord = e.m & e.m - 1;
    if (chord) for (const [r, v] of [[1, .3], [1.4983, .22], [2.005, .14]]) note(hi, HI, 'saw', f * r, t, l, v);
    else { note(hi, HI, 'saw', f, t, l, .34, { vib: e.l > 3 }); note(hi, HI, 'square', f * 1.004, t, l, .12); }
  }
  filter(hi, HI, 'high', 90); for (let i = 0; i < hi.length; i++) hi[i] = Math.tanh(hi[i] * tone.drive); filter(filter(hi, HI, 'low', tone.lp), HI, 'low', 9000);
  const gtr = new Float32Array(len), lag = Math.round(st * 3 * SR); for (let i = 0; i < len; i++) gtr[i] = hi[i * 2] + (i >= lag ? .16 * hi[(i - lag) * 2] : 0);
  // drums, from one second of noise filtered four ways
  const hiss = (type, f) => filter(Float32Array.from({ length: SR }, rnd), SR, type, f), N = { snare: hiss('high', 1400), clap: hiss('band', 1500), hat: hiss('high', 7500), crash: hiss('high', 5000) };
  const noise = (src, t, l, v) => { const n0 = Math.round(t * SR), n = Math.min(l * SR | 0, len - n0), s = (rnd() + 1) * SR / 2 | 0, k = Math.exp(-6 / n); let e = v; for (let i = 0; i < n; i++) { out[n0 + i] += src[(s + i) % SR] * e; e *= k; } };
  const hit = {
    k: t => note(out, SR, 'sine', 150, t, .24, .95, { ring: 1, to: 44, a: .001 }),
    s: t => { noise(N.snare, t, .17, .55); note(out, SR, 'tri', 190, t, .1, .4); },
    g: t => noise(N.snare, t, .06, .12),
    c: t => { for (const x of [0, .012, .024]) noise(N.clap, t + x, .13, .7); note(out, SR, 'tri', 185, t, .08, .28); },
    h: t => noise(N.hat, t, .05, .2), o: t => noise(N.hat, t, .16, .28),
  };
  bars.forEach((b, i) => {
    const T = i * 16 * st;
    if (b.drums === 'end') { hit.k(T); noise(N.crash, T, 1.8, .45); note(low, SR, 'saw', hz(b.root - 12), T, 14 * st, .4); return; }
    if (b.first && i) noise(N.crash, T, 1.4, .36);
    for (const [k, row] of Object.entries(DRUMS[b.drums])) for (let j = 0; j < 16; j++) if (row[j] !== '.') hit[row[j] === 'g' ? 'g' : k](T + j * st);
    if (b.last) { hit.s(T + 14 * st); hit.s(T + 15 * st); }
    for (const [j, l, p] of BASS[b.bass]) note(low, SR, 'saw', hz(b.root - 12 + p), T + j * st, l * st, .36);
    if (!b.pad) return; const [kind, voicing] = b.pad;
    for (const x of voicing) {
      const f = hz(b.root + x), ph = (rnd() + 1) / 2;
      if (kind === 'organ') note(out, SR, 'tri', f, T, st * 15.5, .07, { a: .05 });
      if (kind === 'strings') { note(pad, SR, 'saw', f * 2, T, st * 15.7, .034, { a: .12, ph }); note(pad, SR, 'saw', f * 2.008, T, st * 15.7, .03, { a: .16 }); }
      if (kind === 'keys') for (const j of [2, 6, 11]) { note(out, SR, 'sine', f * 2, T + j * st, .5, .085, { ring: 1 }); note(out, SR, 'sine', f * 8, T + j * st, .1, .02, { ring: 1 }); }
    }
  });
  filter(low, SR, 'low', 700); filter(pad, SR, 'low', 2200); for (let i = 0; i < len; i++) out[i] = Math.tanh((out[i] + low[i] + pad[i]) * .8);
  const level = (x, peak) => { let m = 1e-9; for (let i = 0; i < len; i++) m = Math.max(m, Math.abs(x[i])); const o = new Int16Array(len); for (let i = 0; i < len; i++) o[i] = x[i] / m * peak * 32767; return o; };
  return { rate: SR, gtr: level(gtr, .34), band: level(out, .62) };
}
onmessage = e => { const r = perform(e.data.song); postMessage({ id: e.data.id, ...r }, [r.gtr.buffer, r.band.buffer]); };
