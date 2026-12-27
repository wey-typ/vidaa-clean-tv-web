// The whole game state and its rules. No drawing, no sound: every action returns the new state and queues one cue for the TV to act out.
import { WORDS, CATS, byId, inCat } from "./words.js?v=1227134055";

// Pairs too alike to be fair for a 2-year-old to choose between.
const ALIKE = [["red", "pink"], ["red", "orange"], ["orange", "yellow"], ["orange", "brown"], ["brown", "red"], ["purple", "blue"], ["purple", "pink"], ["purple", "brown"],
  ["sun", "star"], ["chicken", "bird"], ["chicken", "duck"], ["tree", "flower"], ["four", "five"], ["three", "four"], ["ears", "eyes"]];
export const alike = (a, b) => ALIKE.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const LISTEN_MS = 36000; // longer than listen.js can take, permission question included

export function createGame({ now = Date.now, random = Math.random, minutes = 10 } = {}) {
  const s = { mode: "meet", cat: "animals", word: null, choices: [], pics: 2, phase: "idle", picked: null, heard: "", listening: false, ready: true,
    music: true, minutes, endsAt: null, tvmic: "off", seq: 0 };
  let cue = null, bag = [], listenUntil = 0;

  const pickOne = (list) => list[Math.floor(random() * list.length)];
  const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function play(kind, extra = {}) { s.seq++; s.ready = false; s.listening = false; cue = { kind, seq: s.seq, word: s.word, ...extra }; }
  function draw() { // a word from this topic; the whole topic comes round before any repeats
    bag = bag.filter((id) => byId[id].cat === s.cat && id !== s.word);
    if (!bag.length) bag = shuffle(inCat(s.cat).map((x) => x.id).filter((id) => id !== s.word));
    return bag.shift();
  }

  function meet(id) { s.word = id; s.cat = byId[id].cat; s.choices = []; s.phase = "show"; s.heard = ""; play("meet"); }
  function ask(id) { s.word = id; s.cat = byId[id].cat; s.choices = []; s.phase = "ask"; s.heard = ""; play("ask"); }
  function find() {
    s.word = draw(); s.heard = ""; s.picked = null; s.phase = "ask";
    const others = [];
    for (const x of shuffle(inCat(s.cat))) if (others.length < s.pics - 1 && x.id !== s.word && ![s.word, ...others].some((o) => alike(o, x.id))) others.push(x.id);
    s.choices = shuffle([s.word, ...others]); play("find");
  }
  function next() {
    if (s.mode === "find") return find();
    if (s.mode === "say") return ask(draw());
    const list = inCat(s.cat), i = list.findIndex((x) => x.id === s.word);
    meet(list[(i + 1) % list.length].id);
  }
  function said(result, text) {
    s.heard = String(text || "").slice(0, 40); s.phase = result === "match" ? "yes" : "ask"; play(result === "match" ? "said" : result === "tried" ? "tried" : "quiet");
  }
  function bye() { s.mode = "bye"; s.word = null; s.choices = []; s.phase = "idle"; s.endsAt = null; play("bye"); }

  const ACTS = {
    mode({ m }) { if (!["meet", "find", "say"].includes(m)) return; s.mode = m; s.choices = []; if (m === "find") find(); else if (m === "say") ask(s.word && byId[s.word].cat === s.cat ? s.word : draw()); else if (s.word) meet(s.word); },
    cat({ c }) {
      if (!CATS.some((x) => x.id === c)) return;
      const same = c === s.cat; s.cat = c;
      if (s.mode === "meet") { if (!same) { s.word = null; s.phase = "idle"; play("topic"); } } else next();
    },
    show({ w }) { if (!Object.hasOwn(byId, w)) return; if (s.mode === "say") ask(w); else { s.mode = "meet"; meet(w); } },
    next, prev() { if (s.mode !== "meet") return next(); const l = inCat(s.cat), i = l.findIndex((x) => x.id === s.word); meet(l[(Math.max(i, 0) + l.length - 1) % l.length].id); },
    again() { if (!s.word) return; if (s.mode === "find") { if (s.phase === "ask") play("find"); } else if (s.mode === "say") ask(s.word); else meet(s.word); },
    pick({ w }) {
      if (s.mode !== "find" || s.phase !== "ask" || !s.choices.includes(w)) return;
      s.picked = w;
      if (w === s.word) { s.phase = "yes"; play("found"); } else play("nudge", { other: w });
    },
    listen() { if (s.mode !== "say" || !s.word || !s.ready) return; s.listening = true; s.phase = "ask"; s.heard = ""; listenUntil = now() + LISTEN_MS; s.seq++; cue = { kind: "listen", seq: s.seq, word: s.word }; },
    heard({ r, text }) { if (s.listening && ["match", "tried", "quiet"].includes(r)) said(r, text); },
    cancel() { if (s.listening) { s.listening = false; s.seq++; cue = { kind: "hush", seq: s.seq, word: s.word }; } },
    said() { if (s.mode === "say" && s.word) said("match", ""); },
    pics({ n }) { if (n === 2 || n === 3) { s.pics = n; if (s.mode === "find") find(); } },
  };
  const QUIET = { // settings: they never start the clock or interrupt
    music({ on }) { s.music = !!on; },
    time({ min }) { if ([0, 5, 10, 15, 20].includes(min)) { s.minutes = min; if (s.endsAt || (started() && s.mode !== "bye")) s.endsAt = min ? now() + min * 60000 : null; } },
    more() { if (s.mode === "bye") { s.mode = "meet"; s.phase = "idle"; play("hello"); } s.endsAt = now() + 5 * 60000; },
    bye() { if (s.mode !== "bye") bye(); },
  };
  let begun = false;
  const started = () => begun;

  return {
    state: () => ({ ...s, choices: [...s.choices], left: s.endsAt ? Math.max(0, Math.ceil((s.endsAt - now()) / 60000)) : null }),
    takeCue() { const c = cue; cue = null; return c; },
    act(a) { // returns true when something may have changed
      if (!a || typeof a.t !== "string") return false;
      if (Object.hasOwn(QUIET, a.t)) { QUIET[a.t](a); return true; }
      if (!Object.hasOwn(ACTS, a.t) || s.mode === "bye") return false;
      if (!begun || (!s.endsAt && s.minutes)) { begun = true; if (s.minutes && !s.endsAt) s.endsAt = now() + s.minutes * 60000; }
      ACTS[a.t](a); return true;
    },
    greet() { if (!s.word && s.mode === "meet") play("hello"); },
    done(seq) { if (seq !== s.seq || s.ready) return false; s.ready = true; return true; },
    setTvMic(v) { s.tvmic = v; },
    tick() { // once a second: end the session between moments, never in the middle of one
      if (s.listening && now() > listenUntil) { said("quiet", ""); return true; }
      if (s.endsAt && now() >= s.endsAt && s.ready && !s.listening) { bye(); return true; }
      return false;
    },
  };
}
export { WORDS };
