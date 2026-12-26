// Chart maker: turns any audio file into a playable song, by playing along or from an automatic draft.
// mk.raw keeps notes exactly as played; the chart text is rebuilt from it with the current tempo and snap.
import { $, S, app, show, DIFF, mm, top1, el } from './core.js';
import { unlock, songAt, sync, stopSong, playSong, duration } from './audio.js';
import { parseChart } from './formats.js';
import { lib, choose, store, ready, pack, handOver, fileName } from './library.js';
import { begin, fits, hooks, stayAwake } from './game.js';

let M = null, recSp = .75, opened = {}, fresh = [], curN = null, taps = null;
export const studio = { get M() { return M; } };
const SNAP = [['1/4', 192], ['1/8', 96], ['1/16', 48], ['Triplet', 64], ['Off', 1]];
const clean = t => (t || '').replace(/["\r\n]/g, "'");

function rowsFrom(raw, mk) {
  const P = 60 / mk.bpm, ph = mk.ph, g = mk.snap, tick = t => t < ph ? Math.max(0, 192 * t / ph) : 192 + (t - ph) / P * 192, out = []; let s0 = -9;
  for (const n of [...raw].sort((a, b) => a.t - b.t)) {
    const k = Math.round(tick(n.t) / g) * g, L = n.len > .3 ? Math.round(n.len / P * 192 / (g === 1 ? 1 : 48)) * (g === 1 ? 1 : 48) : 0; let r = out[out.length - 1];
    if (r && (r.k === k || g === 1 && n.t - s0 < .04)) { r.m |= n.m; r.n = Math.max(r.n, L); } else { out.push(r = { k, m: n.m, n: L }); s0 = n.t; }
  }
  out.forEach((r, i) => { const q = out[i + 1]; if (q) r.n = Math.min(r.n, q.k - r.k - 24); if (r.n < 72) r.n = 0; }); return out;
}
export function chartText(s) {
  const mk = s.mk, rows = rowsFrom(mk.raw, mk), L = [`[Song]\n{\n  Name = "${clean(s.name)}"\n  Artist = "${clean(s.artist)}"\n${s.genre ? `  Genre = "${clean(s.genre)}"\n` : ''}  Offset = 0\n  Resolution = 192\n  MusicStream = "${clean(s.files[0].name)}"\n}\n[SyncTrack]\n{\n  0 = TS 4\n  0 = B ${Math.round(6e4 / mk.ph)}\n  192 = B ${Math.round(mk.bpm * 1000)}\n}\n[Events]\n{\n}`];
  [384, 192, 96, 1].forEach((gap, d) => {
    let last = -1e4; const ev = [];
    for (const r of rows) { if (r.k - last < gap) continue; last = r.k; const m = d < 2 && r.m ? 1 << Math.min(top1(r.m), d + 2) : r.m; if (!m) ev.push([r.k, `N 7 ${r.n}`]); for (let f = 0; f < 5; f++) if (m >> f & 1) ev.push([r.k, `N ${f} ${r.n}`]); }
    for (let k = 192 * 17; k < last; k += 192 * 32) if (rows.some(r => r.k >= k && r.k < k + 1536)) ev.push([k, 'S 2 1536']);
    ev.sort((a, b) => a[0] - b[0]); L.push(`[${DIFF[d]}Single]\n{\n${ev.map(e => `  ${e[0]} = ${e[1]}\n`).join('')}}`);
  });
  return L.join('\n') + '\n';
}

/* ---------- listening: find where the sound suddenly gets louder, then fit an even beat to those moments ---------- */
export function onsets(buf) {
  const chs = [buf.gtr, buf.band].filter(Boolean).map(b => b.getChannelData(0)), sr = (buf.gtr || buf.band).sampleRate, hop = Math.round(sr * .0058), n = Math.floor(Math.min(Math.max(...chs.map(c => c.length)), sr * 600) / hop), e = new Float32Array(n), tone = new Float32Array(n); let a0 = 0, b0 = 0;
  for (let i = 0; i < n; i++) {
    let a = 0, b = 0, p = 0; for (let j = i * hop, z = j + hop; j < z; j++) { let x = 0; for (const c of chs) x += c[j] || 0; a += x * x; b += (x - p) * (x - p); p = x; }
    tone[i] = Math.log((b + 1e-6) / (a + 1e-6)); a = Math.log(1e-3 + a / hop); b = Math.log(1e-3 + b / hop); e[i] = Math.max(0, a - a0) + Math.max(0, b - b0); a0 = a; b0 = b;
  }
  const o = new Float32Array(n); for (let i = 2; i < n - 2; i++) o[i] = (e[i - 2] + 2 * e[i - 1] + 3 * e[i] + 2 * e[i + 1] + e[i + 2]) / 9; return { o, tone, dt: hop / sr };
}
const FITLEN = 240;                                         // seconds used to find the tempo
function fit(on, bpm, span, ph, pw) {
  const { o, dt } = on, D = Math.min(FITLEN, o.length * dt), score = (b, f) => { const P = 60 / b; let s = 0, n = 0; for (let t = f; t < D; t += P) { s += o[Math.round(t / dt)] || 0; n++; } return s / n; }; let best = [-1, bpm, ph || 0];
  for (let b = bpm * (1 - span); b <= bpm * (1 + span) + 1e-9; b += Math.max(bpm * 7e-5, 1e-6)) { const P = 60 / b, c = ph == null ? P / 2 : ph, w = ph == null ? P / 2 : pw; for (let f = c - w; f < c + w; f += .008) { const s = score(b, ((f % P) + P) % P); if (s > best[0]) best = [s, b, ((f % P) + P) % P]; } if (!span) break; }
  const w = Math.round(best[1]); if (span && Math.abs(w - best[1]) < .08) { const z = fit(on, w, 0, ph, pw); if (z.s > best[0] * .96) return z; }
  return { s: best[0], bpm: best[1], ph: best[2] };
}
function guess(on) {
  const { o, dt } = on, N = Math.min(o.length, Math.floor(FITLEN / dt)); let m = 0; for (let i = 0; i < N; i++) m += o[i]; m /= N; const ac = l => { let s = 0; for (let i = 0; i + l < N; i++) s += (o[i] - m) * (o[i + l] - m); return s; }; let best = [-1e9, 120];
  for (let l = Math.floor(60 / 190 / dt); l <= 60 / 65 / dt; l++) { const b = 60 / (l * dt), s = (ac(l) + .6 * ac(2 * l) + .4 * ac(4 * l)) * Math.exp(-.5 * (Math.log2(b / 120) / .75) ** 2); if (s > best[0]) best = [s, b]; } return fit(on, best[1], .012, null);
}
const setTempo = (mk, f) => { mk.bpm = Math.round(f.bpm * 100) / 100; mk.ph = f.ph < .15 ? f.ph + 60 / mk.bpm : f.ph; };

/** A first draft of the notes: one per clear attack, on the lane that matches how bright it sounds next to its neighbours. */
export function draft(on, mk) {
  const { o, tone, dt } = on, R = Math.round(.4 / dt), pk = []; let sum = 0;
  for (let i = 0; i < Math.min(R, o.length); i++) sum += o[i];
  for (let i = 1; i < o.length - 1; i++) {
    if (i + R < o.length) sum += o[i + R]; if (i - R >= 0) sum -= o[i - R]; const mean = sum / Math.min(2 * R, i + R);
    if (o[i] < o[i - 1] || o[i] < o[i + 1] || o[i] < mean * 1.7 + .02) continue; const q = pk[pk.length - 1];
    if (q && (i - q.i) * dt < 30 / mk.bpm * .8) { if (o[i] > q.v) pk[pk.length - 1] = { i, v: o[i] }; } else pk.push({ i, v: o[i] });
  }
  for (const p of pk) { let s = 0; for (let j = 1; j <= 6; j++) s += tone[Math.min(tone.length - 1, p.i + j)]; p.b = s / 6; }
  const strong = pk.map(p => p.v).sort((a, b) => b - a)[Math.floor(pk.length * .12)] || 1e9;
  return pk.map((p, i) => {
    const near = pk.slice(Math.max(0, i - 8), i + 9), rank = near.filter(x => x.b < p.b).length / Math.max(1, near.length - 1), f = Math.min(4, Math.floor(rank * 5)), next = pk[i + 1], hold = next ? (next.i - p.i) * dt : 1;
    return { t: p.i * dt, m: 1 << f | (p.v >= strong ? 1 << (f < 4 ? f + 1 : f - 1) : 0), len: hold > 100 / mk.bpm ? Math.min(hold * .75, 2.4) : 0 };
  });
}

/* ---------- the screen ---------- */
export async function fromAudio(f, say) {
  say('Finding the beat. This can take a few seconds…');
  try {
    await unlock(); const nm = f.name.replace(/\.\w+$/, '').replace(/^\d+[\s._-]+/, ''), two = nm.split(' - '), s = { id: 's' + Date.now(), name: (two[1] || nm).trim(), artist: two[1] ? two[0].trim() : '', files: [{ name: f.name, data: await f.arrayBuffer() }], mk: { raw: [], bpm: 120, ph: .5, snap: 48 } };
    await ready(s); await new Promise(r => setTimeout(r, 60)); s.on = onsets(s.buf); setTempo(s.mk, guess(s.on)); say(''); await open(s, say);
  } catch (e) { console.warn(e); say('That audio could not be read. MP3 is the safest format. Songs downloaded inside a streaming app are locked and will not open.'); }
}
export async function open(s, say) {
  try { await unlock(); await ready(s); } catch { return say('That audio could not be read.'); }
  M = { s, pos: 0, dur: duration(s.buf) }; app.state = 'studio'; $('mkN').value = s.name; $('mkA').value = s.artist || ''; $('mkP').max = Math.floor(M.dur); rebuild(); show('studio');
}
function rebuild() { M.s.text = chartText(M.s); M.s.chart = parseChart(M.s.text); fill(); }
function changed() { rebuild(); if (M.s.mk.raw.length) keep(); }
function fill(t) {
  const mk = M.s.mk, n = (M.s.chart.diffs[3] || []).length; $('mkT').value = mk.bpm; $('mkP').value = M.pos; $('mkPO').textContent = mm(M.pos) + ' of ' + mm(M.dur);
  const seg = (id, a, on, set) => $(id).replaceChildren(...a.map(([l, v]) => { const b = el('button', { textContent: l, onclick() { set(v); changed(); } }); b.setAttribute('aria-pressed', v === on); return b; }));
  seg('mkS', [['Half speed', .5], ['3/4 speed', .75], ['Full speed', 1]], recSp, v => recSp = v); seg('mkG', SNAP, mk.snap, v => mk.snap = v);
  $('mkV').disabled = $('mkC').disabled = !n; $('mkD').hidden = !n; $('mkAuto').textContent = n ? 'Draft it again' : 'Draft it for me';
  $('mkM').textContent = t || (n ? n + ' notes so far. Recording again replaces the notes it passes over.' : S.strum ? 'Draft it for me listens to the song and writes the notes. Or press Record and play along: tap the lanes, or hold frets and strum.' : 'Draft it for me listens to the song and writes the notes. Or press Record and play the lanes along with it.');
}
async function keep() { const s = M.s; if (!lib.songs.includes(s)) lib.songs.push(s); try { await store(s); } catch { if (M) fill('This browser could not save your chart, so finish it before closing the page.'); } }
function roll(mode) { unlock().then(() => { opened = {}; fresh = []; curN = null; begin(M.s, M.s.chart.diffs[3] || [], M.pos, mode === 'rec' ? recSp : 1, mode); }); }
hooks.stopStudio = () => {
  const t = Math.min(M.dur, Math.max(M.pos, songAt(performance.now()))); stopSong();
  if (app.G.mode === 'rec') { for (const k in opened) hooks.recUp(k, t); if (curN) curN.len = t - curN.t; const mk = M.s.mk; if (t > M.pos) mk.raw = mk.raw.filter(n => n.t < M.pos - .02 || n.t > t).concat(fresh.filter(n => n.t >= 0)); M.pos = Math.floor(t * 2) / 2; changed(); }
  app.G = null; app.state = 'studio'; fill(); show('studio'); stayAwake(false);
};
hooks.recDown = (id, m, t) => { if (t < M.pos - .05) return; const n = { t, m, len: 0 }; opened[id] = n; fresh.push(n); app.G.count = fresh.length; for (let f = 0; f < 5; f++) if (m >> f & 1 || !m) app.fx[f] = performance.now(); };
hooks.recUp = (id, t) => { const n = opened[id]; if (n) { n.len = t - n.t; delete opened[id]; } };
hooks.recKey = (a, on, t) => {
  if (a[0] === 'g') { const b = 1 << a[1]; app.held = on ? app.held | b : app.held & ~b; if (!S.strum) return on ? hooks.recDown(a, b, t) : hooks.recUp(a, t); if (curN && !fits(curN, app.held)) { curN.len = t - curN.t; curN = null; } }
  else if (on && S.strum && (a === 'up' || a === 'down') && t >= M.pos - .05) { if (curN) curN.len = t - curN.t; hooks.recDown('s', app.held, t); curN = opened.s; delete opened.s; }
};
const ons = () => M.s.on || (M.s.on = onsets(M.s.buf));

/* ---------- tap the beat ---------- */
function tapGot(ms) {
  sync(); const t = songAt(ms); if (t < M.pos) return; taps.push(t); $('big3').textContent = taps.length + ' / 24'; if (taps.length < 24) return;
  const v = taps, d = v.slice(1).map((x, i) => x - v[i]).sort((a, b) => a - b), P0 = d[d.length >> 1]; let k = 0; const n = v.map((x, i) => i ? k += Math.max(1, Math.round((x - v[i - 1]) / P0)) : 0), mn = n.reduce((a, b) => a + b) / 24, mt = v.reduce((a, b) => a + b) / 24; let a = 0, b = 0; n.forEach((x, i) => { a += (x - mn) * (v[i] - mt); b += (x - mn) ** 2; });
  const P = a / b; setTempo(M.s.mk, fit(ons(), 60 / P, .012, null));
  /* Taps choose which beat to count from; the sound itself sets the exact moment. */
  const f = fit(ons(), M.s.mk.bpm, 0, mt - mn * P, .07); setTempo(M.s.mk, { bpm: M.s.mk.bpm, ph: f.ph }); changed(); tapEnd('Tempo set to ' + M.s.mk.bpm + ' BPM from your taps.');
}
export function tapEnd(t) { if (!taps) return; taps = null; hooks.tapGot = null; stopSong(); app.state = 'studio'; fill(t); show('studio'); }

export function wire(back, when) {
  $('mkR').onclick = () => roll('rec'); $('mkV').onclick = () => roll('prev'); $('mkK').onclick = () => { M.pos = Math.max(0, M.pos - 5); fill(); };
  $('mkAuto').onclick = async () => {
    const mk = M.s.mk, b = $('mkAuto'); if (mk.raw.length && b.textContent !== 'Replace my notes?') { b.textContent = 'Replace my notes?'; return; }
    $('mkM').textContent = 'Listening…'; await new Promise(r => setTimeout(r, 40)); mk.raw = draft(ons(), mk); M.pos = 0; changed(); fill(`Drafted ${(M.s.chart.diffs[3] || []).length} notes. Press Preview to hear them, then record over any part you want to change.`);
  };
  $('mkC').onclick = () => { M.s.mk.raw = M.s.mk.raw.filter(n => n.t < M.pos - .02); rebuild(); keep(); }; $('mkP').oninput = e => { M.pos = +e.target.value; fill(); };
  $('mkN').onchange = e => { M.s.name = e.target.value.trim() || 'Untitled'; changed(); }; $('mkA').onchange = e => { M.s.artist = e.target.value.trim(); changed(); };
  $('mkT').onchange = e => { const b = +e.target.value; if (b >= 40 && b <= 300) { setTempo(M.s.mk, fit(ons(), b, 0, null)); changed(); } else fill(); };
  $('mkTap').onclick = async () => { await unlock(); app.G = null; playSong(M.s.buf, M.pos, 1, .4); taps = []; hooks.tapGot = tapGot; app.state = 'tap'; $('big3').textContent = '0 / 24'; document.activeElement.blur(); show('tap'); };
  $('tap').addEventListener('pointerdown', e => { if (taps && e.target.id !== 'tapX') tapGot(when(e)); }); $('tapX').onclick = () => tapEnd();
  $('mkD').onclick = async () => { try { await handOver(fileName(M.s.name) + '.zip', await pack([M.s])); fill('Saved. The zip holds the .chart and the audio, and Add songs can read it anywhere.'); } catch { fill('The file was not saved.'); } };
  $('mkX').onclick = () => { if (lib.songs.includes(M.s) && M.s.chart.diffs[3]) choose(M.s); M = null; back(); };
}
