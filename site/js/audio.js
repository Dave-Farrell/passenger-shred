// The audio clock and mixer. Everything in the game is timed from here, never from animation frames.
import { S, app } from './core.js';

export const au = { ctx: null, outLat: 0, rate: 1, from: 0, onInterrupt: null };
let band, gtr, stem, fx, t0 = 0, est = null, srcs = [], clack = null;

try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}

/** Create the context on the first tap, then make sure it is running. */
export function unlock() {
  if (!au.ctx) {
    const c = au.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    band = c.createGain(); gtr = c.createGain(); stem = c.createGain(); fx = c.createGain();
    stem.connect(gtr); for (const g of [band, gtr, fx]) g.connect(c.destination);
    clack = c.createBuffer(1, Math.round(c.sampleRate * .07), c.sampleRate);
    const d = clack.getChannelData(0); let lp = 0;
    for (let i = 0; i < d.length; i++) { lp += (Math.random() * 2 - 1 - lp) * .35; d[i] = lp * Math.exp(-i / d.length * 7); }
    volumes();
    c.onstatechange = () => { if (app.state === 'play' && c.state !== 'running' && au.onInterrupt) au.onInterrupt(); };
  }
  return au.ctx.resume();
}
export function volumes() {
  if (!au.ctx) return;
  band.gain.value = S.band; gtr.gain.value = S.gtr; fx.gain.value = S.fxv;
}

/* The audio clock ticks in coarse steps, so ease a high-resolution clock onto it. */
const latency = () => au.ctx.outputLatency || au.ctx.baseLatency || 0;
export function sync() {
  const o = au.ctx.currentTime - performance.now() / 1000;
  if (est === null || Math.abs(o - est) > .06) est = o; else est += (o - est) * .04;
  // The browser's output-delay figure settles over the first moments, so track it freely until the music starts.
  // After that, follow a real change of output (say, car Bluetooth connecting) but ignore small wobbles.
  const l = latency(); if (au.ctx.currentTime < t0 || Math.abs(l - au.outLat) > .03) au.outLat = l;
}
export const resync = () => { est = null; sync(); };
export const songAt = ms => (ms / 1000 + est - t0 - au.outLat - S.off / 1000) * au.rate + au.from;
export const judge = ms => songAt(ms) - S.inp / 1000;
/** Audio-clock time of an event, as heard. Used by the lag test. */
export const heardAt = ms => ms / 1000 + est - au.outLat;

export function stopSong() { for (const s of srcs) { try { s.stop(); } catch {} s.disconnect(); } srcs = []; }
export function playSong(buf, at, rate, lead) {
  stopSong(); volumes(); stem.gain.cancelScheduledValues(0); stem.gain.value = 1;
  au.from = at; au.rate = rate; au.outLat = latency(); t0 = au.ctx.currentTime + lead; resync();
  for (const [b, to] of [[buf.gtr, stem], [buf.band, band]]) {
    if (!b || at >= b.duration) continue;
    const n = au.ctx.createBufferSource(); n.buffer = b; n.playbackRate.value = rate; n.connect(to); n.start(t0, at); srcs.push(n);
  }
}
/** Drop the player's instrument out after a miss, bring it back on a hit. Does nothing for songs without a separate track for it. */
export const mute = on => stem.gain.setTargetAtTime(on ? 0 : 1, au.ctx.currentTime, .008);
export function clackNow() {
  if (!S.fxv) return;
  const n = au.ctx.createBufferSource(); n.buffer = clack; n.playbackRate.value = .8 + Math.random() * .5; n.connect(fx); n.start();
}
export const duration = b => Math.max(b.gtr ? b.gtr.duration : 0, b.band ? b.band.duration : 0);

/* ---------- decoding ----------
   A song can arrive as eight or more stems. Decoded audio is about 90 MB per stereo track for a four-minute song,
   so mix each stem into one of two buffers as soon as it is decoded and let the original go. */
let quiet = null;                                           // decodes songs that finish downloading before anyone has tapped the screen
const decoder = () => au.ctx || (quiet = quiet || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, 48000));
const decodeOne = data => new Promise((ok, no) => { const p = decoder().decodeAudioData(data.slice(0), ok, no); if (p && p.catch) p.catch(no); });
function mixInto(sum, b) {
  if (!sum) return b;
  if (b.length > sum.length || b.numberOfChannels > sum.numberOfChannels) {
    const n = new AudioBuffer({ numberOfChannels: Math.max(b.numberOfChannels, sum.numberOfChannels), length: Math.max(b.length, sum.length), sampleRate: sum.sampleRate });
    addTo(n, sum); sum = n;
  }
  addTo(sum, b); return sum;
}
function addTo(sum, b) {
  for (let c = 0; c < sum.numberOfChannels; c++) {
    const to = sum.getChannelData(c), from = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
    for (let i = 0; i < from.length; i++) to[i] += from[i];
  }
}
/** Which of a song's audio files are the player's own instrument. Older songs keep the bass in a file called rhythm. */
export function stems(names, part) {
  const like = r => names.filter(n => r.test(n)), own = like({ guitar: /^guitar/i, bass: /^bass/i, drums: /^drum/i }[part]); return own.length || part !== 'bass' ? own : like(/^rhythm/i);
}
/* gtr is the player's instrument, whichever that is, and band is everyone else. */
export async function decode(files, part = 'guitar') {
  const own = stems(files.map(f => f.name), part), o = { gtr: null, band: null, own: own.join('|') };
  for (const f of files) { const k = own.includes(f.name) ? 'gtr' : 'band'; o[k] = mixInto(o[k], await decodeOne(f.data)); }
  if (!o.band && !o.gtr) throw Error('no audio');
  return o;
}

/** Clicks for the lag test: returns the start time and a way to stop them. */
export function clicks(every, count) {
  resync(); au.outLat = latency();
  const c = au.ctx, start = t0 = c.currentTime + .8, nodes = [];
  for (let i = 0; i < count; i++) {
    const o = c.createOscillator(), e = c.createGain(), t = start + i * every;
    o.frequency.value = i % 4 ? 1100 : 1650; e.gain.setValueAtTime(.5, t); e.gain.exponentialRampToValueAtTime(.001, t + .05);
    o.connect(e).connect(c.destination); o.start(t); o.stop(t + .06); nodes.push(o);
  }
  return { start, stop() { for (const o of nodes) try { o.stop(); } catch {} } };
}
