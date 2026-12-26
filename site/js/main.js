// Menus, settings and start-up. Imported last: it plugs the menus into the game and chart maker.
import { $, el, S, KEY, app, save, show, screen, DEFAULTS, DIFF, PARTS, LANES, WINDOWS, clamp, mb, mm } from './core.js';
import { au, unlock, volumes, sync, heardAt, clicks, stopSong } from './audio.js';
import { lib, mine, store, choose, partOf, diffsOf, scoreKey, loadLibrary, addFiles, remove, ready, master, mastered, pack, handOver, fileName, space, askToKeep, lengthOf } from './library.js';
import { SOUNDTRACK } from './soundtrack.js';
import { arrange, SORTS, NONE, tidy } from './shelf.js';
import { jobs, watch, download, cancel, resumeAll, catalog } from './downloads.js';
import { setScene, size, PLACE_NAMES, quality } from './scene.js';
import { begin, resume, star, pause, hooks, setBind, DEFB, restPad, lit, frame, refresh, stayAwake } from './game.js';
import * as studio from './studio.js';
import { wordSvg, logoSvg } from './lettering.js';
import { starsFor, verdict, SHOUT } from './rules.js';

const inClaude = !!(window.claude && window.claude.use);
const when = e => { const n = performance.now(), d = n - e.timeStamp; return d >= 0 && d < 150 ? e.timeStamp : n; };
const msg = t => { $('msg').textContent = t; };
const pressed = (b, on) => { b.setAttribute('aria-pressed', on); return b; };

/* ---------- looks ---------- */
$('logo').innerHTML = logoSvg();
for (const h of document.querySelectorAll('[data-word]')) h.innerHTML = wordSvg(h.dataset.word);
{ // walnut, painted once: long wavering grain over a warm base
  const c = document.createElement('canvas'); c.width = 900; c.height = 450; const x = c.getContext('2d'); x.fillStyle = '#5f321b'; x.fillRect(0, 0, 900, 450);
  let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 230; i++) { const y = r() * 450, a = 3 + r() * 9, f = 1 + Math.floor(r() * 2), q = r() * 6; x.strokeStyle = r() > .45 ? '#2c130a' : '#9a5a30'; x.globalAlpha = .1 + r() * .24; x.lineWidth = .6 + r() * 2.6; x.beginPath(); for (let p = 0; p <= 900; p += 30) x.lineTo(p, y + Math.sin(p / 900 * 6.2832 * f + q) * a); x.stroke(); }
  document.documentElement.style.setProperty('--wood', `url(${c.toDataURL('image/jpeg', .8)})`); // keeps its size from .dash
}
const hash = t => [...t].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) >>> 0;
const placeOf = s => S.place !== 'auto' ? S.place : s.place || PLACE_NAMES[hash(s.id) % PLACE_NAMES.length][0];
const SHELLS = ['#c9582b', '#2f6f6b', '#31231d', '#d9a233', '#8f2f24', '#4d6b3c'];
const shell = s => s.ost ? { 'ost-strut': '#c9582b', 'ost-biscayne': '#2f8c86', 'ost-mulholland': '#26344f', builtin: '#8f2f24' }[s.id] : SHELLS[hash(s.id) % SHELLS.length];

/* ---------- dashboard ---------- */
const LONG = 11;                                            // from this many songs on, the list gets a search box and letter headings
const rows = new Map();                                     // song: its line on the page, in the order shown
let drawn = '';
/* The whole list is only rebuilt when something in it changes. Picking a song just moves the highlight, so a big library stays quick. */
function drawList() {
  const q = $('find').value.trim(), key = [S.sort, q, S.part, S.diff, lib.songs.length].join('|'); if (key === drawn) return; drawn = key; rows.clear();
  const long = lib.songs.length >= LONG, out = []; $('find').hidden = !long;
  $('sorts').replaceChildren(...Object.entries(SORTS).map(([k, n]) => pressed(el('button', { textContent: n, onclick() { S.sort = k; save(); drawMenu(); $('list').scrollTop = 0; } }), k === S.sort)));
  for (const { head, songs } of arrange(lib.songs, S.sort, q)) {
    if (long || S.sort !== 'title') out.push(el('h4', {}, el('span', { textContent: head }), el('small', { textContent: songs.length > 1 ? songs.length + ' songs' : '' })));
    for (const x of songs) {
      const n = S.stars[scoreKey(x)] || 0, by = el('span', { textContent: x.artist || NONE.artist }), kind = el('span', { textContent: tidy(x.genre) || '' });
      const b = el('button', { className: 'song', tabIndex: -1, onclick() { pickSong(x); } }, el('b', { textContent: x.name }), ...(S.sort === 'artist' ? [kind] : S.sort === 'genre' ? [by] : [by, kind]), el('small', { textContent: mm(lengthOf(x)) }), el('i', { textContent: '★'.repeat(n) }));
      if (n) b.lastChild.setAttribute('aria-label', n + (n > 1 ? ' stars' : ' star')); b.style.setProperty('--c', shell(x)); rows.set(x, b); out.push(b);
    }
  }
  $('list').className = S.sort; $('list').replaceChildren(...out.length ? out : [el('p', { textContent: `No song matches “${q}”.` })]);
}
/** Bring the picked song into view if it is out of sight. */
function reveal() {
  const a = $('list'), b = rows.get(lib.pick); if (!b) return; const head = a.querySelector('h4') ? 28 : 0, y = b.offsetTop - head;
  if (y < a.scrollTop) a.scrollTop = y; else if (b.offsetTop + b.offsetHeight > a.scrollTop + a.clientHeight) a.scrollTop = b.offsetTop + b.offsetHeight - a.clientHeight;
}
let lined = null, seen = null;                              // the lit line, and the song last scrolled to
function drawMenu() {
  const s = lib.pick; drawList(); if (lined && lined.isConnected) { pressed(lined, false); lined.tabIndex = -1; }
  lined = rows.get(s); if (lined) { pressed(lined, true); lined.tabIndex = 0; } else if (rows.size) [...rows.values()][0].tabIndex = 0;
  if (seen !== s) { seen = s; reveal(); }                    // only for a new pick, so changing the difficulty doesn't lose your place
  const part = partOf(s), diffs = diffsOf(s);
  $('parts').replaceChildren(...Object.entries(PARTS).map(([p, n]) => pressed(el('button', { textContent: n, disabled: !s.chart.parts[p], onclick() { S.part = p; pickSong(s); } }), p === part)));
  $('diffs').replaceChildren(...DIFF.map((n, d) => pressed(el('button', { textContent: n, disabled: !diffs[d], onclick() { S.diff = d; save(); drawMenu(); } }), d === S.diff)));
  const best = S.best[scoreKey(s)], notes = (diffs[S.diff] || []).length;
  $('nowT').textContent = s.name; $('nowA').textContent = [s.artist || NONE.artist, tidy(s.genre), mm(lengthOf(s))].filter(Boolean).join(', ');
  $('nowS').textContent = `${notes} notes` + (S.rate < 1 ? `, practice at ${Math.round(S.rate * 100)}%` : best ? `, best ${best.toLocaleString()}` : '');
  $('needle').style.left = `calc(14px + (100% - 28px) * ${([...rows.keys()].indexOf(s) + .5) / Math.max(1, rows.size)})`;
}
let warm = 0;
function pickSong(s) { choose(s); setScene('menu', placeOf(s)); drawMenu(); clearTimeout(warm); warm = setTimeout(() => { if (app.state === 'menu') ready(s).catch(() => {}); }, 250); }
function toMenu() { drawn = ''; seen = null; stopSong(); app.state = 'menu'; app.G = null; show('menu'); pickSong(lib.pick); stayAwake(false); offerUpdate(); }
async function start() {
  const b = $('play'); b.disabled = true; b.textContent = 'Loading…';
  try { await unlock(); const s = lib.pick, part = partOf(s), notes = diffsOf(s)[S.diff]; s.buf = await ready(s); setScene('play', placeOf(s), part === 'drums'); begin(s, notes, 0, S.rate, 'play', part); msg(''); }
  catch (e) { console.warn(e); toMenu(); msg('That song would not load. MP3 is the safest audio format.'); }
  b.disabled = false; b.textContent = 'Play';
}
lib.onChange = () => { drawn = ''; drawMenu(); if (screen === 'lib') drawLib(); };
/* On a keyboard the arrows walk through the list and Enter plays the song that is lit. */
addEventListener('keydown', e => {
  if (screen !== 'menu' || app.state !== 'menu' || e.target !== document.body && !$('list').contains(e.target)) return; const d = { ArrowDown: 1, ArrowUp: -1 }[e.key], l = [...rows.keys()];
  if (d && l.length) { e.preventDefault(); const x = l[clamp(l.indexOf(lib.pick) + d, 0, l.length - 1)]; pickSong(x); rows.get(x).focus({ preventScroll: true }); }
  else if (e.key === 'Enter' && !e.repeat && e.target === rows.get(lib.pick)) { e.preventDefault(); start(); }
});
$('find').oninput = drawMenu; $('play').onclick = start; $('again').onclick = $('again2').onclick = start; $('quit').onclick = $('quit2').onclick = toMenu;
$('res').onclick = resume; $('pauseB').onclick = pause; $('spB').addEventListener('pointerdown', e => { e.preventDefault(); star(); });
hooks.pauseMenu = () => { $('pausM').textContent = `${lib.pick.name}, ${mm(Math.max(0, app.now))} in. ${app.G.score.toLocaleString()} so far.`; show('paus'); };
hooks.hidden = () => { if (hooks.calTap) calEnd(); studio.tapEnd(); };
hooks.padSeen = () => { let p; try { p = [...navigator.getGamepads()].find(x => x); } catch {} msg(p ? 'Guitar connected. If the frets are wrong, map its buttons in Settings, Controls.' : ''); if (screen === 'sett') drawSet(); };

/* ---------- results ---------- */
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 1.5l3.2 7 7.6.8-5.7 5.1 1.6 7.5L12 18l-6.7 3.9 1.6-7.5L1.2 9.3l7.6-.8z"/></svg>';
let fixBy = 0;
hooks.finish = G => {
  const n = G.notes.length, p = n ? G.hit / n : 0, k = scoreKey(G.song, G.part), full = G.rate === 1, rec = full && G.score > (S.best[k] || 0), st = starsFor(p);
  if (rec) S.best[k] = G.score; if (full) S.stars[k] = Math.max(S.stars[k] || 0, st); save();
  $('endT').innerHTML = wordSvg(verdict(p)); $('stars').innerHTML = STAR.repeat(5); $('stars').setAttribute('aria-label', `${st} of 5 stars`); [...$('stars').children].forEach((x, i) => x.classList.toggle('on', i < st));
  $('endS').textContent = G.score.toLocaleString();
  const grades = Object.entries(G.grades).map(([a, b]) => `${a} ${b}`).join(', ');
  $('endD').textContent = `${Math.round(p * 100)}% of notes hit (${G.hit} of ${n}). Longest run ${G.best}.${G.shouts ? ` ${SHOUT}${G.shouts > 1 ? ` ${G.shouts} times` : ''}!` : ''}${grades ? ' ' + grades + '.' : ''} ${G.song.name}, ${DIFF[S.diff]} ${G.part}${full ? '' : `, practice at ${Math.round(G.rate * 100)}%, so the score isn't kept`}.${rec ? ' New best score.' : ''}`;
  const w = WINDOWS[S.win], bins = new Array(21).fill(0); for (const e of G.err) bins[Math.max(0, Math.min(20, Math.round((e / w + 1) * 10)))]++; const top = Math.max(1, ...bins);
  $('bars').replaceChildren(...bins.map((v, i) => { const b = el('i', { className: i === 10 ? 'mid' : '' }); b.style.height = v / top * 100 + '%'; return b; })); $('hist').hidden = !G.err.length;
  const fps = G.ft ? Math.round(G.fr / G.ft) : 60, e = G.err.slice().sort((a, b) => a - b), med = e.length >= 20 ? Math.round(e[e.length >> 1]) : 0; fixBy = Math.abs(med) >= 12 ? med : 0;
  $('endL').textContent = (fixBy ? `Your hits landed ${Math.abs(med)} ms ${med > 0 ? 'late' : 'early'} on average. ` : e.length >= 20 ? 'Your timing is lined up well. ' : '') + `Ran at ${fps} frames a second.` + (fps < 40 ? ' If this is an iPad, turn off Low Power Mode, which caps the speed.' : '');
  $('fixB').hidden = !fixBy; show('end');
};
$('fixB').onclick = () => { S.inp = Math.max(-100, Math.min(200, S.inp + fixBy)); save(); $('fixB').hidden = true; $('endL').textContent = 'Timing adjusted by ' + Math.abs(fixBy) + ' ms. Play again to feel the difference.'; };

/* ---------- glove box: everything stored on this device ---------- */
const note = t => { $('libM').textContent = t; };
let card = null;                                            // the details being edited: { s, form }. The form itself is kept, so a redraw doesn't lose what was typed.
function details(s) {
  const field = (k, n) => { const i = el('input', { type: 'text', name: k, value: (k === 'genre' ? tidy(s[k]) : s[k]) || '', maxLength: 80, autocomplete: 'off' }); if (k === 'genre') i.setAttribute('list', 'genres'); return el('label', {}, n, i); };
  const form = el('form', { className: 'details', async onsubmit(e) {
    e.preventDefault(); const v = Object.fromEntries(new FormData(form)); s.name = v.name.trim() || s.name; s.artist = v.artist.trim(); s.genre = v.genre.trim(); card = null; let t = `Saved the details of ${s.name}.`;
    try { await store(s); } catch { t = 'Changed for now, but this browser could not save it for next time.'; } drawn = ''; drawMenu(); drawLib(t);
  } }, field('name', 'Title'), field('artist', 'Artist'), field('genre', 'Genre'), el('button', { textContent: 'Save details' }));
  return { s, form };
}
async function drawLib(t) {
  const sp = await space(); if (!t) note(sp.text); else note(t);
  $('genres').replaceChildren(...[...new Set(['Blues', 'Country', 'Disco', 'Funk', 'Metal', 'Pop', 'Punk', 'Rock', 'Soul', ...lib.songs.map(s => tidy(s.genre)).filter(Boolean)])].sort().map(g => el('option', { value: g })));
  $('mine').replaceChildren(...arrange(mine(), S.sort).flatMap(g => g.songs).map(s => el('div', { className: 'item' }, el('span', {}, el('b', { textContent: s.name }), el('small', { textContent: [s.artist || NONE.artist, tidy(s.genre) || NONE.genre, s.size ? mb(s.size) : ''].filter(Boolean).join(', ') })),
    el('button', { textContent: 'Details', onclick() { card = card && card.s === s ? null : details(s); drawLib($('libM').textContent); } }),
    ...(s.mk ? [el('button', { textContent: 'Edit notes', onclick() { studio.open(s, m => { toMenu(); msg(m); }); } })] : []),
    el('button', { textContent: 'Save file', onclick() { give([s], fileName(s.name) + '.zip', this); } }),
    el('button', { textContent: 'Remove', onclick() { if (this.textContent === 'Remove') { this.textContent = 'Sure?'; setTimeout(() => { this.textContent = 'Remove'; }, 4000); } else remove(s); } }), ...(card && card.s === s ? [card.form] : []))));
  $('bakB').disabled = !mine().length; drawRoad(sp); drawJobs();
}
let packed = null;                                          // a finished file waiting for the tap that iPads insist on
async function give(list, name, b) {
  try {
    if (!packed || packed.name !== name) { note('Packing…'); packed = { name, blob: await pack(list) }; }
    await handOver(name, packed.blob); packed = null; drawLib('Saved. Keep it in the Files app or iCloud Drive. Add songs can read it on any device.');
  } catch (e) {
    if (e && e.name === 'NotAllowedError' && packed) { b.textContent = 'Tap to save'; return note('It is packed and ready. Tap once more to save it.'); }
    packed = null; drawLib(e && (e.name === 'AbortError' || e.code === 'declined') ? 'Nothing was saved.' : 'The file could not be saved here.');
  }
}
async function take(list) {
  if (!list.length) return; if (screen === 'lib') note('Reading…'); msg('Reading…'); unlock().catch(() => {});
  report(await addFiles(list));
}
function report(r) {
  const t = [r.ok.length ? 'Added ' + r.ok.join(', ') + (r.kept ? '.' : ', but this browser could not save it for next time.') : '', ...r.bad].filter(Boolean).join(' ') || 'Nothing new was found in there.';
  msg(t); if (app.state === 'menu') { setScene('menu', placeOf(lib.pick)); drawMenu(); } if (screen === 'lib') drawLib(t);
}
$('add').onclick = $('add2').onclick = () => $('file').click(); $('rstB').onclick = () => $('rstF').click(); $('bakB').onclick = e => give(mine(), 'Passenger Shred backup.zip', e.target);
for (const id of ['file', 'rstF']) $(id).onchange = e => { const f = [...e.target.files]; e.target.value = ''; take(f); };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (app.state === 'menu') take([...e.dataTransfer.files]); });
$('libB').onclick = () => { show('lib'); drawLib(); drawShop(); }; $('libX').onclick = () => show('menu');
$('mkB').onclick = () => $('mkF').click(); $('mkF').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) studio.fromAudio(f, msg); };

function drawJobs() {
  $('jobs').replaceChildren(...jobs.map(j => {
    const p = j.total ? j.got / j.total : 0, bar = el('i'), says = { queued: 'Next in line', loading: j.total ? `${mb(j.got)} of ${mb(j.total)}` : `${mb(j.got || 1)} so far`, waiting: `Weak signal, trying again. ${mb(j.got || 1)} is safe`, offline: `No signal. ${mb(j.got || 1)} is safe and it will carry on by itself`, adding: 'Adding to your songs', failed: j.note }[j.state];
    bar.style.width = p * 100 + '%';
    return el('div', { className: 'item' }, el('span', {}, el('b', { textContent: j.name }), el('small', { textContent: says })), el('button', { textContent: 'Cancel', onclick() { cancel(j); } }), el('div', { className: 'bar' }, bar));
  }));
}
watch(() => { if (screen === 'lib') drawJobs(); }, r => { report(r); if (screen === 'lib') drawShop(); });
async function drawShop() {
  const c = inClaude ? null : await catalog(), left = (c || []).filter(x => !lib.songs.some(s => s.src === new URL('songs/' + encodeURIComponent(x.file), document.baseURI).href));
  $('shop').hidden = !left.length; $('cat').replaceChildren(...left.map(x => el('div', { className: 'item' }, el('span', {}, el('b', { textContent: x.name }), el('small', { textContent: [x.artist, x.size ? mb(x.size) : ''].filter(Boolean).join(', ') })), el('button', { textContent: 'Download', onclick() { this.disabled = true; download('songs/' + encodeURIComponent(x.file), x.file); } }))));
}
$('link').hidden = inClaude;
$('urlF').onsubmit = async e => { e.preventDefault(); const u = $('url').value.trim(); if (!u) return; try { if (await download(u)) $('url').value = ''; else note('That one is already in your songs or on its way.'); } catch { note('That link could not be read.'); } };

/* ---------- ready for the road ---------- */
let offline = 'wait';
const home = () => navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
async function drawRoad(sp) {
  const n = await mastered(), rows = [[offline === 'ok', offline === 'ok' ? 'The game is saved on this device and starts with no signal.' : offline === 'none' ? (inClaude ? 'This preview needs a connection. Put the site folder on your own web address to play offline.' : 'This browser cannot save the game for offline play. It needs an https address.') : offline === 'try' ? 'The signal dropped before the game was saved. It keeps trying by itself.' : 'Saving the game for offline play…'],
    [true, n === SOUNDTRACK.length ? 'The four original songs are recorded and stored here.' : 'The four original songs are built in. No download needed.'],
    [sp.kept, sp.kept ? 'Your songs are protected: the browser will not clear them to free up space.' : 'The browser may clear your songs if space runs low. Save all as one file now and then.']];
  if (!inClaude) rows.push([home(), home() ? 'Running from the Home Screen.' : 'Open it from the Home Screen for the best protection: Share, then Add to Home Screen.']);
  $('road').replaceChildren(...rows.map(([ok, t]) => el('li', { className: ok ? 'ok' : '' }, el('i'), el('span', { textContent: t }))));
}
function lamp(s) { offline = s; $('lamp').className = s === 'none' ? '' : s === 'try' ? 'wait' : s; $('lamp').lastElementChild.textContent = s === 'ok' ? 'Road ready: plays with no signal' : s === 'wait' ? 'Saving for offline…' : s === 'try' ? 'Not saved yet, trying again' : 'Online only here'; if (screen === 'lib') space().then(drawRoad); }
let waiting = null;
function offerUpdate() { $('upd').hidden = !(waiting && app.state === 'menu'); }
if ('serviceWorker' in navigator && !inClaude && KEY === 'pshred') {
  const ask = () => new Promise(r => { const w = navigator.serviceWorker.controller; if (!w) return r(false); const c = new MessageChannel(); c.port1.onmessage = e => r(e.data.ready); w.postMessage('ready?', [c.port2]); setTimeout(() => r(false), 3000); });
  const check = async () => { if (await ask()) lamp('ok'); };
  /* On a bad connection the whole save can fail. Try again after 5 s, then 10, 20, 40 and every minute, and as soon as
     the signal is back. Never during a song. Files that did arrive are kept, so each try has less left to fetch. */
  let tries = 0, timer = 0; const known = new WeakSet();
  const again = (ms = Math.min(60000, 5000 * 2 ** tries++)) => { clearTimeout(timer); timer = setTimeout(() => app.state === 'play' ? again(5000) : setup(), ms); };
  const failed = async refused => {
    if (await ask()) return lamp('ok');
    // sw.js can be reached and the browser still says no: some browsers never allow this, so stop asking
    if (refused && tries >= 2 && await fetch('sw.js', { cache: 'no-store' }).then(r => r.ok, () => false)) return lamp('none');
    lamp('try'); again();
  };
  const setup = () => {
    if (offline !== 'ok') lamp('wait');
    navigator.serviceWorker.register('sw.js').then(reg => {
      const see = () => { if (reg.waiting && navigator.serviceWorker.controller) { waiting = reg.waiting; offerUpdate(); } };
      const watch = w => { if (!w || known.has(w)) return; known.add(w); w.addEventListener('statechange', () => { see(); check(); if (w.state === 'redundant') failed(); }); };
      see(); watch(reg.installing); if (!known.has(reg)) { known.add(reg); reg.addEventListener('updatefound', () => watch(reg.installing)); }
      // Registering again doesn't make the browser look for a new version, and left alone it may not look until a later visit. One small request; no signal is fine.
      if (reg.active && !reg.installing && !reg.waiting) reg.update().catch(() => {});
    }, () => failed(true));
  };
  check(); setup(); addEventListener('online', () => { if (offline !== 'ok') { tries = 0; again(500); } });
  let had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && waiting) location.reload(); had = true; check(); });
} else lamp('none');
$('updB').onclick = () => { if (waiting) waiting.postMessage('update'); };

/* ---------- settings ---------- */
const range = (k, label, min, max, step, fmt, help, after) => ({ k, draw() {
  const o = el('output', { textContent: fmt(S[k]) }), l = el('label', { className: 'f', htmlFor: k }, label + ' ', o), i = el('input', { type: 'range', id: k, min, max, step, value: S[k], oninput() { S[k] = +i.value; o.textContent = fmt(S[k]); save(); if (after) after(); } }); return [l, i, ...(help ? [el('p', { className: 'help', textContent: help })] : [])]; } });
const seg = (k, label, opts, help, after) => ({ k, draw: () => [el('p', { className: 'lab', textContent: label }), el('div', { className: 'keys', id: k }, ...opts.map(([v, t]) => pressed(el('button', { textContent: t, onclick() { const was = S[k]; S[k] = v; if (after) after(v, was); save(); drawSet(); } }), S[k] === v))), ...(help ? [el('p', { className: 'help', textContent: help })] : [])] });
const flip = (k, label, help, after) => ({ k, draw() { const i = el('input', { type: 'checkbox', id: k, checked: S[k], onchange() { S[k] = i.checked; save(); if (after) after(); } }); return [el('label', { className: 'c' }, el('span', {}, label, el('small', { textContent: help })), i)]; } });
const line = (...b) => ({ draw: () => [el('div', { className: 'row' }, ...b.map(([t, id, f]) => el('button', { textContent: t, id, onclick: f })))] });
const pct = v => Math.round(v * 100) + '%', ms = v => v + ' ms';
const TABS = {
  Play: [
    range('spd', 'Note speed', .6, 2, .1, v => (+v).toFixed(1) + '×', 'Faster spreads the notes out, which makes busy songs easier to read.'),
    seg('win', 'Timing', [[0, 'Relaxed'], [1, 'Standard'], [2, 'Tight']], 'How far off the beat still counts: 120, 90 or 60 ms either way.'),
    seg('rate', 'Practice speed', [[.5, '50%'], [.65, '65%'], [.8, '80%'], [1, 'Full']], 'Slows the song and lowers its pitch. Scores are kept at full speed only.'),
    flip('strum', 'Strum on a guitar', 'Turn it off and the frets play the notes by themselves.'),
    flip('keystrum', 'Strum on a keyboard', 'Hold the frets and press Enter or Space. Turn it off and the fret keys play the notes by themselves.'),
    flip('lefty', 'Lefty flip', 'Mirrors the lanes for a left-handed guitar.')],
  Sound: [
    seg('out', 'Playing through', [[0, 'Speaker'], [1, 'Wired'], [2, 'Bluetooth']], 'Each keeps its own lag correction, so you can switch between the car and headphones without testing again.', (v, was) => { S.offs[was] = S.off; S.off = S.offs[v] == null ? S.off : S.offs[v]; }),
    range('off', 'Lag correction', -60, 450, 1, ms, 'Raise this if notes reach the line before you hear them. The lag test sets it for you.'),
    line(['Run lag test', 'calB', () => calStart()]),
    range('inp', 'Hit timing', -100, 200, 1, ms, "Raise this if the game says your hits are late when they look right. It doesn't move the notes."),
    range('band', 'Band volume', 0, 1, .05, pct, '', volumes), range('gtr', 'Your instrument', 0, 1, .05, pct, 'The part you are playing, when the song has a separate track for it.', volumes), range('fxv', 'Missed-strum noise', 0, 1, .05, pct, '', volumes)],
  Picture: [
    seg('place', 'Scenery', [['auto', 'Match the song'], ...PLACE_NAMES.map(([k, n]) => [k, n.split(',')[0]])], '', () => setScene('menu', placeOf(lib.pick))),
    seg('qual', 'Sharpness', [['auto', 'Automatic'], ['low', 'Save battery'], ['high', 'Always full']], 'Automatic softens the picture only if the device falls behind.', () => size()),
    flip('still', 'Hold the scenery still', 'Only the notes move. Worth trying if you get carsick.'),
    flip('grain', 'Film grain', 'Painted into the backdrop, so it adds no lag.', () => size()),
    flip('combo', 'Combo effects', 'Stars, stripes and big words when you hit a long run of notes.'),
    flip('fast', 'Direct drawing', 'Lowest screen lag where the browser supports it. If you see flicker, turn this off and reopen the game.'),
    flip('fps', 'Show frame rate', 'Displays the speed and sharpness while you play.')],
  Controls: [
    { draw() { const f = el('div', { id: 'frets' }, ...LANES.map(c => { const i = el('i'); i.style.setProperty('--c', c); return i; })); lit.mask = 0; lit.on = m => [...f.children].forEach((x, i) => x.classList.toggle('on', !!(m >> i & 1))); let p; try { p = [...navigator.getGamepads()].find(x => x); } catch {}
      return [el('p', { className: 'lab', textContent: p ? 'Guitar connected. Press its frets to test them.' : 'Connect a guitar and press any button on it, or test the frets with the keyboard.' }), f]; } },
    line(['Map guitar buttons', 'mapB', () => { document.activeElement.blur(); lit.on = null; mapping = { i: 0, got: {} }; hooks.mapGot = mapGot; restPad(); $('mapM').textContent = MAPHELP; show('map'); mapStep(); }], ['Reset buttons', 'mapR', () => { setBind(null); drawSet(); }]),
    { draw: () => [el('p', { textContent: (S.keystrum ? 'Keyboard: hold F1 to F5 or A S D F G for the frets and strum with Enter or Space.' : 'Keyboard: F1 to F5 or A S D F G play the notes. No strumming needed.') + ' Shift is star power and Esc pauses. If your F keys change the volume or brightness, use the letters, or turn on Fn Lock. On a touch screen, tap the lanes.' }), el('p', { textContent: 'Drums: F1 to F4 or A S D F hit the pads, and Space or Enter is the kick. On a touch screen the kick is the lane on the right. On a guitar, strum for the kick. On a drum kit, hit the pad of the same colour.' })] },
    line(['Put every setting back to normal', 'dflt', function () { if (this.textContent !== 'Sure? Scores and songs stay') { this.textContent = 'Sure? Scores and songs stay'; return; } for (const k in DEFAULTS) if (!['best', 'stars', 'last', 'diff', 'part', 'sort', 'bind'].includes(k)) S[k] = Array.isArray(DEFAULTS[k]) ? [...DEFAULTS[k]] : DEFAULTS[k]; save(); volumes(); size(); drawSet(); }])],
};
let tab = 'Play';
function drawSet() {
  lit.on = null; $('tabs').replaceChildren(...Object.keys(TABS).map(t => { const b = el('button', { textContent: t, onclick() { tab = t; drawSet(); } }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t === tab); return b; }));
  $('panel').replaceChildren(...TABS[tab].flatMap(x => x.draw()));
}
$('setB').onclick = () => { show('sett'); drawSet(); }; $('setX').onclick = () => { lit.on = null; show('menu'); drawMenu(); };

/* lag test */
let calib = null;
async function calStart() { await unlock(); app.state = 'cal'; show('cal'); $('big').textContent = '0 / 16'; calib = { v: [], ...clicks(.6, 44) }; hooks.calTap = calTap; }
function calTap(t0) {
  sync(); const t = heardAt(t0) - calib.start; let d = ((t % .6) + .6) % .6; if (d > .47) d -= .6; if (t < -.1) return; calib.v.push(d * 1000); $('big').textContent = calib.v.length + ' / 16';
  if (calib.v.length >= 16) { const v = calib.v.slice(3).sort((a, b) => a - b); S.off = Math.round(v[v.length >> 1]); save(); calEnd(); }
}
function calEnd() { calib.stop(); calib = null; hooks.calTap = null; app.state = 'menu'; tab = 'Sound'; show('sett'); drawSet(); }
$('cal').addEventListener('pointerdown', e => { if (calib && e.target.id !== 'calX') calTap(when(e)); }); $('calX').onclick = calEnd;

/* button mapping */
const STEPS = [['g0', 'Green fret'], ['g1', 'Red fret'], ['g2', 'Yellow fret'], ['g3', 'Blue fret'], ['g4', 'Orange fret'], ['up', 'Strum up'], ['down', 'Strum down'], ['star', 'Star power'], ['pause', 'Pause']], MAPHELP = $('mapM').textContent;
let mapping = null;
function mapStep() {
  if (mapping.i < STEPS.length) { $('big2').textContent = STEPS[mapping.i][1]; return; }
  const nb = {}, got = Object.values(mapping.got); for (const [a] of STEPS) nb[a] = [...(mapping.got[a] ? [mapping.got[a]] : []), ...DEFB[a].filter(x => x.k && !got.some(y => y.k === x.k))]; setBind(nb); mapEnd();
}
function mapGot(x) { const j = JSON.stringify(x); if (Object.values(mapping.got).some(y => JSON.stringify(y) === j)) { $('mapM').textContent = 'That one is already used. Press a different button.'; return; } $('mapM').textContent = MAPHELP; mapping.got[STEPS[mapping.i++][0]] = x; mapStep(); }
function mapEnd() { mapping = null; hooks.mapGot = null; setBind(S.bind); tab = 'Controls'; show('sett'); drawSet(); }
$('mapS').onclick = () => { mapping.i++; mapStep(); }; $('mapX').onclick = mapEnd;

/* ---------- start ---------- */
studio.wire(toMenu, when);
show('menu'); drawMenu(); setScene('menu', placeOf(lib.pick)); requestAnimationFrame(frame);
loadLibrary().then(() => {
  pickSong(lib.pick); resumeAll(); askToKeep();
  // Record the soundtrack while nobody is playing, so every built-in song opens straight away later.
  (async () => { for (const s of SOUNDTRACK) { do await new Promise(r => setTimeout(r, 2500)); while (app.state !== 'menu'); if (s !== lib.pick) await master(s, partOf(s), true).catch(() => {}); } })();
});
window.__shred = { app, au, S, lib, studio: studio.studio, jobs, download, addFiles, quality, refresh, get state() { return app.state; }, get G() { return app.G; }, get now() { return app.now; }, get songs() { return lib.songs; } };
