// The song library. Songs live in this browser's IndexedDB, so playing one never touches the network.
import { S, KEY, PARTS, save, mb } from './core.js';
import { decode, stems, duration } from './audio.js';
import { SOUNDTRACK, record } from './soundtrack.js';
import { readChart, openSng, parseIni, plain, wanted, isNotes, base, zip, unzip, AUDIO } from './formats.js';

/* ---------- storage ----------
   v2 had songs + audio. v3 adds "parts" (pieces of unfinished downloads) without touching the other two. */
const STORES = ['songs', 'audio', 'parts'];
const idb = new Promise(r => {
  try {
    const q = indexedDB.open(KEY, 3);
    q.onupgradeneeded = () => { for (const n of STORES) if (!q.result.objectStoreNames.contains(n)) q.result.createObjectStore(n, { keyPath: 'id' }); };
    q.onsuccess = () => { q.result.onversionchange = () => q.result.close(); r(q.result); };
    q.onerror = q.onblocked = () => r(null);
  } catch { r(null); }
});
export const db = async (mode, f, st = 'songs') => {
  const d = await idb; if (!d) throw Error('no storage');
  return new Promise((ok, no) => { const x = d.transaction(st, mode), q = f(x.objectStore(st)); x.oncomplete = () => ok(q && q.result); x.onerror = x.onabort = () => no(x.error); });
};

export const lib = { songs: [...SOUNDTRACK], pick: SOUNDTRACK[0], onChange: () => {} };
export const mine = () => lib.songs.filter(s => !s.ost);
/** The part to play in this song: the one the player likes if the song has it, otherwise the first it does have. */
export const partOf = s => s.chart.parts[S.part] ? S.part : Object.keys(PARTS).find(p => s.chart.parts[p]) || 'guitar';
export const diffsOf = s => s.chart.parts[partOf(s)] || {};
/** Where a song's best score and stars are kept. The guitar's are named as they were before there were other parts. */
export const scoreKey = (s, part = partOf(s)) => `${s.id}:${S.diff}${part === 'guitar' ? '' : ':' + part}`;
export function choose(s) { lib.pick = s; S.last = s.id; const d = diffsOf(s); if (!d[S.diff]) S.diff = +Object.keys(d).pop(); save(); }

export async function loadLibrary() {
  let rows = []; try { rows = await db('readonly', o => o.getAll()) || []; } catch {}
  for (const s of rows) {
    if (lib.songs.some(o => o.id === s.id)) continue;
    try { s.chart = readChart(s); s.genre ??= plain(s.chart.genre); lib.songs.push(s); if (s.files[0].data) store(s).catch(() => {}); } catch (e) { console.warn('Skipped a saved song', s.id, e); }
  }
  const last = lib.songs.find(s => s.id === S.last); choose(last || lib.pick); lib.onChange();
}
const row = s => ({ id: s.id, name: s.name, artist: s.artist, genre: s.genre, text: s.text, mid: s.mid, delay: s.delay, near: s.near, mk: s.mk, size: s.size, src: s.src, files: s.files.map(f => ({ name: f.name })) });
export async function store(s) {
  if (s.files[0].data) {
    s.size = s.files.reduce((n, f) => n + f.data.byteLength, 0);
    await db('readwrite', o => o.put({ id: s.id, files: s.files }), 'audio'); await db('readwrite', o => o.put(row(s)));
    s.files = s.files.map(f => ({ name: f.name })); askToKeep();
  } else await db('readwrite', o => o.put(row(s)));
}
export const askToKeep = async () => { try { return await navigator.storage.persisted() || await navigator.storage.persist(); } catch { return false; } };
export async function audioOf(s) {
  if (s.files[0].data) return s.files;
  const a = await db('readonly', o => o.get(s.id), 'audio'); if (!a) throw Error('audio missing'); return a.files;
}
export async function remove(s) {
  lib.songs = lib.songs.filter(o => o !== s); if (lib.pick === s) choose(lib.songs[0]); lib.onChange();
  try { await db('readwrite', o => o.delete(s.id)); await db('readwrite', o => o.delete(s.id), 'audio'); } catch {}
}

/* ---------- getting a song ready to play. Only one is held decoded at a time, to stay inside an iPad's memory. ---------- */
let want = null;
export function ready(s) {
  const part = partOf(s), own = s.ost ? part : stems(s.files.map(f => f.name), part).join('|');   // the same files kept apart means the same sound
  want = s; if (s.buf && s.buf.own === own) return Promise.resolve(s.buf);
  if (s.loading && s.loading.own !== own) return s.loading.then(() => ready(s), () => ready(s));   // still busy with another part
  if (!s.loading) {
    s.buf = null;                                           // let the old mix go first: two at once could be too much for an iPad
    s.loading = (s.ost ? master(s, part) : audioOf(s).then(f => decode(f, part))).then(b => {
      if (want === s) { for (const o of lib.songs) if (o !== s) o.buf = null; s.buf = b; } return b;
    }).finally(() => { s.loading = null; });
    s.loading.own = own;
  }
  return s.loading.then(b => { if (want === s) s.buf = b; return b; });
}
/* The soundtrack is synthesized once, then kept as 16-bit samples so later plays start straight away. */
const tape = (s, part) => 'ost1:' + s.id + (part === 'guitar' ? '' : ':' + part);
export async function master(s, part, onlySave) {
  const id = tape(s, part); let r = null; try { r = await db('readonly', o => o.get(id), 'audio'); } catch {}
  if (!r) { const { rate, gtr, band } = await record(s, part); r = { id, rate, gtr, band }; await db('readwrite', o => o.put(r), 'audio').catch(() => {}); }
  if (onlySave) return null;
  const open = a => { const b = new AudioBuffer({ length: a.length, numberOfChannels: 1, sampleRate: r.rate }), d = b.getChannelData(0); for (let i = 0; i < a.length; i++) d[i] = a[i] / 32767; return b; };
  return { gtr: open(r.gtr), band: open(r.band), own: part };
}
export const mastered = async () => { try { const k = await db('readonly', o => o.getAllKeys(), 'audio'); return SOUNDTRACK.filter(s => k.includes(tape(s, partOf(s)))).length; } catch { return 0; } };

/* ---------- adding songs ---------- */
export async function addSong(meta, files, fallback, src) {
  const c = files.find(f => /\.chart$/i.test(f.name)), m = files.find(f => /\.mid$/i.test(f.name)), au2 = files.filter(f => wanted(f.name)).map(f => ({ name: base(f.name), data: f.data }));
  if (!c && !m) throw Error('there is no .chart or .mid file with it'); if (!au2.length) throw Error('there is no audio with it');
  const s = { id: 's' + Date.now() + Math.floor(Math.random() * 1e4), delay: (+meta.delay || 0) / 1000, near: +meta.hopo_frequency || 0, files: au2, src };
  if (c) s.text = new TextDecoder().decode(c.data); else s.mid = m.data;
  try { s.chart = readChart(s); } catch { throw Error('the notes could not be read'); }
  if (!Object.keys(s.chart.parts).length) throw Error('it has no five-fret guitar, bass or drum part');
  s.name = plain(meta.name) || s.chart.name || fallback; s.artist = plain(meta.artist) || s.chart.artist; s.genre = plain(meta.genre) || plain(s.chart.genre);
  if (!src) for (const o of lib.songs) o.buf = null;
  try { s.buf = await decode(au2, partOf(s)); } catch { throw Error(/\.(ogg|opus)$/i.test(au2[0].name) ? 'this browser cannot play its Ogg or Opus audio. Updating iPadOS may fix that' : 'its audio could not be read'); }
  lib.songs.push(s); if (src) s.buf = null; else choose(s);   // a finished download shouldn't change what you had picked
  lib.onChange();
  try { await store(s); return { name: s.name, kept: true }; } catch { return { name: s.name, kept: false }; }
}
/** Take any mix of .sng, .zip, backup and loose files. Returns { ok, bad, kept } to report. */
export async function addFiles(list, src) {
  const ok = [], bad = []; let kept = true;
  const one = async (n, f) => { try { const r = await f(); kept = r.kept && kept; ok.push(r.name); } catch (e) { bad.push(`${n} was not added: ${e.message || 'it could not be read'}.`); } };
  const folder = async (files, fallback) => { const ini = files.find(f => /\.ini$/i.test(f.name)), c = files.find(f => isNotes(f.name)); return addSong(ini ? parseIni(new TextDecoder().decode(ini.data)) : {}, files, c && !/^notes\./i.test(base(c.name)) ? base(c.name).replace(/\.\w+$/, '') : fallback, src); };
  const loose = [];
  for (const f of list) {
    if (/\.sng$/i.test(f.name)) await one(f.name, async () => { const o = openSng(await f.arrayBuffer()); return addSong(o.meta, o.files, f.name.replace(/\.sng$/i, ''), src); });
    else if (/\.zip$/i.test(f.name)) {
      let z; try { z = await unzip(await f.arrayBuffer(), n => wanted(n) || isNotes(n) || /\.(ini|sng)$/i.test(n) || n === 'passenger-shred.json'); } catch (e) { bad.push(`${f.name} was not added: ${e.message}.`); continue; }
      if (z.has('passenger-shred.json')) { const r = await restore(z); ok.push(...r.names); kept = kept && r.kept; if (r.skip) bad.push(`${r.skip} ${r.skip > 1 ? 'songs were' : 'song was'} already in your library.`); continue; }
      const dirs = new Map(); let found = 0;
      for (const [n, data] of z) { if (/\.sng$/i.test(n)) { found++; await one(base(n), async () => { const o = openSng(data); return addSong(o.meta, o.files, base(n).replace(/\.sng$/i, ''), src); }); continue; } const d = n.slice(0, n.lastIndexOf('/') + 1); dirs.set(d, [...(dirs.get(d) || []), { name: n, data }]); }
      for (const [d, files] of dirs) if (files.some(x => isNotes(x.name))) { found++; const nm = base(d.replace(/\/$/, '')) || f.name.replace(/\.zip$/i, ''); await one(nm, () => folder(files, nm)); }
      if (!found) bad.push(`${f.name} was not added: there is no .chart, .mid or .sng file in it.`);
    } else loose.push(f);
  }
  if (loose.length) {
    if (loose.some(f => isNotes(f.name))) await one('That song', async () => folder(await Promise.all(loose.map(async f => ({ name: f.name, data: await f.arrayBuffer() }))), 'Untitled'));
    else if (loose.every(f => AUDIO.test(f.name))) bad.push('That is audio with no notes. Use Make a chart to turn it into a playable song.');
    else bad.push('Pick a .sng or .zip file, or a .chart or .mid file together with its audio.');
  }
  return { ok, bad, kept };
}

/* ---------- saving songs back out: a plain zip, one folder per song ---------- */
export async function pack(list) {
  const out = [], idx = []; let i = 0;
  for (const s of list) {
    const dir = `${++i} ${fileName(s.name)}/`, files = await audioOf(s);
    idx.push({ id: s.id, name: s.name, artist: s.artist, genre: s.genre, delay: s.delay, near: s.near, mk: s.mk, src: s.src, dir, mid: !!s.mid, files: files.map(f => f.name) });
    out.push([dir + (s.mid ? 'notes.mid' : 'notes.chart'), s.mid || s.text]); for (const f of files) out.push([dir + f.name, f.data]);
  }
  return zip([['passenger-shred.json', JSON.stringify({ v: 1, songs: idx, best: S.best, stars: S.stars })], ...out]);
}
export const fileName = n => n.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Song';
async function restore(z) {
  const j = JSON.parse(new TextDecoder().decode(z.get('passenger-shred.json'))), names = []; let skip = 0, kept = true;
  for (const x of j.songs) {
    if (lib.songs.some(o => o.id === x.id)) { skip++; continue; }
    const c = z.get(x.dir + (x.mid ? 'notes.mid' : 'notes.chart')), s = { id: x.id, name: x.name, artist: x.artist, genre: x.genre, delay: x.delay, near: x.near, mk: x.mk, src: x.src, files: x.files.map(f => ({ name: f, data: z.get(x.dir + f) })) };
    if (!c || s.files.some(f => !f.data)) continue;
    if (x.mid) s.mid = c; else s.text = new TextDecoder().decode(c);
    s.chart = readChart(s); s.genre ??= plain(s.chart.genre); lib.songs.push(s); names.push(s.name); try { await store(s); } catch { kept = false; }
  }
  for (const k in j.best || {}) S.best[k] = Math.max(S.best[k] || 0, j.best[k]);
  for (const k in j.stars || {}) S.stars[k] = Math.max(S.stars[k] || 0, j.stars[k]);
  save(); lib.onChange(); return { names, skip, kept };
}

/** Hand a file to the person: the claude.ai save dialog, the iPad share sheet (Save to Files), or a normal download. */
let claudeSave = null; const inClaude = !!(window.claude && window.claude.use);
if (inClaude) window.claude.use('downloads').then(d => { if (d) claudeSave = (n, b) => d.save({ filename: n, data: b }); }, () => {});
const touchy = matchMedia('(pointer:coarse)').matches && !!navigator.canShare;
export async function handOver(name, blob) {
  if (inClaude) { if (!claudeSave) throw Error('Saving files is not available in this view.'); return claudeSave(name, blob); }
  const f = new File([blob], name, { type: blob.type || 'application/zip' });
  if (touchy && navigator.canShare({ files: [f] })) return navigator.share({ files: [f] });
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export async function space() {
  const o = { songs: mine().length, bytes: mine().reduce((n, s) => n + (s.size || 0), 0), free: null, kept: false };
  try { const e = await navigator.storage.estimate(); o.free = e.quota - e.usage; o.used = e.usage; } catch {}
  try { o.kept = await navigator.storage.persisted(); } catch {}
  o.text = o.songs ? `${o.songs} added song${o.songs > 1 ? 's' : ''}, ${mb(o.bytes || 1)}` : 'No added songs yet';
  if (o.free) o.text += `. Room for about ${mb(o.free)} more.`; else o.text += '.';
  return o;
}
export const lengthOf = s => s.secs || (s.buf ? duration(s.buf) : 0) || s.chart.beats[s.chart.beats.length - 1];
