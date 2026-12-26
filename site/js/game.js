// The game itself: hit rules, input from guitar, keys and touch, and the frame loop.
import { $, S, KIT, app, save, show, pop, top1, winS } from './core.js';
import { au, sync, resync, songAt, judge, playSong, stopSong, mute, clackNow, duration } from './audio.js';
import { draw, laneAt, pace, curtain } from './scene.js';
import { gradeHit, shoutDue } from './rules.js';

/* Things other modules plug in, so this file never has to know about menus or the chart maker. */
export const hooks = { finish() {}, pauseMenu() {}, stopStudio() {}, recKey() {}, recDown() {}, recUp() {}, calTap: null, tapGot: null, mapGot: null, hidden() {}, padSeen() {} };

export const mult = () => { const G = app.G; return G ? Math.min(4, 1 + Math.floor(G.streak / 10)) * (G.spOn ? 2 : 1) : 1; };
let lock = null;
export function stayAwake(on) { try { if (on) navigator.wakeLock.request('screen').then(l => lock = l, () => {}); else if (lock) { lock.release(); lock = null; } } catch {} }

export function begin(song, notes, at, rate, mode, part = 'guitar') {
  notes = notes.map(n => ({ ...n, st: 0, held: false, paid: 0 })); const ph = {}; for (const n of notes) if (n.sp >= 0) ph[n.sp] = (ph[n.sp] || 0) + 1;
  const last = notes[notes.length - 1];
  app.G = { song, mode, part, drums: part === 'drums', notes, rate, cur: 0, draw: 0, beat: 0, score: 0, streak: 0, best: 0, hit: 0, sp: 0, spOn: false, ph, pend: 0, hold: 0, held: 0, lastHopo: -9, sus: null, err: [], grades: {}, word: null, since: 0, said: 0, shout: -1e9, shouts: 0, count: 0, fr: 0, ft: 0, slow: 0, stem: mode === 'play' && !!song.buf.gtr,
    end: Math.max(last && mode === 'play' ? last.t + last.len + 2 : 0, duration(song.buf)) };
  playSong(song.buf, at, rate, 2.6); curtain();
  const G = app.G; while (G.cur < notes.length && notes[G.cur].t < at) G.cur++;
  letGo(); app.state = 'play'; show(''); if (document.activeElement) document.activeElement.blur(); stayAwake(true);
}
function letGo() { app.held = app.touchHeld = 0; touches.clear(); downKeys.clear(); }
export function pause() {
  if (app.state !== 'play') return; if (app.G.mode !== 'play') return hooks.stopStudio();
  app.state = 'pause'; au.ctx.suspend(); hooks.pauseMenu();
}
export function resume() {
  app.state = 'count'; app.countEnd = performance.now() + 1500; show(''); if (document.activeElement) document.activeElement.blur();   // so Enter and Space strum instead of pressing a button
  setTimeout(async () => { if (app.state !== 'count') return; await au.ctx.resume(); resync(); letGo(); app.state = 'play'; show(''); }, 1500);
}
au.onInterrupt = pause;

/* ---------- hit rules ---------- */
export const fits = (n, h) => n.m === 0 ? h === 0 : pop(n.m) > 1 ? h === n.m : h > 0 && top1(h) === top1(n.m);
const silence = on => { if (app.G.stem) mute(on); };
function breakStreak() { app.G.streak = app.G.said = 0; silence(true); }
function miss(n) { n.st = 2; breakStreak(); if (n.sp >= 0) app.G.ph[n.sp] = -1; }
function hit(i, t) {
  const G = app.G; if (!G.drums) for (let j = G.cur; j < i; j++) if (!G.notes[j].st) miss(G.notes[j]);
  const n = G.notes[i], off = (t - n.t) * 1000 / G.rate, grade = gradeHit(off, winS() * 1000) || {}, bonus = grade.bonus >= 0 ? grade.bonus : 1;
  n.st = 1; G.err.push(off); if (!G.drums) G.cur = i + 1; G.hit++; if (!G.streak++) G.since = t; G.best = Math.max(G.best, G.streak);
  if (shoutDue(G.streak, (t - G.since) / G.rate, G.said)) { G.said++; G.shouts++; G.shout = performance.now(); }
  G.score += Math.round(50 * Math.max(1, pop(n.m)) * mult() * bonus); silence(false); G.pend = 0;
  if (grade.name) { G.grades[grade.name] = (G.grades[grade.name] || 0) + 1; G.word = { name: grade.name, at: performance.now() }; }
  for (let f = 0; f < 5; f++) if (n.m >> f & 1 || !n.m) app.fx[f] = performance.now();
  G.sus = n.len > .05 ? n : null; if (G.sus) n.held = true;
  if (n.sp >= 0 && G.ph[n.sp] > 0 && --G.ph[n.sp] === 0) G.sp = Math.min(1, G.sp + .25);
}
/* The window is measured in real time, so practice speed doesn't make it wider or narrower. */
const win = () => winS() * app.G.rate;
function find(t, ok) { const G = app.G, w = win(); for (let i = G.cur; i < G.notes.length && G.notes[i].t <= t + w; i++) if (!G.notes[i].st && G.notes[i].t >= t - w && ok(G.notes[i])) return i; return -1; }
function strum(t) {
  const G = app.G, i = find(t, n => fits(n, app.held));
  if (i >= 0) return hit(i, t); if (t - G.lastHopo < .08) return;
  if (G.pend) wrong(); G.pend = t || 1e-6;                  // frets may land a moment after the strum: wait before calling it a miss
}
function wrong() { if (app.now > 0) clackNow(); breakStreak(); }
function fretsChanged(t, pressed, need) {
  const G = app.G; if (G.sus && !fits(G.sus, app.held)) { G.sus.held = false; G.sus = null; }
  if (G.pend) { const i = find(t, n => fits(n, app.held)); if (i >= 0) return hit(i, t); }
  if (need) { const n = G.notes[G.cur]; if (n && Math.abs(n.t - t) <= win() && fits(n, app.held) && (n.tap || n.hopo && G.streak > 0)) { hit(G.cur, t); G.lastHopo = t; } }
  else if (pressed) { tapHit(t, pressed, app.held); G.lastHopo = t; }
}
/* Touch and no-strum play: pressing the lane plays the note. */
function tapHit(t, bit, h) { const i = find(t, n => (n.m & bit || !n.m) && (h & n.m) === n.m); if (i >= 0) hit(i, t); else if (find(t, n => n.m & bit) < 0 && app.now > 0) wrong(); }
/* Drums: every pad and the pedal is a note of its own. So a snare and a kick on the same beat can land in either order, and hitting a later note
   never writes off an earlier one: that one is only missed when its time runs out. */
function padHit(t, b) { const i = find(t, n => n.m === b); if (i >= 0) hit(i, t); else if (app.now > 0) wrong(); }
export function star() { const G = app.G; if (G && !G.spOn && G.sp >= .5) G.spOn = true; }

function update(t, dt) {
  const G = app.G;
  if (G.mode !== 'play') {
    if (G.mode === 'prev') { while (G.cur < G.notes.length && G.notes[G.cur].t <= t) { const n = G.notes[G.cur++]; n.st = 1; n.held = true; G.sus = n.len ? n : null; for (let f = 0; f < 5; f++) if (n.m >> f & 1 || !n.m) app.fx[f] = performance.now(); } if (G.sus && t > G.sus.t + G.sus.len) G.sus = null; }
    if (t > G.end) hooks.stopStudio(); return;
  }
  // After a hitch, presses made during it may still be waiting to be read. Hold off calling anything missed for a
  // tenth of a second (counting frames is no good: two can be drawn back to back), or about half a second if it stays slow.
  if (dt > .05 && G.held < .4) G.hold = .1; else G.hold -= dt; G.held = G.hold > 0 ? G.held + dt : 0;
  const w = win(); while (G.hold <= 0 && G.cur < G.notes.length) { const n = G.notes[G.cur]; if (n.st) { G.cur++; continue; } if (n.t < t - w) { miss(n); G.cur++; } else break; }
  if (G.pend && t - G.pend > .06) { G.pend = 0; wrong(); }
  if (G.sus) { const n = G.sus, e = Math.min(t, n.t + n.len); if (e - n.t > n.paid) { G.score += Math.round((e - n.t - n.paid) * 60 * mult()); n.paid = e - n.t; } if (t >= n.t + n.len) G.sus = null; }
  if (G.spOn) { G.sp -= dt / 15; if (G.sp <= 0) { G.sp = 0; G.spOn = false; } }
  if (t > G.end) { stopSong(); app.state = 'end'; stayAwake(false); hooks.finish(G); }
}

/* ---------- bindings ---------- */
export const DEFB = {
  g0: [{ k: 'F1' }, { k: 'KeyA' }, { k: 'Digit1' }, { b: 0 }], g1: [{ k: 'F2' }, { k: 'KeyS' }, { k: 'Digit2' }, { b: 1 }], g2: [{ k: 'F3' }, { k: 'KeyD' }, { k: 'Digit3' }, { b: 3 }],
  g3: [{ k: 'F4' }, { k: 'KeyF' }, { k: 'Digit4' }, { b: 2 }], g4: [{ k: 'F5' }, { k: 'KeyG' }, { k: 'Digit5' }, { b: 4 }],
  up: [{ k: 'Enter' }, { k: 'NumpadEnter' }, { k: 'ArrowUp' }, { b: 12 }], down: [{ k: 'Space' }, { k: 'ArrowDown' }, { b: 13 }], star: [{ k: 'ShiftRight' }, { k: 'ShiftLeft' }, { b: 8 }], pause: [{ k: 'Escape' }, { b: 9 }],
};
let bind = S.bind || DEFB;
/* A guitar mapped before the keys changed keeps its buttons and gains the new keys, except any key it already uses for something else:
   a guitar that acts as a keyboard may strum with a letter. Space is the exception, because it used to be star power on every keyboard. */
if (S.bind) for (const a in DEFB) for (const x of DEFB[a]) if (x.k && !Object.keys(bind).some(o => bind[o].some(y => y.k === x.k) && !(o === 'star' && x.k === 'Space'))) (bind[a] || (bind[a] = [])).push(x);
/* The key for each fret, and for the kick drum, painted on the road for keyboard players. */
const nameKeys = () => { const s = [...bind.down, ...bind.up].map(x => x.k); app.kick = ['Space', 'Enter'].find(k => s.includes(k)) || 'Kick'; app.keys = [0, 1, 2, 3, 4].map(f => { const l = bind['g' + f].filter(x => x.k); return ((l.find(x => /^F\d$/.test(x.k)) || l[0] || {}).k || '').replace(/^(Key|Digit)/, ''); }).map(k => k.length < 3 ? k : ''); }; nameKeys();
export function setBind(b) { S.bind = b; bind = b || DEFB; padWas = {}; nameKeys(); save(); }

/* ---------- input ----------
   Every press carries the time it really happened (its own timestamp), not the time this code got round to it. */
const when = ts => { const n = performance.now(), d = n - ts; return d >= 0 && d < 400 ? ts : n; };
export const lit = { mask: 0, on: null };                   // live fret display for the settings screen
function act(a, on, ms, key) {
  if (lit.on) { const b = { up: 32, down: 32, star: 64, pause: 128 }[a] || 1 << a[1]; lit.mask = on ? lit.mask | b : lit.mask & ~b; lit.on(lit.mask); }
  if (hooks.calTap) { if (on) hooks.calTap(ms); return; }
  if (hooks.tapGot) { if (on) hooks.tapGot(ms); return; }
  if (app.state !== 'play') { if (on && a === 'pause' && app.state === 'pause') resume(); return; }
  sync(); if (app.G.mode !== 'play') { if (on && a === 'pause') pause(); else if (app.G.mode === 'rec') hooks.recKey(a, on, songAt(ms)); return; }
  if (app.G.drums && a !== 'star' && a !== 'pause') {
    // Strumming is the kick pedal. Keys go by position. Buttons on a controller go by colour, so a drum kit's red pad plays the red lane.
    const b = a[0] === 'g' ? 1 << (key ? a[1] : KIT.indexOf(+a[1])) : 16; app.held = on ? app.held | b : app.held & ~b; if (on) padHit(judge(ms), b); return;
  }
  actPlay(a, on, judge(ms), key ? S.keystrum : S.strum);
}
/* need: must this player strum? Guitars and keyboards do unless told otherwise, each with its own setting. With it off the frets
   play the notes themselves, and a strum is welcome but never punished. */
function actPlay(a, on, t, need) {
  if (a[0] === 'g') { const b = 1 << a[1], o = app.held; app.held = on ? o | b : o & ~b; if (app.held !== o) fretsChanged(t, on ? b : 0, need); }
  else if (on) { if (a === 'star') star(); else if (a === 'pause') pause(); else if (need) strum(t); else if (t - app.G.lastHopo > .08) { const i = find(t, n => fits(n, app.held)); if (i >= 0) hit(i, t); } }
}
const downKeys = new Set(), who = f => { for (const a in bind) if (bind[a].some(f)) return a; }, typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
addEventListener('keydown', e => {
  // F1 to F5 are frets, and their neighbours get hit by accident. Browsers use them all: F6 moves the keyboard out of the page, after which F5
  // would reload it, and F7 opens a question. Only the main menu leaves them alone. F11 (full screen) and F12 always work.
  if (/^F([1-9]|10)$/.test(e.code) && !e.altKey && !e.ctrlKey && !e.metaKey && (app.state !== 'menu' || lit.on || hooks.mapGot)) e.preventDefault();
  if (hooks.mapGot) { e.preventDefault(); if (!e.repeat) hooks.mapGot({ k: e.code || e.key }); return; }
  const c = e.code || e.key, a = who(x => x.k === c); if (!a || typing(e) || (app.state !== 'play' && !hooks.calTap && !hooks.tapGot && a !== 'pause' && !lit.on)) return;
  if (app.state === 'play' || hooks.calTap || hooks.tapGot) e.preventDefault(); if (downKeys.has(c)) return; downKeys.add(c); act(a, true, when(e.timeStamp), true);
});
addEventListener('keyup', e => { const c = e.code || e.key; if (!downKeys.delete(c)) return; const a = who(x => x.k === c); if (a) act(a, false, when(e.timeStamp), true); });

let padWas = {}, rest = null; export const restPad = () => { rest = null; };
const axOn = (x, v) => x.d ? Math.abs(v - x.v) < .15 : x.v > 0 ? v > .5 : v < -.5;
/* Guitars have no press events in a browser, so ask every 4 ms, four times as often as the screen redraws.
   The pad's own timestamp, where the browser gives one, says when its state last changed. */
function poll() {
  let ps; try { ps = navigator.getGamepads ? navigator.getGamepads() : []; } catch { return; }
  for (const p of ps) {
    if (!p || !p.connected) continue; const n = performance.now(), ms = p.timestamp > 0 && n - p.timestamp >= 0 && n - p.timestamp < 12 ? p.timestamp : n;
    if (hooks.mapGot) {
      if (!rest || rest.i !== p.index) { rest = { i: p.index, b: p.buttons.map(b => b.pressed), a: [...p.axes] }; continue; }
      const b = p.buttons.findIndex((x, i) => x.pressed && !rest.b[i]); if (b >= 0) { rest.b[b] = true; hooks.mapGot({ b }); return; }
      rest.b = rest.b.map((v, i) => v && p.buttons[i].pressed);
      const a = p.axes.findIndex((v, i) => Math.abs(v - rest.a[i]) > .5); if (a >= 0 && !rest.busy) { rest.busy = true; const v = p.axes[a]; hooks.mapGot(Math.abs(rest.a[a]) > 1.01 ? { a, v, d: 1 } : { a, v: Math.sign(v - rest.a[a]) }); return; } if (a < 0) rest.busy = false; continue;
    }
    for (const a in bind) { let on = false; for (const x of bind[a]) if (x.b != null ? p.buttons[x.b] && p.buttons[x.b].pressed : x.a != null && axOn(x, p.axes[x.a] || 0)) { on = true; break; } const k = p.index + a; if (on !== !!padWas[k]) { padWas[k] = on; act(a, on, ms); } }
  }
}
setInterval(poll, 4);
addEventListener('gamepadconnected', () => hooks.padSeen()); addEventListener('gamepaddisconnected', () => { hooks.padSeen(); pause(); });

const touches = new Map(), cv = $('cv');
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); if (app.state !== 'play') return; sync(); const l = laneAt(e.clientX, e.clientY); if (l < 0) return; const b = 1 << l, ms = when(e.timeStamp);
  touches.set(e.pointerId, b); app.touchHeld |= b; if (app.G.mode === 'rec') hooks.recDown('p' + e.pointerId, b, songAt(ms)); else if (app.G.drums) padHit(judge(ms), b); else if (app.G.mode === 'play') tapHit(judge(ms), b, app.touchHeld | app.held);
});
const lift = e => {
  const b = touches.get(e.pointerId), G = app.G; if (!b) return; touches.delete(e.pointerId); app.touchHeld = 0; touches.forEach(x => app.touchHeld |= x);
  if (app.state === 'play' && G.mode === 'rec') { sync(); hooks.recUp('p' + e.pointerId, songAt(when(e.timeStamp))); } else if (G && G.mode === 'play' && G.sus && G.sus.m & b) { G.sus.held = false; G.sus = null; }
};
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
for (const t of ['touchstart', 'touchmove']) cv.addEventListener(t, e => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); hooks.hidden(); } else if (app.state === 'play') stayAwake(true); });

/* ---------- frames ----------
   What is drawn now is seen about one refresh later, so draw where the notes will be by then. */
let prev = 0, prevRaf = 0, step = 16.7, spWas = false;
export function frame(raf) {
  requestAnimationFrame(frame); const pn = performance.now(), dt = Math.min(.1, (pn - prev) / 1000), gap = raf - prevRaf; prev = pn; prevRaf = raf;
  if (gap > 3 && gap < 40) step += (gap - step) * .05;
  poll();
  if (app.state === 'play') {
    sync(); app.now = songAt(pn); update(app.G.mode === 'play' ? app.now - S.inp / 1000 : app.now, dt); if (app.G) pace(app.G, dt);
    const r = !!app.G && (app.G.sp >= .5 || app.G.spOn); if (r !== spWas) { spWas = r; $('spB').classList.toggle('on', r); }
  }
  if (app.state === 'play' && app.G) return draw(songAt((pn - raf < 50 && pn >= raf ? raf : pn) + step), pn, mult());
  if (app.state === 'menu' || app.state === 'studio' || app.state === 'tap') { app.G = null; app.now = pn / 1000; }
  if (app.state === 'end') return;
  draw(app.now, pn, mult());
}
export const refresh = () => Math.round(1000 / step);
