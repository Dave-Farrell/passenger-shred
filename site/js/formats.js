// Song file formats: .chart, .mid, .sng and .zip. Pure functions, no DOM and no storage.
// A chart comes back as { name, artist, genre, parts: { guitar, bass, drums }, diffs, beats }. Only parts the song really has are there. diffs is the guitar's.
import { DIFF, pop } from './core.js';

/* ---------- ticks to seconds ---------- */
function timer(tempo, res, off) {
  tempo.sort((a, b) => a.k - b.k); if (!tempo.length || tempo[0].k > 0) tempo.unshift({ k: 0, b: 120 });
  tempo.forEach((e, i) => { const p = tempo[i - 1]; e.t = p ? p.t + (e.k - p.k) / res * 60 / p.b : off; });
  return k => { let a = 0, b = tempo.length - 1; while (a < b) { const c = a + b + 1 >> 1; tempo[c].k <= k ? a = c : b = c - 1; } const e = tempo[a]; return e.t + (k - e.k) / res * 60 / e.b; };
}
/* rows: {k: tick, m: fret mask, n: length, flip|hopo|strum|tap} */
const build = (rows, sp, near, time) => rows.map((e, i) => {
  const p = rows[i - 1]; let h = !!p && e.k - p.k <= near && pop(e.m) < 2 && e.m !== p.m && !(pop(p.m) > 1 && (p.m & e.m));
  if (e.flip) h = !h; if (e.hopo) h = true; if (e.strum) h = false; const t = time(e.k);
  return { t, m: e.m, len: e.n ? time(e.k + e.n) - t : 0, hopo: h && !e.tap, tap: !!e.tap, sp: sp.findIndex(s => e.k >= s[0] && e.k < s[1]) };
});
/* Drum lanes are red, yellow, blue, green and then the kick pedal. In the files 0 is the kick and pads count from 1. Kits with five pads have
   an orange one before the green, which is played on blue here. Every pad and the pedal is a note of its own, because each is hit separately.
   The kick comes last in its beat so it is drawn behind the pads. rows: {k: tick, a: set of numbers from the file} */
const drums = (rows, five, sp, time) => rows.flatMap(e => {
  const lanes = new Set([...e.a].map(a => a === 0 ? 4 : a < 4 ? a - 1 : a === 4 && five ? 2 : 3)), t = time(e.k), s = sp.findIndex(x => e.k >= x[0] && e.k < x[1]);
  return [...lanes].sort().map(f => ({ t, m: 1 << f, len: 0, hopo: false, tap: false, sp: s }));
});
const chartOf = (parts, rest) => { for (const p in parts) if (!Object.keys(parts[p]).length) delete parts[p]; return { ...rest, parts, diffs: parts.guitar || {} }; };
const beatList = (max, res, time) => { const o = []; for (let k = 0; k <= max + res * 8; k += res) o.push(time(k)); return o; };

export function parseChart(txt, delay = 0) {
  const sec = {}; let cur = null;
  for (let l of txt.replace(/^\uFEFF/, '').split(/\r?\n/)) { l = l.trim(); const m = l.match(/^\[(.+)\]$/); if (m) cur = sec[m[1]] = []; else if (cur && l && l !== '{' && l !== '}') cur.push(l); }
  const meta = {}; for (const l of sec.Song || []) { const i = l.indexOf('='); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^"|"$/g, ''); }
  const res = +meta.Resolution || 192, tempo = [];
  for (const l of sec.SyncTrack || []) { const m = l.match(/^(\d+)\s*=\s*B\s+(\d+)/); if (m && +m[2] > 0) tempo.push({ k: +m[1], b: m[2] / 1000 }); }
  const time = timer(tempo, res, delay || parseFloat(meta.Offset) || 0), parts = { guitar: {}, bass: {}, drums: {} }; let max = 0;
  for (const [part, key] of [['guitar', 'Single'], ['bass', 'DoubleBass']]) DIFF.forEach((name, d) => {
    const by = new Map(), sp = [];
    for (const l of sec[name + key] || []) {
      const m = l.match(/^(\d+)\s*=\s*([NS])\s+(\d+)\s+(\d+)/); if (!m) continue; const k = +m[1], a = +m[3], n = +m[4];
      if (m[2] === 'S') { if (a === 2) sp.push([k, k + n]); continue; }
      const e = by.get(k) || { k, m: 0, n: 0, has: false }; by.set(k, e);
      if (a < 5) { e.m |= 1 << a; e.has = true; e.n = Math.max(e.n, n); } else if (a === 5) e.flip = true; else if (a === 6) e.tap = true; else if (a === 7) { e.has = true; e.n = Math.max(e.n, n); }
    }
    const rows = [...by.values()].filter(e => e.has).sort((a, b) => a.k - b.k); if (!rows.length) return;
    for (const e of rows) max = Math.max(max, e.k + e.n); parts[part][d] = build(rows, sp, 65 * res / 192, time);
  });
  const kit = DIFF.map(name => (sec[name + 'Drums'] || []).map(l => l.match(/^(\d+)\s*=\s*([NS])\s+(\d+)\s+(\d+)/)).filter(Boolean).map(m => ({ k: +m[1], s: m[2] === 'S', a: +m[3], n: +m[4] })));
  const five = kit.some(l => l.some(e => !e.s && e.a === 5));
  kit.forEach((l, d) => {
    const by = new Map(), sp = l.filter(e => e.s && e.a === 2).map(e => [e.k, e.k + e.n]);
    for (const e of l) if (!e.s && e.a < 6) { if (!by.has(e.k)) by.set(e.k, { k: e.k, a: new Set() }); by.get(e.k).a.add(e.a); max = Math.max(max, e.k); }
    if (by.size) parts.drums[d] = drums([...by.values()].sort((a, b) => a.k - b.k), five, sp, time);
  });
  return chartOf(parts, { name: meta.Name || '', artist: meta.Artist || '', genre: meta.Genre || '', beats: beatList(max, res, time) });
}

export function parseMid(ab, delay = 0, near = 0) {
  const v = new DataView(ab), u = new Uint8Array(ab); if (v.getUint32(0) !== 0x4d546864) throw Error('not a MIDI file');
  const res = v.getUint16(12), tempo = [], trk = {}; if (res & 0x8000) throw Error('unsupported timing');
  let p = 8 + v.getUint32(4);
  while (p + 8 <= u.length) {
    const id = v.getUint32(p), end = Math.min(u.length, p + 8 + v.getUint32(p + 4)); p += 8; if (id !== 0x4d54726b) { p = end; continue; }
    let k = 0, run = 0, name = ''; const T = { n: [], ps: [], opens: false }, on = {}, psOn = {}, vl = () => { let x = 0, b; do { b = u[p++]; x = x * 128 + (b & 127); } while (b & 128); return x; };
    while (p < end) {
      k += vl(); let s = u[p]; if (s & 128) { p++; if (s < 0xf0) run = s; } else s = run;
      if (s === 0xff) {
        const ty = u[p++], l = vl(), d = u.subarray(p, p + l); p += l;
        if (ty === 0x51) tempo.push({ k, b: 6e7 / (d[0] << 16 | d[1] << 8 | d[2]) });
        else if (ty > 0 && ty < 8) { const x = String.fromCharCode(...d.subarray(0, 200)).trim(); if (ty === 3 && !name) name = x; if (/^\[?ENHANCED_OPENS\]?$/.test(x)) T.opens = true; }
      } else if (s === 0xf0 || s === 0xf7) {
        const l = vl(), d = u.subarray(p, p + l); p += l;
        if (d[0] === 0x50 && d[1] === 0x53 && d[2] === 0 && d[3] === 0) { const q = d[4] + '_' + d[5]; if (d[6]) psOn[q] = k; else if (psOn[q] != null) { T.ps.push({ d: d[4], ty: d[5], k: psOn[q], e: k }); delete psOn[q]; } }
      } else if (s >= 0x80) {
        const h = s >> 4, a = u[p++], b = h === 12 || h === 13 ? 0 : u[p++];
        if (h === 9 && b) on[a] = k; else if ((h === 8 || h === 9) && on[a] != null) { T.n.push({ k: on[a], e: k, n: a }); delete on[a]; }
      } else throw Error('bad MIDI data');
    }
    p = end; trk[name] = trk[name] || T;
  }
  const time = timer(tempo, res, delay), parts = { guitar: {}, bass: {}, drums: {} }, tol = Math.floor(res / 96); let max = 0;
  const stars = T => { T.n.sort((a, b) => a.k - b.k); const of = n => T.n.filter(e => e.n === n), o = of(116); return (o.length ? o : of(103)).map(e => [e.k, e.e]); };
  for (const [part, T] of [['guitar', trk['PART GUITAR'] || trk['T1 GEMS'] || trk['PART GUITAR COOP']], ['bass', trk['PART BASS']]]) {
    if (!T) continue; const sp = stars(T), of = n => T.n.filter(e => e.n === n), inn = (l, k) => l.some(e => k >= e.k && (k < e.e || k === e.k)), taps = of(104);
    for (let d = 0; d < 4; d++) {
      const b = 60 + d * 12, rows = [], fh = of(b + 5), fs = of(b + 6), ps = t => T.ps.filter(e => e.ty === t && (e.d === d || e.d === 255)), op = ps(1), tp = ps(4);
      for (const e of T.n) {
        const f = e.n - b; if (f < (T.opens ? -1 : 0) || f > 4) continue; let r = rows[rows.length - 1]; if (!r || e.k - r.k > tol) { r = { k: e.k, m: 0, n: 0 }; rows.push(r); }
        if (f >= 0 && !inn(op, e.k)) r.m |= 1 << f; const l = e.e - e.k; if (l >= res / 3 + 1) r.n = Math.max(r.n, l);
      }
      if (!rows.length) continue;
      for (const r of rows) { r.hopo = inn(fh, r.k); r.strum = inn(fs, r.k); r.tap = inn(taps, r.k) || inn(tp, r.k); max = Math.max(max, r.k + r.n); }
      parts[part][d] = build(rows, sp, near || Math.floor(res / 3) + 1, time);
    }
  }
  const kit = trk['PART DRUMS'] || trk['PART DRUMS_2X'] || trk['PART REAL_DRUMS_PS'];
  if (kit) {
    const sp = stars(kit), five = kit.n.some(e => e.n >= 60 && e.n <= 101 && (e.n - 60) % 12 === 5);
    for (let d = 0; d < 4; d++) {
      const b = 60 + d * 12, rows = [];
      for (const e of kit.n) { const a = e.n - b; if (a < 0 || a > 5) continue; let r = rows[rows.length - 1]; if (!r || e.k - r.k > tol) { r = { k: e.k, a: new Set() }; rows.push(r); max = Math.max(max, e.k); } r.a.add(a); }
      if (rows.length) parts.drums[d] = drums(rows, five, sp, time);
    }
  }
  return chartOf(parts, { name: '', artist: '', genre: '', beats: beatList(max, res, time) });
}
export const readChart = s => s.mid ? parseMid(s.mid, s.delay || 0, s.near || 0) : parseChart(s.text, s.delay || 0);

/* ---------- song packages ---------- */
export const AUDIO = /\.(mp3|ogg|opus|wav|m4a|aac|flac)$/i;
export const base = n => n.split(/[\\/]/).pop();
export const wanted = n => AUDIO.test(n) && !/^(preview|crowd)/i.test(base(n));
export const isNotes = n => /(^|\/)[^/]*\.(chart|mid)$/i.test(n);

export function openSng(ab) {
  const v = new DataView(ab), u = new Uint8Array(ab), td = new TextDecoder(); if (td.decode(u.subarray(0, 6)) !== 'SNGPKG') throw Error('not a .sng file');
  let p = 26;
  const mask = u.subarray(10, 26), big = () => { const x = Number(v.getBigUint64(p, true)); p += 8; return x; }, str = n => { const x = td.decode(u.subarray(p, p + n)); p += n; return x; }, i32 = () => { const x = v.getInt32(p, true); p += 4; return x; };
  const l = big(), q = p + l, meta = {}, files = []; for (let c = big(); c > 0; c--) { const k = str(i32()).toLowerCase(); meta[k] = str(i32()); }
  p = q; big();
  for (let c = big(); c > 0; c--) {
    const n = base(str(u[p++])), len = big(), at = big(); if (!wanted(n) && !/^notes\.(chart|mid)$/i.test(n)) continue;
    if (at + len > u.length) throw Error('the file is incomplete');
    const o = u.slice(at, at + len); for (let i = 0; i < len; i++) o[i] ^= mask[i & 15] ^ (i & 255); files.push({ name: n, data: o.buffer });
  }
  return { meta, files };
}
export const parseIni = t => { const m = {}; for (const l of t.split(/\r?\n/)) { const i = l.indexOf('='); if (i > 0) m[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); } return m; };
export const plain = t => (t || '').replace(/<\/?(color|b|i|size)[^>]*>/gi, '').trim();

/* ---------- zip ---------- */
const CRCT = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
const crc = u => { let c = -1; for (let i = 0; i < u.length; i++) c = CRCT[(c ^ u[i]) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
/** Pack [name, data] pairs without compression. Audio is already compressed, so this is fast and costs nothing. */
export function zip(list) {
  const te = new TextEncoder(), parts = [], cd = []; let at = 0, cs = 0;
  for (const [name, data] of list) {
    const n = te.encode(name), u = typeof data === 'string' ? te.encode(data) : new Uint8Array(data), c = crc(u), h = new DataView(new ArrayBuffer(30)), d = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 2048, true); h.setUint16(12, 33, true); h.setUint32(14, c, true); h.setUint32(18, u.length, true); h.setUint32(22, u.length, true); h.setUint16(26, n.length, true);
    d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 2048, true); d.setUint16(14, 33, true); d.setUint32(16, c, true); d.setUint32(20, u.length, true); d.setUint32(24, u.length, true); d.setUint16(28, n.length, true); d.setUint32(42, at, true);
    parts.push(h, n, u); cd.push(d, n); at += 30 + n.length + u.length; cs += 46 + n.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, list.length, true); e.setUint16(10, list.length, true); e.setUint32(12, cs, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...cd, e], { type: 'application/zip' });
}
/** Read any ordinary zip from its central directory. Returns a Map of path to ArrayBuffer. */
export async function unzip(ab, want = () => true) {
  const v = new DataView(ab), td = new TextDecoder(), out = new Map(); let e = ab.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw Error('the zip is incomplete or damaged');
  let p = v.getUint32(e + 16, true);
  for (let c = v.getUint16(e + 10, true); c > 0; c--) {
    if (p + 46 > ab.byteLength || v.getUint32(p, true) !== 0x02014b50) throw Error('the zip is damaged');
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = td.decode(new Uint8Array(ab, p + 46, n));
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (name.endsWith('/') || /(^|\/)(__MACOSX|\._)/.test(name) || !want(name)) continue;
    const q = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); if (q + size > ab.byteLength) throw Error('the zip is incomplete');
    const raw = ab.slice(q, q + size);
    if (how === 0) out.set(name, raw);
    else if (how === 8) {
      if (typeof DecompressionStream === 'undefined') throw Error('this browser is too old to open zips. Unzip it in the Files app first');
      out.set(name, await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    } else throw Error('it uses a kind of compression this game cannot read');
  }
  return out;
}
