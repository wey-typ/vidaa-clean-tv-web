// Five Alight sounds, synthesised with Web Audio (no files to load). Browsers only allow sound after a key
// press or tap, so call unlock() from one; until then play() is silent.
let ctx = null, on = true;

export function setSound(v) { on = !!v; }
export const soundOn = () => on;

export function unlock() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    ensureBus();
  } catch (e) { ctx = null; }
}

function tone(freq, start, dur, { type = "sine", gain = 0.18, to = null } = {}) {
  const t0 = ctx.currentTime + start;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function noise(start, dur, gain = 0.12, from = 2400, to = 300) {
  const t0 = ctx.currentTime + start;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf;
  f.type = "bandpass"; f.Q.value = 1.2;
  f.frequency.setValueAtTime(from, t0); f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}

const NOTES = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568 };
const TEAM_PITCH = [NOTES.C5, NOTES.E5, NOTES.G5];

export function play(name, team = 0) {
  if (!on || !ctx || ctx.state !== "running") return;
  switch (name) {
    case "tick": tone(1800, 0, 0.03, { type: "triangle", gain: 0.05 }); break;
    case "turn": tone(NOTES.G5, 0, 0.25, { gain: 0.12 }); tone(NOTES.C6, 0.12, 0.35, { gain: 0.12 }); break;
    case "pick": tone(NOTES.E6, 0, 0.08, { type: "triangle", gain: 0.08 }); break;
    case "place": {
      const f = TEAM_PITCH[team] || NOTES.C5;
      tone(f, 0, 0.5, { type: "triangle", gain: 0.2 }); tone(f * 2, 0.01, 0.3, { gain: 0.06 }); break;
    }
    case "snuff": noise(0, 0.45, 0.16, 3000, 200); tone(400, 0, 0.35, { type: "sine", gain: 0.08, to: 120 }); break;
    case "swap": noise(0, 0.18, 0.08, 1500, 900); noise(0.12, 0.18, 0.08, 1800, 1000); break;
    case "line": [NOTES.C5, NOTES.E5, NOTES.G5, NOTES.C6].forEach((f, i) => tone(f, i * 0.09, 0.6, { type: "triangle", gain: 0.14 })); break;
    case "win":
      [NOTES.C5, NOTES.E5, NOTES.G5, NOTES.C6, NOTES.E6, NOTES.G6].forEach((f, i) => tone(f, i * 0.12, 0.9, { type: "triangle", gain: 0.14 }));
      tone(NOTES.C5 / 2, 0.6, 1.4, { gain: 0.12 }); break;
    case "join": tone(NOTES.A5, 0, 0.15, { gain: 0.08 }); tone(NOTES.E6, 0.08, 0.2, { gain: 0.08 }); break;
    case "nope": tone(220, 0, 0.18, { type: "square", gain: 0.04 }); break;
    case "move": tone(1320, 0, 0.04, { type: "triangle", gain: 0.05 }); break;
    case "click": tone(990, 0, 0.05, { type: "triangle", gain: 0.07 }); tone(1480, 0.03, 0.05, { type: "triangle", gain: 0.05 }); break;
    case "select": tone(NOTES.E6, 0, 0.09, { type: "triangle", gain: 0.08 }); tone(NOTES.A5 * 2, 0.06, 0.12, { type: "triangle", gain: 0.07 }); break;
    case "back": tone(NOTES.A5, 0, 0.08, { type: "triangle", gain: 0.07 }); tone(NOTES.E5, 0.06, 0.1, { type: "triangle", gain: 0.06 }); break;
  }
}

// ---------- background music ----------
// A slow, generated lantern-night tune: a soft chord pad, a low pulse and a music-box melody picked from a
// pentatonic scale, so it never loops exactly and never clashes. Kept quiet under the game sounds.
let musicOn = false, musicBus = null, musicTimer = null, nextBar = 0, barNo = 0;
const BPM = 70, BEAT = 60 / BPM, BAR = BEAT * 4;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// D, Bm, G, A (MIDI notes).
const CHORDS = [[50, 54, 57, 62], [47, 50, 54, 59], [43, 47, 50, 55], [45, 49, 52, 57]];
const SCALE = [74, 76, 78, 81, 83, 86, 88]; // D major pentatonic, upper octave

function padChord(notes, t0) {
  const f = ctx.createBiquadFilter();
  f.type = "lowpass"; f.frequency.value = 900;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(0.05, t0 + 1.2);
  g.gain.linearRampToValueAtTime(0.0001, t0 + BAR + 0.6);
  f.connect(g).connect(musicBus);
  for (const m of notes.slice(1)) for (const det of [-5, 5]) {
    const o = ctx.createOscillator();
    o.type = "triangle"; o.frequency.value = hz(m); o.detune.value = det;
    o.connect(f); o.start(t0); o.stop(t0 + BAR + 0.7);
  }
}
function note(freq, t0, dur, gain, type = "sine") {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(musicBus);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function scheduleBar(t0) {
  const chord = CHORDS[barNo % 4];
  padChord(chord, t0);
  note(hz(chord[0] - 12), t0, BEAT * 1.8, 0.09);
  note(hz(chord[0] - 12), t0 + BEAT * 2, BEAT * 1.6, 0.06);
  // Music box: eighth notes, about half of them played, leaning on chord tones.
  let last = 2;
  for (let k = 0; k < 8; k++) {
    if (Math.random() > (k % 2 ? 0.35 : 0.6)) continue;
    last = Math.max(0, Math.min(SCALE.length - 1, last + Math.floor(Math.random() * 5) - 2));
    const t = t0 + k * BEAT / 2;
    note(hz(SCALE[last]), t, 1.1, 0.05, "triangle");
    note(hz(SCALE[last] + 12), t, 0.5, 0.012);
  }
  barNo++;
}
function tickMusic() {
  if (!ctx || !musicOn) return;
  ensureBus();
  if (ctx.state !== "running") return;
  if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
  while (nextBar < ctx.currentTime + 1.5) { scheduleBar(nextBar); nextBar += BAR; }
}

// Turn the music on or off. It starts as soon as sound is allowed (after the first key press).
export function setMusic(v) {
  v = !!v;
  if (v === musicOn) return;
  musicOn = v;
  if (v) {
    if (!musicTimer) musicTimer = setInterval(tickMusic, 400);
  } else {
    clearInterval(musicTimer); musicTimer = null;
    if (musicBus) { const old = musicBus; old.gain.setTargetAtTime(0, ctx.currentTime, 0.3); setTimeout(() => old.disconnect(), 1500); musicBus = null; }
  }
}
// Called from unlock(): make the bus once the audio context exists.
function ensureBus() {
  if (ctx && !musicBus) { musicBus = ctx.createGain(); musicBus.gain.value = 0.9; musicBus.connect(ctx.destination); }
}
