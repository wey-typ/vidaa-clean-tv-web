// The TV: owns the game, acts out each cue with pictures and sound, and tells the phones what is on screen.
import { createGame } from "./game.js?v=1227134055";
import { byId, CATS, inCat } from "./words.js?v=1227134055";
import { picture, pip, scene, cloud } from "./art.js?v=1227134055";
import { createAudio } from "./audio.js?v=1227134055";
import { listen } from "./listen.js?v=1227134055";
import { connect, randomCode } from "../five/net.js";
import { qrSvg } from "../five/qr.js";

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search), TEST = q.has("test"), errors = [];
addEventListener("error", (e) => errors.push(e.message)); addEventListener("unhandledrejection", (e) => errors.push(String(e.reason)));
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private */ } } };
const game = createGame(), snd = createAudio(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- stage ---- */
function fit() { const k = Math.min(innerWidth / 1920, innerHeight / 1080); $("stage").style.transform = `scale(${k}) translate(-50%,-50%)`; }
addEventListener("resize", fit); fit();
$("scene").innerHTML = scene(); $("c1").innerHTML = $("c2").innerHTML = cloud(); $("pip").innerHTML = pip();
const COL = ["#F2583E", "#FFC72E", "#2C7BE5", "#3FA845", "#FF7DB3", "#8A4FCF"];
$("conf").innerHTML = Array.from({ length: 30 }, (_, i) => { const a = i / 30 * Math.PI * 2, r = 420 + (i * 97) % 420; return `<i style="background:${COL[i % 6]};border-radius:${i % 3 ? 9 : 50}px;--x:${Math.round(Math.cos(a) * r * 1.25)}px;--y:${Math.round(Math.sin(a) * r * .7 + 130)}px;--r:${200 + i * 37}deg;--d:${(i % 5) * .05}s"></i>`; }).join("");
const mood = (m) => ($("pip").className = "abs " + m);
const again = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
const TINT = { animals: ["#A9DB9A", "#8CCB5E", "#6DB548"], colours: ["#FBC4D3", "#F58FB0", "#E46D95"], numbers: ["#FBD98A", "#F7B733", "#E39A17"], food: ["#F9BBA5", "#F2795B", "#D95C40"],
  go: ["#A5D8F2", "#5AB4E5", "#3A97CB"], body: ["#D6C2F2", "#B08BE0", "#9068C6"], outside: ["#9ADFCF", "#4DBFA6", "#33A189"] };
const WORD = { animals: "#2E7A2B", colours: "#B52E62", numbers: "#9A5B00", food: "#B5381D", go: "#1B6A9C", body: "#6B3FAE", outside: "#0F7563" };
function tint(cat) { document.documentElement.style.setProperty("--word", WORD[cat]); TINT[cat].forEach((c, i) => document.documentElement.style.setProperty("--h" + (i + 1), c)); }

/* ---- cards ---- */
const cards = $("cards"); let shown = "";
const SIZE = { 1: [905, 732, 48], 2: [745, 604, 176], 3: [580, 474, 236] };
function put(ids) {
  const key = ids.join(); if (shown === key) { for (const c of cards.children) c.className = "card"; return; }
  shown = key; const [w, h, top] = SIZE[ids.length] || SIZE[1], gap = 50, x0 = (1920 - ids.length * w - (ids.length - 1) * gap) / 2;
  cards.innerHTML = ids.map((id, i) => `<div class="card" data-id="${id}" style="width:${w}px;height:${h}px;left:${x0 + i * (w + gap)}px;top:${top}px;--dx:${960 - (x0 + i * (w + gap) + w / 2)}px"><div>${picture(id)}</div></div>`).join("");
}
const card = (id) => cards.querySelector(`[data-id="${id}"]`);
const label = (t) => { const w = $("word"), c = byId[t]; w.firstChild.textContent = t; w.style.setProperty("--word", !c || !c.hex ? "" : ["yellow", "pink", "orange"].includes(t) ? "#3B3340" : c.hex); if (t) again(w, "in"); };
const ask = (t) => ($("ask").textContent = t);
function clear() { put([]); label(""); ask(""); $("ring").className = "abs"; }
const party = () => { again($("conf"), "go"); mood("hop"); snd.fx("cheer"); };
const oneOf = (...a) => a[Math.floor(Math.random() * a.length)];
const preload = (ids) => { for (const id of ids) { if (!byId[id].art) new Image().src = `i/${id}.webp?v=${window.LW_V}`; snd.warm(["n-" + id, ...(byId[id].snd ? ["x-" + id] : [])]); } };

/* ---- acting out a cue ---- */
let current = 0, ears = null;
async function perform(cue) {
  const my = (current = cue.seq), id = cue.word, x = id && byId[id];
  if (ears) { ears.stop(); ears = null; }
  snd.stop(); if (cue.kind !== "listen") snd.hush(false); $("ring").classList.remove("on");
  const live = () => my === current;
  const say = async (n) => { if (!live()) return; mood("talk"); await snd.say(n); if (live()) mood("sway"); };
  const noise = async (w) => { if (live() && w.snd) { again(card(w.id) || $("word"), "wig"); await sleep(1000 * Math.min(2.8, await snd.fx("x-" + w.id))); } };
  const rest = (ms) => (live() ? sleep(ms) : null);
  const s = game.state(); tint(s.cat); $("join").classList.remove("on"); document.body.classList.toggle("night", cue.kind === "bye"); document.body.classList.toggle("finding", s.mode === "find"); snd.music(s.music, cue.kind === "bye");

  switch (cue.kind) {
    case "hello": clear(); label("Hello!"); mood("hop"); snd.fx("cheer"); await rest(500); await say("hello"); break;
    case "topic": ask(""); put(inCat(s.cat).slice(0, 3).map((w) => w.id)); [...cards.children].forEach((c, i) => { c.style.animationDelay = i * .12 + "s"; again(c, "in"); }); label(CATS.find((c) => c.id === s.cat).label); mood("sway"); snd.fx("pop"); await rest(700); break;
    case "meet": {
      ask(""); label(""); put([id]); again(card(id), "in"); snd.fx("pop");
      if (x.n) {
        const box = card(id), items = [...box.querySelectorAll(".cnt")]; box.classList.add("wait"); await rest(500); await say("count");
        for (let i = 0; i < items.length && live(); i++) { items[i].classList.add("on"); snd.fx("pop"); await say("n-" + ["one", "two", "three", "four", "five"][i]); await rest(160); }
        if (live()) { label(x.label); box.classList.remove("wait"); again(box, "wig"); } await say("m-" + id); break;
      }
      await rest(420); if (live()) label(x.label); await say("m-" + id); await noise(x);
      if (live()) { again(card(id), "wig"); await say("n-" + id); } break;
    }
    case "find": ask(`Where's ${x.the}?`); label(""); put(s.choices); [...cards.children].forEach((c, i) => { c.style.animationDelay = i * .15 + "s"; again(c, "in"); }); snd.fx("pop"); await rest(650); await say("f-" + id); break;
    case "nudge": again(card(cue.other), "wig"); snd.fx("soft"); await rest(250); await say("t-" + cue.other); await rest(250); if (live()) again(card(id), "wig"); await say("f-" + id); break;
    case "found": for (const c of cards.children) { c.style.animationDelay = ""; c.className = "card " + (c.dataset.id === id ? "win" : "gone"); } ask(""); label(x.label); party(); await rest(350); await say("found"); if (x.snd && live()) await sleep(1000 * Math.min(2.4, await snd.fx("x-" + id))); await say("n-" + id); break;
    case "ask": ask(""); put([id]); again(card(id), "in"); label(x.label); snd.fx("pop"); await rest(500); await say("s-" + id); break;
    case "listen": snd.hush(true); mood("ear"); $("ring").classList.add("on"); if (s.tvmic === "on" && cue.by === "tv") tvListen(id); return;
    case "hush": mood("sway"); break;
    case "said": party(); again(card(id), "wig"); await rest(300); await say(oneOf("said1", "said2", "yay1", "yay3")); await noise(x); await say("n-" + id); break;
    case "tried": snd.fx("sparkle"); mood("hop"); await rest(300); await say(oneOf("try1", "try2")); again(card(id), "wig"); await say("n-" + id); break;
    case "quiet": await say("quiet"); if (live()) again(card(id), "wig"); await say("n-" + id); break;
    case "bye": clear(); ask("Bye bye!"); mood("sway"); await rest(400); await say("bye"); setTimeout(() => { if (live()) snd.music(false, true); }, 75000); break;
  }
  if (!live()) return;
  if (game.done(cue.seq)) share();
  if (cue.kind === "found") { await sleep(1500); if (live()) act({ t: "next" }); }
}
async function tvListen(id) { const e = (ears = listen({ word: id })); const r = await e.promise; if (ears !== e) return; ears = null; act({ t: "heard", r: ["match", "tried"].includes(r.r) ? r.r : "quiet", text: r.text }); }

/* The TV's own microphone, if it has one. The TV may ask for permission, which takes a press of OK on the remote. */
async function tryTvMic() {
  if (["asking", "on"].includes(game.state().tvmic)) return;
  const set = (v) => { game.setTvMic(v); share(); }; set("asking"); note("Microphone: press OK on the TV remote to allow");
  const ask = navigator.mediaDevices ? navigator.mediaDevices.getUserMedia({ audio: true }).then((st) => { st.getTracks().forEach((t) => t.stop()); return "on"; }, () => "failed") : "failed";
  const r = await Promise.race([ask, sleep(25000).then(() => "failed")]); note(""); set(r);
}
// Nobody here for two minutes: no nursery tunes to an empty room. A phone joining brings the music back.
let alone = setTimeout(quietRoom, 120000);
function quietRoom() { if (!phones.size && !game.state().listening) snd.music(false); }
function note(t) { $("note").textContent = t; $("note").classList.toggle("on", !!t); }

function act(a, from) {
  if (!game.act(a)) return;
  const st = game.state(); snd.music(st.music, st.mode === "bye");
  flush(a.by); share();
}
function flush(by) {
  const c = game.takeCue(); if (!c) return;
  c.by = by; perform(c).catch((e) => { errors.push(String(e)); if (game.done(c.seq)) share(); });
  const s = game.state(); preload([...s.choices, ...(s.word ? [s.word] : [])]);
}

/* ---- phones ---- */
const phones = new Set(); let net, code, busy = 0, greeted = false, lonely = 0;
const share = () => net && net.send({ to: "*", data: { t: "st", s: game.state() } });
function open(c) {
  code = c; if (!q.get("room")) store.set("little.room", c);
  const url = new URL("p.html?c=" + c, location.href).href;
  $("qr").innerHTML = qrSvg(url, 456) + `<b>${c}</b>`; $("small").innerHTML = qrSvg(url, 160) + c;
  net = connect({ code: c, role: "tv", id: "tv", onReady: () => { busy = 0; share(); }, onMessage,
    onRefused: (r) => { if (r === 4009 && ++busy > 6 && !q.get("room")) { busy = 0; setTimeout(() => { net.close(); open(randomCode()); }, 0); return false; } return true; } });
}
function present() {
  const on = phones.size > 0, fresh = !game.state().word && game.state().mode === "meet";
  $("join").classList.toggle("on", !on && fresh && !greeted); $("small").classList.toggle("on", !on && (greeted || !fresh));
}
function onMessage(m) {
  if (m.type === "leave") { phones.delete(m.from); lonely = Date.now(); clearTimeout(alone); if (!phones.size) alone = setTimeout(quietRoom, 120000); if (!phones.size && game.state().listening) act({ t: "cancel" }); present(); return; }
  if (m.type === "msg" && m.data && m.data.t === "probe") return TEST && probe(m);
  if (m.type !== "msg" || !m.data || m.data.t === "ping") return;
  if (!phones.has(m.from)) { // any word from a phone counts as being here: a reconnect can deliver its old "leave" late
    phones.add(m.from); clearTimeout(alone); snd.wake(); if (game.state().mode !== "bye") snd.music(game.state().music);
    if (!greeted) { greeted = true; game.greet(); flush(); } present();
  }
  if (m.data.t === "hi") return share();
  if (m.data.t === "tvmic") return tryTvMic();
  act(m.data, m.from);
}
setInterval(() => { if (game.tick()) flush(); if ($("small").classList.contains("on") && Date.now() - lonely > 600000 && !phones.size) { greeted = false; clear(); location.reload(); } }, 1000);
setInterval(share, 20000);

/* ---- TV remote, for when the phone is out of reach ---- */
const KEYS = { 37: { t: "prev" }, 39: { t: "next" }, 13: { t: "again" } };
addEventListener("keydown", (e) => {
  snd.wake(); const k = e.keyCode;
  if ([8, 461, 10009].includes(k)) { e.preventDefault(); location.href = "../"; return; }
  if (KEYS[k] && greeted) { e.preventDefault(); act(KEYS[k]); }
});
addEventListener("pointerdown", () => snd.wake());

/* ---- test hook, only with ?test ---- */
let frames = [], last = 0; if (TEST) requestAnimationFrame(function f(t) { if (last) { frames.push(t - last); if (frames.length > 180) frames.shift(); } last = t; requestAnimationFrame(f); });
function probe(m) {
  const sorted = [...frames].sort((a, b) => a - b), sum = frames.reduce((a, b) => a + b, 0);
  net.send({ to: m.from, data: { t: "probe", id: m.data.id, v: window.LW_V, fps: +(1000 * frames.length / sum).toFixed(1), p95: +(sorted[Math.floor(sorted.length * .95)] || 0).toFixed(0), ...snd.playing(), errors, s: game.state(),
    pics: [...cards.querySelectorAll("img")].map((i) => i.naturalWidth), size: [innerWidth, innerHeight], font: document.fonts.check("40px Fredoka"), join: $("join").classList.contains("on") } });
}

const saved = store.get("little.room"), want = (q.get("room") || saved || "").toUpperCase();
snd.warm(["hello", "pop", "cheer", "sparkle", "soft", "found", "try1", "try2", "said1", "said2", "yay1", "yay3", "quiet", "count"]);
mood("sway"); tint("animals"); present(); open(/^[A-HJ-NP-Z]{4}$/.test(want) ? want : randomCode());
snd.music(true);
