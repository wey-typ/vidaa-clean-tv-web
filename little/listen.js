// Listens for one try at a word. Uses the browser's speech recognition; when that isn't there or can't connect,
// it listens for any voice at all. Always finishes by itself. Results: match / tried / quiet / denied / nomic.
import { judge } from "./match.js?v=1227134055";

const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
let srBroken = false;
export const canHearWords = () => !!SR() && !srBroken;

// Must be called straight from a tap: phones only open the microphone then.
export function listen({ word, ms = 6500, onText = () => {}, onLevel = () => {} }) {
  let stop = () => {};
  const promise = canHearWords() ? words().then((r) => (r.r === "broken" ? ((srBroken = true), loudness()) : r)) : loudness();
  return { promise, stop: () => stop() };

  function words() {
    return new Promise((resolve) => {
      let rec, finished = false, texts = [], noise = false, alive = false, timer = 0;
      const end = (r) => { if (finished) return; finished = true; clearTimeout(timer); try { rec.abort(); } catch (e) { /* gone */ } resolve({ r, text: texts[0] || "" }); };
      const verdict = () => { if (!alive && !texts.length) srBroken = true; const j = judge(word, texts); // never even opened the microphone: use loudness next time
        end(j === "quiet" && noise ? "tried" : j); };
      // The clock runs from the moment the microphone opens, so reading a permission question costs no listening time.
      const run = () => { clearTimeout(timer); timer = setTimeout(() => { try { rec.stop(); } catch (e) { /* gone */ } timer = setTimeout(verdict, 1200); }, ms); };
      timer = setTimeout(verdict, 25000);
      stop = () => end("quiet");
      try {
        rec = new (SR())(); rec.lang = "en-US"; rec.interimResults = true; rec.maxAlternatives = 5; rec.continuous = false;
        rec.onstart = run; rec.onaudiostart = () => { alive = true; };
        rec.onspeechstart = () => { alive = noise = true; onLevel(1); };
        rec.onresult = (e) => {
          const now = [];
          for (let i = 0; i < e.results.length; i++) for (let j = 0; j < e.results[i].length; j++) now.push(e.results[i][j].transcript);
          texts = [...new Set([...now, ...texts])]; if (now[0]) onText(now[0].trim());
          if (judge(word, now) === "match") { texts = now; end("match"); }
        };
        rec.onerror = (e) => { if (e.error === "not-allowed") end("denied"); else if (e.error === "audio-capture") end("nomic"); else if (["network", "service-not-allowed", "language-not-supported"].includes(e.error)) end("broken"); };
        rec.onend = () => verdict();
        rec.start();
      } catch (e) { end("broken"); }
    });
  }

  async function loudness() {
    let stream, ctx, halted = false; stop = () => (halted = true);
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true } }); }
    catch (e) { return { r: e && e.name === "NotFoundError" ? "nomic" : e && /NotAllowed|Security/.test(e.name) ? "denied" : "nomic", text: "" }; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 500))]);
      const an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize), t0 = Date.now(); let floor = .02, loud = 0, first = [];
      while (!halted && Date.now() - t0 < ms) {
        await new Promise((r) => setTimeout(r, 30)); an.getFloatTimeDomainData(buf);
        let v = 0; for (const x of buf) v += x * x; v = Math.sqrt(v / buf.length); onLevel(Math.min(1, v * 8));
        if (first.length < 6) { first.push(v); floor = Math.min(.05, Math.max(.006, Math.min(...first) * 1.5)); continue; }
        loud = v > floor * 2.8 ? loud + 1 : Math.max(0, loud - .34);
        if (loud >= 4) { await new Promise((r) => setTimeout(r, 500)); return { r: "tried", text: "" }; }
      }
      return { r: "quiet", text: "" };
    } finally { stream.getTracks().forEach((t) => t.stop()); if (ctx) ctx.close().catch(() => {}); }
  }
}
