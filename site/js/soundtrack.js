// The original soundtrack. Each song is a page of numbers, so four songs ship in a few kilobytes and are
// played by a small synthesizer on the device (synth.js). Nothing here is a recording or a cover.
//
// Guitar bars are [step, length, pitch, frets?]. Steps are sixteenths, pitch is semitones above low E (82.4 Hz).
// Frets come from the section's "lanes" table when a note doesn't name its own.
import { pop, top1 } from './core.js';

/* ---------- Dust Devil Boogie: note for note the song from the first version, so old scores still count ---------- */
const DD = (() => {
  const A1 = [[0,2,0,1],[3,2,0,1],[6,2,3,2],[8,3,5,4],[12,2,3,2],[14,2,0,1]], A2 = [[0,2,0,1],[3,2,0,1],[6,2,3,2],[8,2,7,8],[10,2,5,4],[12,4,3,2]];
  const B1 = [[0,2,5,4],[3,2,5,4],[6,2,7,8],[8,3,10,16],[12,2,7,8],[14,2,5,4]], B2 = [[0,2,5,4],[3,2,5,4],[6,2,7,8],[8,2,5,4],[10,2,3,2],[12,4,0,1]];
  const C = (r, m) => [[0,7,r,m],[8,2,r,m],[10,2,r,m],[12,4,r,m]];
  const solo = [
    [[0,2,24,1],[2,1,27,2],[3,1,29,4],[4,4,31,8],[8,1,34,16],[9,1,31,8],[10,1,29,4],[11,1,27,2],[12,4,24,1]],
    [[0,1,24,1],[1,1,27,2],[2,1,29,4],[3,1,31,8],[4,2,34,16],[6,2,31,8],[8,2,34,16],[10,2,31,8],[12,1,29,4],[13,1,27,2],[14,2,24,1]],
    [[0,2,36,16],[2,2,34,8],[4,2,31,4],[6,2,34,8],[8,2,31,4],[10,2,29,2],[12,4,27,1]],
    [[0,1,27,1],[1,1,29,2],[2,2,31,4],[4,1,29,2],[5,1,31,4],[6,2,34,8],[8,8,36,16]]];
  const R = [0, 8, 3, 10];
  return {
    id: 'builtin', name: 'Dust Devil Boogie', genre: 'Rock', place: 'mojave', bpm: 132, tone: { drive: 7, lp: 3400 }, star: [2, 10, 18, 24, 30],
    sections: {
      V: { bars: [A1, A2, A1, A2], roots: [0, 0, 0, 0], drums: 'boogie', bass: 'eighth' },
      W: { bars: [A1, A2, B1, B2], roots: [0, 0, 5, 5], drums: 'boogie', bass: 'eighth' },
      C: { bars: [C(0, 3), C(8, 6), C(3, 12), C(10, 24)], roots: R, drums: 'big', bass: 'eighth', pad: ['organ', [12, 19]] },
      S: { bars: solo, roots: R, drums: 'boogie', bass: 'eighth' },
      E: { bars: [[[0,14,0,3]]], roots: [0], drums: 'end' },
    },
    form: 'V W W C C S S C C E',
  };
})();

/* ---------- Sunset Strip Strut: funk in E minor ---------- */
const chop = (r, m) => [[0,3,r,m],[3,3,r,m],[6,2,r,m],[10,2,r,m],[12,4,r,m]];
const SS = {
  id: 'ost-strut', name: 'Sunset Strip Strut', genre: 'Funk', place: 'malibu', bpm: 112, tone: { drive: 3.2, lp: 4200 }, star: [2, 8, 14, 20, 28],
  sections: {
    V: { lanes: { 12: 1, 15: 2, 17: 4, 19: 8, 21: 8, 22: 16, 24: 16 }, roots: [0, 0, 5, 5], drums: 'funk', bass: 'funk', pad: ['keys', [[12, 15, 19, 22], [12, 15, 19, 22], [12, 16, 19, 22], [12, 16, 19, 22]]],
      bars: [[[0,2,12],[3,1,15],[4,2,17],[7,1,12],[8,2,22],[10,1,19],[11,1,17],[12,2,15],[14,2,12]],
        [[0,2,12],[3,1,15],[4,2,17],[7,1,19],[8,4,22],[12,2,24],[14,2,22]],
        [[0,2,17],[3,1,19],[4,2,21],[7,1,17],[8,2,24],[10,1,21],[11,1,19],[12,4,17]],
        [[0,1,24],[1,1,22],[2,2,19],[4,1,22],[5,1,19],[6,2,17],[8,2,15],[10,2,17],[12,4,12]]] },
    C: { roots: [5, 10, 3, 8], drums: 'disco', bass: 'octave', pad: ['strings', [[12, 15, 19], [12, 16, 19], [12, 16, 19], [12, 16, 19]]],
      bars: [chop(5, 3), chop(10, 6), chop(3, 12), chop(8, 24)] },
    L: { lanes: { 24: 1, 27: 2, 29: 4, 31: 8, 34: 16, 36: 16 }, roots: [0, 0, 5, 5], drums: 'funk', bass: 'funk', pad: ['keys', [[12, 15, 19, 22], [12, 15, 19, 22], [12, 16, 19, 22], [12, 16, 19, 22]]],
      bars: [[[0,3,31],[3,1,29],[4,2,27],[6,2,29],[8,6,24],[14,1,27],[15,1,29]],
        [[0,2,31],[2,2,34],[4,2,31],[6,2,29],[8,1,27],[9,1,29],[10,2,31],[12,4,27]],
        [[0,1,24],[1,1,27],[2,1,29],[3,1,31],[4,2,34],[6,2,31],[8,1,29],[9,1,31],[10,2,29],[12,4,24]],
        [[0,2,36],[2,2,34],[4,2,31],[6,2,29],[8,8,31]]] },
    E: { bars: [[[0,14,0,3]]], roots: [0], drums: 'end' },
  },
  form: 'V V C V C L L C E',
};

/* ---------- Biscayne Boulevard: Miami disco in A minor ---------- */
const off = (r, m) => [[0,3,r,m],[4,2,r,m],[7,2,r,m],[10,2,r,m],[12,3,r,m]];
const minorRide = ['strings', [[12, 15, 19], [12, 16, 19], [12, 16, 19], [12, 15, 19]]];
const BB = {
  id: 'ost-biscayne', name: 'Biscayne Boulevard', genre: 'Disco', place: 'miami', bpm: 122, tone: { drive: 2.6, lp: 4600 }, star: [6, 10, 18, 26, 34],
  sections: {
    I: { lanes: { 17: 1, 20: 2 }, roots: [5, 5, 5, 5], drums: 'disco', bass: 'octave',
      bars: [[[0,4,17],[8,4,17]], [[0,4,17],[8,2,17],[12,2,20]], [[0,4,17],[8,4,17]], [[0,2,17],[4,2,20],[8,2,17],[12,2,20]]] },
    V: { lanes: { 17: 1, 19: 1, 20: 2, 22: 4, 24: 8, 27: 16 }, roots: [5, 1, 3, 0], drums: 'disco', bass: 'octave', pad: minorRide,
      bars: [[[0,3,24],[3,3,22],[6,2,20],[8,4,17],[12,2,20],[14,2,22]],
        [[0,6,24],[6,2,27],[8,4,24],[12,2,22],[14,2,20]],
        [[0,3,22],[3,3,24],[6,2,22],[8,4,19],[12,2,20],[14,2,22]],
        [[0,8,19],[8,2,20],[10,2,22],[12,4,24]]] },
    C: { roots: [1, 3, 5, 5], drums: 'disco', bass: 'octave', pad: ['strings', [[12, 16, 19, 24], [12, 16, 19, 24], [12, 15, 19, 24], [12, 15, 19, 24]]],
      bars: [off(1, 3), off(3, 6), off(5, 12), off(5, 24)] },
    L: { lanes: { 17: 1, 20: 1, 22: 2, 24: 4, 27: 8, 29: 16 }, roots: [5, 1, 3, 0], drums: 'disco', bass: 'octave', pad: minorRide,
      bars: [[[0,1,29],[1,1,27],[2,1,24],[3,1,22],[4,4,24],[8,1,29],[9,1,27],[10,1,24],[11,1,22],[12,4,20]],
        [[0,2,17],[2,2,20],[4,2,22],[6,2,24],[8,2,27],[10,2,24],[12,4,29]],
        [[0,2,27],[2,1,24],[3,1,22],[4,2,24],[6,2,22],[8,1,20],[9,1,22],[10,2,24],[12,4,22]],
        [[0,12,24],[12,2,22],[14,2,20]]] },
    E: { bars: [[[0,14,5,3]]], roots: [5], drums: 'end' },
  },
  form: 'I V V C V C L L C E',
};

/* ---------- Mulholland After Dark: slow burn in D minor ---------- */
const arp = (a, b, c, d) => [[0,2,a,1],[2,2,b,2],[4,2,c,4],[6,2,d,8],[8,2,c,4],[10,2,b,2],[12,4,c,4]];
const long = (r, m) => [[0,6,r,m],[6,2,r,m],[8,6,r,m],[14,2,r,m]];
const night = ['strings', [[12, 15, 19], [12, 16, 19], [12, 16, 19], [12, 16, 19]]];
const MD = {
  id: 'ost-mulholland', name: 'Mulholland After Dark', genre: 'Soft Rock', place: 'mulholland', bpm: 92, tone: { drive: 4.5, lp: 3000 }, star: [2, 8, 14, 18, 24],
  sections: {
    V: { roots: [10, 8, 6, 5], drums: 'slow', bass: 'slow', pad: night,
      bars: [arp(10, 17, 22, 25), arp(8, 15, 20, 24), arp(6, 13, 18, 22), [[0,2,5,1],[2,2,12,2],[4,2,17,4],[6,2,21,8],[8,2,24,16],[10,2,21,8],[12,4,17,4]]] },
    C: { roots: [10, 8, 6, 5], drums: 'big', bass: 'eighth', pad: ['organ', [12, 19]], bars: [long(10, 24), long(8, 12), long(6, 6), long(5, 3)] },
    L: { lanes: { 20: 1, 21: 1, 22: 1, 24: 2, 25: 4, 27: 8, 29: 16 }, roots: [10, 8, 6, 5], drums: 'slow', bass: 'slow', pad: night,
      bars: [[[0,6,29],[6,2,27],[8,4,25],[12,4,22]],
        [[0,4,27],[4,2,25],[6,2,27],[8,6,24],[14,2,20]],
        [[0,3,22],[3,3,25],[6,2,27],[8,3,29],[11,3,27],[14,2,25]],
        [[0,2,24],[2,2,25],[4,2,24],[6,2,21],[8,8,29]]] },
    E: { bars: [[[0,14,10,24]]], roots: [10], drums: 'end' },
  },
  form: 'V V C V L C C E',
};

/* ---------- the rhythm section, one bar at a time. The synthesizer plays these and the bass and drum notes are made from them, so what you hit is what you hear ---------- */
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

/* ---------- from sections to notes ---------- */
function expand(def) {
  const bars = [];
  for (const k of def.form.split(' ')) { const s = def.sections[k]; s.bars.forEach((b, i) => bars.push({ s, i, root: s.roots[i % s.roots.length], notes: b, first: i === 0, last: i === s.bars.length - 1 })); }
  const ev = [];
  bars.forEach((b, i) => { for (const [st, l, p, m] of b.notes) ev.push({ s: i * 16 + st, l, p, m: m || b.s.lanes[p], bar: i }); });
  return { bars, ev };
}
function thin(def, ev, d) {
  const st = 15 / def.bpm, gap = [8, 4, 2, 1][d], out = []; let last = -99;
  for (const e of ev) {
    if (e.s - last < gap) continue; last = e.s;
    const m = d < 2 ? 1 << Math.min(top1(e.m), d + 2) : e.m, P = out[out.length - 1];
    out.push({ t: e.s * st, m, len: e.l >= 4 ? (e.l - 1) * st : 0, hopo: !!P && e.s - P.s <= 1 && P.m !== m && pop(m) < 2, tap: false, s: e.s, sp: def.star.findIndex(b => e.bar === b || e.bar === b + 1) });
  }
  return out;
}
/* Bass frets: a section's lowest root sits low on the neck, and the jumps inside a bar (fifth, seventh, octave) reach up from there. */
function bassLine(bars) {
  const ev = [];
  bars.forEach((b, i) => {
    const roots = [...new Set(b.s.roots)].sort((x, y) => x - y), low = Math.round(roots.indexOf(b.root) * 2 / Math.max(1, roots.length - 1));
    for (const [st, l, p] of b.s.drums === 'end' ? [[0, 14, 0]] : BASS[b.s.bass]) ev.push({ s: i * 16 + st, l, p: b.root + p, m: 1 << low + (p >= 10 ? 2 : p ? 1 : 0), bar: i });
  });
  return ev;
}
/* Drum lanes: red snare, yellow hat, blue open hat, green crash, and the kick. Easier levels thin out the hats first and keep the beat. */
const PAD = { s: 0, c: 0, h: 1, o: 2, k: 4 };
const kept = (k, x, j, d) => k === 'k' ? j % [8, 2, 1, 1][d] === 0 : k === 's' || k === 'c' ? x === 'x' || d === 3 : j % [99, 4, 2, 1][d] === 0 && d > 0;
function drumPart(def, bars, d) {
  const st = 15 / def.bpm, out = [];
  bars.forEach((b, i) => {
    const end = b.s.drums === 'end', sp = def.star.findIndex(x => i === x || i === x + 1);
    for (let j = 0; j < 16; j++) {
      const on = new Set(); for (const [k, row] of Object.entries(end ? { k: 'x' } : DRUMS[b.s.drums])) if ((row[j] || '.') !== '.' && kept(k, row[j], j, d)) on.add(PAD[k]);
      if (on.has(2)) on.delete(1);                          // one hat can't be open and closed at once
      if (!j && (end || b.first && i)) { on.delete(1); on.delete(2); on.add(3); }
      if (b.last && !end && (j === 14 && d > 0 || j === 15 && d > 1)) on.add(0);
      for (const f of [...on].sort()) out.push({ t: (i * 16 + j) * st, m: 1 << f, len: 0, hopo: false, tap: false, sp });
    }
  });
  return out;
}
export const SOUNDTRACK = [SS, BB, MD, DD].map(def => {
  const { bars, ev } = expand(def), low = bassLine(bars), parts = { guitar: {}, bass: {}, drums: {} }, beat = 60 / def.bpm;
  for (let d = 0; d < 4; d++) { parts.guitar[d] = thin(def, ev, d); parts.bass[d] = thin(def, low, d); parts.drums[d] = drumPart(def, bars, d); }
  return { id: def.id, name: def.name, artist: 'Original soundtrack', genre: def.genre, place: def.place, ost: { def, bars, ev }, secs: bars.length * beat * 4, chart: { parts, diffs: parts.guitar, beats: Array.from({ length: bars.length * 4 + 4 }, (_, i) => i * beat) } };
});

/* ---------- recording: hand the score to the synthesizer in the background and wait for the samples ---------- */
let worker = null, next = 1; const waiting = new Map();
export function record(song, part = 'guitar') {
  if (!worker) {
    worker = new Worker(new URL('synth.js', import.meta.url));
    worker.onmessage = e => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); w.ok(e.data); };
    worker.onerror = e => { for (const w of waiting.values()) w.no(Error(e.message || 'the synthesizer stopped')); waiting.clear(); worker = null; };
  }
  const { def, bars, ev } = song.ost, id = next++;
  const score = { bpm: def.bpm, tone: def.tone, ev, bars: bars.map((b, i) => { const s = b.s, v = s.pad && s.pad[1]; return { root: b.root, drums: DRUMS[s.drums] || s.drums, bass: BASS[s.bass], first: b.first, last: b.last, pad: v ? [s.pad[0], Array.isArray(v[0]) ? v[i % v.length] : v] : null }; }) };
  return new Promise((ok, no) => { waiting.set(id, { ok, no }); worker.postMessage({ id, part, song: score }); });
}
