// Voice, effects and music through one AudioContext. Speech always wins: music drops under it and stops while we listen.
const V = globalThis.LW_V || "0";
const TUNES = ["music-macdonald", "music-twinkle", "music-row", "music-mary"];

export function createAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const out = ctx.createGain(), voice = ctx.createGain(), fx = ctx.createGain(), music = ctx.createGain(), limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10; limit.ratio.value = 6;
  voice.connect(out); fx.connect(out); music.connect(out); out.connect(limit); limit.connect(ctx.destination);
  fx.gain.value = .8; music.gain.value = 0;
  const meter = ctx.createAnalyser(), wave = new Float32Array(2048); meter.fftSize = 2048; out.connect(meter);
  const loud = () => { meter.getFloatTimeDomainData(wave); return +Math.sqrt(wave.reduce((a, x) => a + x * x, 0) / 2048).toFixed(4); };
  const cache = new Map(), failed = new Set();
  let live = [], tune = 0, node = null, wantMusic = true, talking = false, hushed = false, night = false, token = 0;

  function load(name) {
    if (cache.has(name)) { const p = cache.get(name); cache.delete(name); cache.set(name, p); return p; }
    const p = fetch("a/" + name + ".mp3?v=" + V).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((b) => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).catch(() => { failed.add(name); cache.delete(name); return null; });
    cache.set(name, p);
    if (cache.size > 90) cache.delete(cache.keys().next().value);
    return p;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function level() { const v = !wantMusic || hushed ? 0 : talking ? .10 : .34; music.gain.setTargetAtTime(v, ctx.currentTime, hushed ? .04 : .25); }
  async function start(name, bus) { const b = await load(name); if (!b) return 0; const n = ctx.createBufferSource(); n.buffer = b; n.connect(bus); n.start(); live.push(n); n.onended = () => (live = live.filter((x) => x !== n)); return b.duration; }

  async function musicLoop(my) {
    while (my === token) {
      const name = night ? "music-night" : TUNES[tune++ % TUNES.length], b = await load(name);
      if (my !== token) return;
      if (!b) { await sleep(4000); continue; }
      node = ctx.createBufferSource(); node.buffer = b; node.connect(music); node.start();
      await sleep(b.duration * 1000 + 1200);
    }
  }
  function restart() { token++; if (node) try { node.stop(); } catch (e) { /* done */ } node = null; if (wantMusic) musicLoop(token); level(); }

  return {
    ctx, failed,
    warm: (names) => names.forEach(load),
    wake() { if (ctx.state !== "running") ctx.resume().catch(() => {}); },
    // Timed by length rather than by onended, so a blocked speaker never freezes the game.
    async say(name) { talking = true; level(); const d = await start(name, voice); await sleep(d * 1000 + 90); talking = false; level(); },
    async fx(name) { return start(name, fx); },
    stop() { for (const n of live) try { n.stop(); } catch (e) { /* done */ } live = []; talking = false; level(); },
    hush(on) { if (on) this.stop(); hushed = on; level(); },
    music(on, sleepy = false) { if (on === wantMusic && sleepy === night && token) return; wantMusic = on; night = sleepy; restart(); },
    playing: () => ({ ctx: ctx.state, loud: loud(), failed: [...failed] }),
  };
}
