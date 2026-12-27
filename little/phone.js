// The phone: draws the TV's latest state and sends what was tapped. It keeps no game state of its own.
import { CATS, byId, inCat } from "./words.js?v=1227134055";
import { picture, pipHead } from "./art.js?v=1227134055";
import { listen, canHearWords } from "./listen.js?v=1227134055";
import { connect, randomId } from "../five/net.js";

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
document.querySelectorAll(".p").forEach((e) => (e.innerHTML = pipHead()));
const id = store.get("little.id") || randomId(); store.set("little.id", id);
let net = null, st = null, ears = null, heardNow = "", problem = "", useTv = false, drawn = "", heardFrom = 0, lock = null;
const view = (v) => (document.body.dataset.v = v), buzz = (n) => navigator.vibrate && navigator.vibrate(n);
const send = (d) => net && net.send({ data: d });
const tap = (d) => { buzz(10); stopEars(); problem = ""; send(d); };

/* ---- connecting ---- */
function join(code) {
  code = code.toUpperCase().replace(/[^A-Z]/g, "");
  if (!/^[A-HJ-NP-Z]{4}$/.test(code)) { $("jp").textContent = "The code is 4 letters, shown under the square on the TV."; return; }
  store.set("little.code", code); $("code").value = code; if (net) net.close(); st = null; $("jt").textContent = "Finding the TV…"; $("jp").textContent = "This takes a moment.";
  net = connect({ code, role: "phone", id, onReady: () => { send({ t: "hi" }); awake(); }, onMessage: (m) => { heardFrom = Date.now(); if (m.data && m.data.t === "st") { st = m.data.s; $("off").classList.remove("on"); draw(); } },
    onState: (s) => { if (s === "waiting" && st) $("off").classList.add("on"); },
    onRefused: (c) => { if (c === 4010) { net = null; st = null; view("join"); $("jt").textContent = "Opened somewhere else"; $("jp").textContent = "This phone has the game open in another tab."; return false; }
      if (!st) { $("jt").textContent = "Can't find that TV"; $("jp").textContent = "Check that Little World is open on the TV and the 4 letters match. I'll keep trying."; } return true; } });
}
$("jf").onsubmit = (e) => { e.preventDefault(); join($("code").value); }; $("go").onclick = () => join($("code").value);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { if (net) { net.wake(); send({ t: "hi" }); } awake(); } else stopEars(true); });
setInterval(() => { if (net && document.visibilityState === "visible") { send({ t: "hi" }); if (st && Date.now() - heardFrom > 15000) $("off").classList.add("on"); } }, 6000);
async function awake() { if (lock || !navigator.wakeLock) return; try { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => (lock = null)); } catch (e) { /* needs a tap first */ } }
addEventListener("pointerdown", awake);

/* ---- drawing ---- */
$("cats").innerHTML = CATS.map((c) => `<button data-c="${c.id}" style="--c:${c.tint}">${c.label}</button>`).join("");
const tile = (w, cls = "", off = false) => `<button class="w ${cls}" data-w="${w}" ${off ? "disabled" : ""}><span>${picture(w, true)}</span>${byId[w].label}</button>`;
const esc = (t) => t.replace(/[<>&"]/g, "");
const MIC = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="8.5" y="2" width="7" height="12" rx="3.5" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>`;
function draw() {
  if (!st) return; if (st.mode === "bye") { stopEars(true); view("bye"); return; } view("play"); document.body.dataset.m = st.mode;
  if (useTv && st.tvmic === "failed") { useTv = false; }
  $("left").textContent = st.left === null ? (st.minutes ? st.minutes + " min" : "No limit") : st.left + " min left";
  document.querySelectorAll("#tabs button").forEach((b) => { b.classList.toggle("on", b.dataset.m === st.mode); b.setAttribute("aria-current", b.dataset.m === st.mode); });
  document.querySelectorAll("#cats button").forEach((b) => { const on = b.dataset.c === st.cat; if (on && !b.classList.contains("on")) b.scrollIntoView({ inline: "center", block: "nearest" }); b.classList.toggle("on", on); });
  $("again").disabled = !st.word || (st.mode === "find" && st.phase !== "ask"); $("next").disabled = st.listening;
  const key = st.mode + st.cat + (st.mode === "meet" ? "" : st.word + st.choices.join()), main = $("main");
  if (st.mode === "meet") {
    if (key !== drawn) main.innerHTML = `<div class="grid">${inCat(st.cat).map((x) => tile(x.id)).join("")}</div>`;
    main.querySelectorAll(".w").forEach((b) => b.classList.toggle("on", b.dataset.w === st.word));
  } else if (st.mode === "find") {
    if (key !== drawn) main.innerHTML = `<h2>Where's ${byId[st.word].the}?</h2><p class="hint"></p><div class="pair" style="--n:${st.choices.length}">${st.choices.map((w) => tile(w)).join("")}</div>`;
    main.querySelector(".hint").textContent = st.phase === "yes" ? "Found it! Another one is coming." : st.picked && st.picked !== st.word ? "Keep looking. Tap the next picture they point at." : "Let them point at the TV, then tap that picture.";
    main.querySelectorAll(".w").forEach((b) => { b.disabled = st.phase === "yes"; b.classList.toggle("yes", st.phase === "yes" && b.dataset.w === st.word); });
  } else {
    if (key !== drawn) main.innerHTML = `<div class="say"><span>${picture(st.word, true)}</span><div><b>${byId[st.word].label}</b><i id="got"></i></div></div><button id="mic" aria-label="Listen">${MIC}</button><p class="hint" id="mh"></p><button class="act" id="did" style="width:100%"><svg viewBox="0 0 24 24" fill="none" stroke="#3FA845" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13l5 5L20 6"/></svg>Said it!</button>`;
    drawSay();
  }
  drawn = key; drawSettings();
}
function drawSay() {
  if (!$("mic") || !st) return; const on = !!ears || st.listening;
  $("mic").disabled = !on && !st.ready; $("mic").classList.toggle("on", on); $("mic").setAttribute("aria-label", on ? "Stop listening" : "Listen");
  $("got").textContent = heardNow && on ? "Hearing: " + esc(heardNow) : st.heard ? "Heard: " + esc(st.heard) : st.phase === "yes" ? "Hooray!" : "";
  $("mh").textContent = problem || (on ? (useTv ? "The TV is listening…" : "Listening… hold the phone near them.") : st.ready ? "Tap, then let them say it." : "Wait for the TV to finish talking.");
}
function drawSettings() {
  const now = { music: st.music ? "1" : "", time: String(st.minutes), pics: String(st.pics), mic: useTv ? "tv" : "phone" };
  document.querySelectorAll(".seg").forEach((g) => g.querySelectorAll("button").forEach((b) => { const on = b.dataset.x === now[g.dataset.k]; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }));
  $("micnote").textContent = useTv ? (st.tvmic === "on" ? "The TV's microphone is ready" : "Press OK on the TV remote to allow it") : st.tvmic === "failed" ? "The TV's microphone didn't answer. Using this phone." : "This phone's microphone";
}

/* ---- listening ---- */
function stopEars(tell) { if (!ears) return; const e = ears; ears = null; heardNow = ""; e.stop(); if (tell) send({ t: "cancel" }); drawSay(); }
async function hear() {
  if (ears) return stopEars(true);
  if (st.listening) return send({ t: "cancel" });
  if (!st.ready) return; problem = ""; heardNow = ""; buzz(15);
  if (useTv && st.tvmic === "on") return send({ t: "listen", by: "tv" });
  const e = (ears = listen({ word: st.word, onText: (t) => { heardNow = t; drawSay(); } })); send({ t: "listen" }); drawSay();
  const r = await e.promise; if (ears !== e) return; ears = null; heardNow = "";
  if (r.r === "denied" || r.r === "nomic") { problem = r.r === "denied" ? "The microphone is blocked. Allow it for this page in your browser's settings, or tap Said it!" : "No microphone found. Tap Said it! when they say the word."; send({ t: "cancel" }); }
  else { buzz(r.r === "match" ? [30, 50, 60] : 20); send({ t: "heard", r: r.r, text: r.text }); if (r.r === "tried" && !canHearWords()) problem = "This browser can't tell words apart, so any try counts."; }
  drawSay();
}

/* ---- taps ---- */
$("tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) tap({ t: "mode", m: b.dataset.m }); };
$("cats").onclick = (e) => { const b = e.target.closest("button"); if (b) tap({ t: "cat", c: b.dataset.c }); };
$("main").onclick = (e) => {
  if (e.target.closest("#mic")) return hear(); if (e.target.closest("#did")) return tap({ t: "said" });
  const b = e.target.closest(".w"); if (b && !b.disabled) tap(st.mode === "find" ? { t: "pick", w: b.dataset.w } : { t: "show", w: b.dataset.w });
};
$("again").onclick = () => tap({ t: "again" }); $("next").onclick = () => tap({ t: "next" }); $("more").onclick = () => tap({ t: "more" });
$("gear").onclick = $("left").onclick = () => { drawSettings(); $("set").showModal(); }; $("wide").onclick = () => $("set").close();
$("set").onclick = (e) => {
  if (e.target === $("set")) return $("set").close(); const b = e.target.closest(".seg button"); if (!b) return; const k = b.parentNode.dataset.k, x = b.dataset.x; buzz(8);
  if (k === "music") send({ t: "music", on: !!x }); if (k === "time") send({ t: "time", min: +x }); if (k === "pics") send({ t: "pics", n: +x });
  if (k === "mic") { useTv = x === "tv"; if (useTv && st.tvmic !== "on") { st.tvmic = "asking"; send({ t: "tvmic" }); } drawSettings(); }
};
$("bye").onclick = () => { $("set").close(); tap({ t: "bye" }); };

const first = q.get("c") || store.get("little.code"); if (first) join(first);
