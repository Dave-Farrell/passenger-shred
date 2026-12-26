// Song downloads that survive a moving car. A file is fetched in small pieces, each saved the moment it lands.
// Lose signal, close the lid or force-quit, and the next attempt carries on from the last saved piece.
import { app } from './core.js';
import { db, addFiles, lib } from './library.js';

const PIECE = 512 * 1024, STALL = 15000;                    // piece size, and how long to wait with no bytes before retrying
export const jobs = [];                                     // { url, name, got, total, state: 'waiting'|'loading'|'offline'|'adding'|'failed', note }
let changed = () => {}, finished = () => {};
export const watch = (onChange, onDone) => { changed = onChange; finished = onDone; };

const sleep = ms => new Promise(r => setTimeout(r, ms));
/* Wait for the retry delay, but start again at once if the device says it is back online. */
const retryWait = ms => new Promise(r => { const go = () => { clearTimeout(t); removeEventListener('online', go); r(); }, t = setTimeout(go, ms); addEventListener('online', go); });
/* Never compete with a song being played: hold still until the player is back at a menu. */
const quietMoment = async () => { while (app.state !== 'menu' && app.state !== 'end') await sleep(400); };
const key = (url, i) => url + '#' + String(i).padStart(6, '0');
const range = url => IDBKeyRange.bound(url + '#', url + '#~');

/** One request, given up on if no bytes arrive for a while (weak signal often stalls instead of failing). */
async function get(url, headers, onBytes) {
  const stop = new AbortController(); let t = setTimeout(() => stop.abort(), STALL);
  try {
    const r = await fetch(url, { headers, signal: stop.signal, cache: 'no-store' });
    if (!r.ok && r.status !== 416) { const e = Error('the server answered ' + r.status); e.fatal = r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429; throw e; }
    if (r.status === 416 || !r.body) return { r, data: new Uint8Array(await r.arrayBuffer()) };
    const rd = r.body.getReader(), bits = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; clearTimeout(t); t = setTimeout(() => stop.abort(), STALL); bits.push(value); n += value.length; onBytes(n, r); }
    const data = new Uint8Array(n); let at = 0; for (const b of bits) { data.set(b, at); at += b.length; }
    return { r, data };
  } finally { clearTimeout(t); }
}

async function run(job) {
  let tries = 0;
  while (!job.cancelled) {
    try {
      await quietMoment();
      const head = await db('readonly', o => o.get(job.url), 'parts') || { id: job.url, name: job.name, n: 0, got: 0, tag: null, total: null };
      job.got = head.got; job.total = head.total; job.state = 'loading'; job.note = ''; changed();
      if (head.done !== true) {
        const start = head.got, show = (n, r) => { job.got = (r.status === 206 ? start : 0) + n; if (r.status === 200) job.total = +r.headers.get('content-length') || job.total; changed(); };
        const { r, data } = await get(job.url, { Range: `bytes=${start}-${start + PIECE - 1}` }, show);
        if (job.cancelled) break;
        const tag = r.headers.get('etag') || r.headers.get('last-modified'), size = /\/(\d+)$/.exec(r.headers.get('content-range') || '');
        if (r.status === 206 && head.tag && tag && tag !== head.tag) { await wipe(job.url); continue; }          // the file changed on the server: start over
        if (r.status === 200) { await db('readwrite', o => o.delete(range(job.url)), 'parts'); head.n = 0; head.got = 0; }  // no resume support there: we have it all in one go
        if (r.status !== 416 && data.length) { await db('readwrite', o => o.put({ id: key(job.url, head.n), data: data.buffer }), 'parts'); head.n++; head.got += data.length; }
        head.tag = tag || head.tag; head.total = size ? +size[1] : r.status === 200 ? head.got : head.total;
        head.done = r.status === 200 || r.status === 416 || (head.total ? head.got >= head.total : data.length < PIECE);
        await db('readwrite', o => o.put(head), 'parts'); tries = 0; job.got = head.got; job.total = head.total; changed();
        if (!head.done) continue;
      }
      job.state = 'adding'; changed(); await quietMoment();
      const bits = await db('readonly', o => o.getAll(range(job.url)), 'parts');
      const res = await addFiles([new File(bits.map(b => b.data), job.name)], job.url);
      await wipe(job.url); jobs.splice(jobs.indexOf(job), 1); changed(); finished(res); return;
    } catch (e) {
      if (job.cancelled) break;
      if (e.fatal) { job.state = 'failed'; job.note = `Could not download: ${e.message}.`; changed(); return; }
      tries++; const cross = new URL(job.url).origin !== location.origin;
      if (cross && tries >= 3 && !job.got && navigator.onLine) { job.state = 'failed'; job.note = 'That site does not let other pages download from it. Save the file yourself, then use Add songs.'; changed(); return; }
      job.state = navigator.onLine ? 'waiting' : 'offline'; changed();
      await retryWait(Math.min(30000, 1000 * 2 ** Math.min(tries, 5)) * (.7 + Math.random() * .6));
    }
  }
}
async function wipe(url) { await db('readwrite', o => { o.delete(range(url)); return o.delete(url); }, 'parts'); }

/* One at a time: two downloads sharing a weak signal both stall. */
let busy = false;
async function pump() {
  if (busy) return; busy = true;
  for (let j; (j = jobs.find(x => x.state === 'queued'));) await run(j);
  busy = false;
}
export async function download(url, name) {
  url = new URL(url, document.baseURI).href; name = name || decodeURIComponent(url.split(/[?#]/)[0].split('/').pop()) || 'song.sng';
  if (jobs.some(j => j.url === url && j.state !== 'failed') || lib.songs.some(s => s.src === url)) return false;
  const old = jobs.findIndex(j => j.url === url); if (old >= 0) jobs.splice(old, 1);
  await db('readwrite', o => { const q = o.get(url); q.onsuccess = () => { if (!q.result) o.put({ id: url, name, n: 0, got: 0, tag: null, total: null }); }; return q; }, 'parts').catch(() => {});
  jobs.push({ url, name, got: 0, total: null, state: 'queued', note: '' }); changed(); pump(); return true;
}
export async function cancel(job) { job.cancelled = true; const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); changed(); await sleep(50); await wipe(job.url).catch(() => {}); }
/** Pick up anything that was unfinished when the game was last closed. */
export async function resumeAll() {
  let all = [];
  try { for (const k of await db('readonly', o => o.getAllKeys(), 'parts') || []) if (!/#\d{6}$/.test(k)) all.push(await db('readonly', o => o.get(k), 'parts')); } catch {}
  // Closed in the instant between adding a song and clearing its pieces? Then only the clearing is left to do.
  for (const h of all) if (lib.songs.some(s => s.src === h.id)) wipe(h.id).catch(() => {}); else jobs.push({ url: h.id, name: h.name, got: h.got, total: h.total, state: 'queued', note: '' });
  changed(); pump();
}
/** Songs you have put in the site's own songs folder. Missing or offline simply means an empty shelf. */
export async function catalog() {
  try { const r = await fetch('songs/catalog.json', { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch { return null; }
}
