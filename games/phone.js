// The Games app on a phone: join once, pick a game, and hold whichever controller goes with the game on the TV.
import { connect, randomId } from "../five/net.js?v=20270102";
import { GAMES, gameById } from "./catalog.js?v=20270102e";
import { createPort } from "./bridge.js?v=20270102e";
import { createPad } from "./pad.js?v=20270102f";
import { createUpdater } from "./update.js?v=20270102f";

const VERSION = new URL(import.meta.url).searchParams.get("v") || ""; // the tag in p.html; version.json must say the same
const $ = (id) => document.getElementById(id);
const CODE = /^[A-HJ-NP-Z]{4}$/, TV_GONE = 180000;
const store = {
  get: (k) => { try { return localStorage.getItem("gamesp." + k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem("gamesp." + k, v); } catch (e) { /* private mode */ } },
};
let id = store.get("id");
if (!id) { id = randomId(); store.set("id", id); }
let away = ""; // the site the TV went to from PKJ, where this phone can't follow
let conn = null, online = false, everIn = false, lostAt = 0, name = "", st = null;
let frame = null, port = null, attached = false, dropped = false, lock = null;

const hostNow = () => ({ me: !!st && (st.you === undefined || !!(st.host && st.host.k === st.you)), name: (st && st.host && st.host.name) || "", on: !!(st && st.host && st.host.on) });
const sendHub = (h) => !!conn && conn.send({ data: { hub: h } });

// ---------- the controller's frame ----------
function closeFrame() {
  if (port) port.end();
  if (frame) frame.remove();
  frame = port = null; attached = false; window.gamesHub = null;
  $("ask").classList.remove("on"); $("hand").classList.remove("on");
}
function openFrame(game, n) {
  closeFrame();
  port = createPort({
    me: { id, name }, host: hostNow(),
    send: (o) => !!conn && conn.send({ data: { n, d: o.data } }),
    isOpen: () => online, buffered: () => (conn ? conn.buffered() : 0),
    onAttach: () => { attached = true; dropped = !sendHub({ t: "ready", n }); }, // not sent: again once we are back
    onExit: leaveGame, onBack: leaveGame,
  });
  port.n = n;
  window.gamesHub = { port };
  frame = document.createElement("iframe");
  frame.allow = "autoplay; fullscreen; screen-wake-lock; vibrate";
  frame.src = game.phone + "&v=" + VERSION; // a new version brings new controllers with it
  $("frame").append(frame);
}

function onState(s) {
  away = "";
  s.people = s.people || [];
  const was = st && hostNow();
  st = s;
  const h = hostNow();
  if (was && !was.me && h.me && s.people.length > 1) toast("You're the host now");
  if (port) port.setHost(h);
  if (!h.me) $("hand").classList.remove("on");
  if (!s.game || !s.loaded) closeFrame();
  else if (!port || port.n !== s.n) openFrame(gameById(s.game), s.n);
  else if (dropped && attached) { dropped = false; sendHub({ t: "ready", n: s.n }); port.up(); } // same game, new connection
  render();
}

// Always asks, in the lobby too: one stray tap must not take everybody out.
function leaveGame() {
  if (!st || !st.game) return;
  if (hostNow().me && !st.loaded) { sendHub({ t: "menu", n: st.n }); return; } // still opening: nothing to lose
  $("ask").classList.add("on");
}
$("back").onclick = leaveGame;
$("no").onclick = () => $("ask").classList.remove("on");
$("yes").onclick = () => { $("ask").classList.remove("on"); if (st) sendHub({ t: "menu", n: st.n }); };

const pad = createPad(sendHub);

// ---------- the host ----------
let toastT = 0;
function toast(text) { $("toast").textContent = text; $("toast").classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("on"), 3500); }
function drawPeople() {
  $("people").replaceChildren(...st.people.filter((p) => p.k !== st.you).map((p) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "go plain"; b.textContent = p.name; b.dataset.k = p.k;
    b.onclick = () => { sendHub({ t: "host", k: p.k }); $("hand").classList.remove("on"); toast(p.name + " is the host now"); };
    return b;
  }));
  if (!$("people").children.length) $("hand").classList.remove("on");
}
$("pass").onclick = () => { if (!st) return; $("hand").classList.add("on"); drawPeople(); };
$("handno").onclick = () => $("hand").classList.remove("on");

// ---------- drawing ----------
$("games").append(...GAMES.map((g) => {
  const b = document.createElement("button"); b.className = "game wood"; b.type = "button"; b.dataset.game = g.id;
  b.innerHTML = `<i style="background-image:url(img/${g.id}.webp)"></i><div><b>${g.name}</b><span>${g.line}</span><span>${g.min} to ${g.max} players</span></div>`;
  b.onclick = () => st && sendHub({ t: "open", game: g.id, n: st.n });
  return b;
}));
function render() {
  document.body.dataset.v = !everIn || !st ? "join" : st.remote ? "remote" : !st.game ? "menu" : st.loaded ? "game" : "load";
  const h = hostNow(), others = st ? st.people.filter((p) => p.k !== st.you).length : 0;
  $("who").textContent = name;
  $("hostl").textContent = h.me ? (h.name ? "You're the host" : "") : h.name ? (h.on ? "Host: " + h.name : h.name + " left. Picking a new host…") : "";
  $("pass").hidden = !(h.me && others); $("back").hidden = !h.me;
  if (st && st.remote) pad.draw(st.remote, h.me, h.name);
  for (const b of $("games").children) b.disabled = !h.me;
  $("pick").textContent = h.me ? "Pick a game" : "Get ready to play";
  $("rule").textContent = !st || (h.me && !h.name) ? "" : h.me ? "You're the host: you pick the game for everybody." : h.name ? h.name + " is the host and picks the game." : "";
  $("askh").textContent = h.me ? "Change game for everyone?" : "Only the host can change the game"; $("yes").hidden = !h.me; $("no").textContent = h.me ? "Stay here" : "OK";
  if (st && $("hand").classList.contains("on")) drawPeople();
  $("note").textContent = (st && !st.game && st.note) || "";
  if (st && st.game) $("askp").textContent = !h.me ? "Ask " + (h.name || "the host") + "." : !st.playing ? "Everyone goes back to the Games menu."
    : gameById(st.game).keeps === "scores" ? "This round will be lost. Total scores stay." : "This game is saved, so you can come back to it.";
  if (st && st.game) $("loading").textContent = "Opening " + gameById(st.game).name + " on the TV…";
}
// ---------- on the phone's home screen ----------
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let askInstall = null;
function drawInstall() {
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  $("install").hidden = installed() || !(askInstall || ios);
  $("installb").hidden = !askInstall;
  $("installp").textContent = askInstall ? "It opens like an app and updates itself." : "Tap Share, then Add to Home Screen. It opens like an app and updates itself.";
}
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); askInstall = e; drawInstall(); });
addEventListener("appinstalled", () => { askInstall = null; $("install").hidden = true; });
$("installb").onclick = () => { if (askInstall) askInstall.prompt(); askInstall = null; drawInstall(); };
drawInstall();

const updater = createUpdater({
  current: VERSION, now: Date.now,
  latest: async () => (await (await fetch("version.json?t=" + Date.now(), { cache: "no-store" })).json()).v,
  // Never while a game is open or opening, and not under somebody's typing.
  canReload: () => ["menu", "join", "remote"].includes(document.body.dataset.v) && document.activeElement.tagName !== "INPUT" && !$("hand").classList.contains("on"),
  reload: async () => { try { await fetch(location.href, { cache: "reload" }); } catch (e) { /* reload anyway */ } location.reload(); },
  get: () => { try { return sessionStorage.getItem("games.tried"); } catch (e) { return ""; } },
  set: (x) => { try { sessionStorage.setItem("games.tried", x); } catch (e) { /* storage off */ } },
});

function offline(text) { $("off").textContent = text || ""; $("off").classList.toggle("on", !!text); }

// ---------- joining ----------
const params = new URLSearchParams(location.search);
const scanned = (params.get("c") || "").toUpperCase();
$("name").value = store.get("name") || "";
$("code").value = CODE.test(scanned) ? scanned : store.get("code") || "";
$("codel").hidden = CODE.test(scanned);

function stop(text) {
  if (conn) conn.close();
  conn = null; online = everIn = false; st = null; closeFrame(); offline("");
  try { sessionStorage.removeItem("games.in"); } catch (e) { /* storage off */ }
  $("err").textContent = text; $("codel").hidden = false; render();
}

function join(code) {
  if (conn) conn.close();
  offline(""); $("err").textContent = "Connecting…";
  conn = connect({
    code, role: "phone", id,
    onState: (s) => {
      if (s === "open") { online = true; lostAt = 0; offline(""); return; }
      if (port && !dropped) { dropped = true; port.down(); } // even in the first moments, before "open"
      online = false; lostAt = lostAt || Date.now();
      if (everIn) offline(away ? awayText() : "Reconnecting to the TV…");
    },
    onReady: () => { online = true; sendHub({ t: "hello", name }); },
    onMessage: (m) => {
      const d = m.type === "msg" && m.data;
      if (!d) return;
      if (d.hub && d.hub.t === "away") { away = String(d.hub.site || "a web page").slice(0, 60); offline(awayText()); return; }
      if (d.hub && d.hub.t === "state") {
        if (!everIn) { everIn = true; $("err").textContent = ""; store.set("code", code); try { sessionStorage.setItem("games.in", code); } catch (e) { /* storage off */ } }
        onState(d.hub);
      } else if (port && d.n === port.n) port.deliver({ type: "msg", from: "tv", data: d.d });
    },
    onRefused: (c) => {
      if (c === 4010) { stop("Games is open in another tab on this phone."); return false; }
      if (c === 4008) { stop("The Games room is full (12 phones)."); return false; }
      if (c === 4004) {
        if (everIn && away) { offline(awayText()); return true; }
        if (everIn && Date.now() - (lostAt || Date.now()) < TV_GONE) { offline("Waiting for the TV to come back…"); return true; }
        stop(everIn ? "The TV has closed PKJ." : "No TV with the code " + code + ". Open PKJ on the TV and check the letters."); return false;
      }
      return true;
    },
  });
}

const awayText = () => "The TV is on " + away + ". This phone can't control web pages. Open PKJ again to go on.";

async function keepAwake() {
  if (!conn || document.hidden || !navigator.wakeLock) return;
  try { lock = await navigator.wakeLock.request("screen"); } catch (e) { /* low battery: the screen may dim */ }
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  name = $("name").value.trim().slice(0, 10);
  const code = $("code").value.trim().toUpperCase();
  if (!name) { $("err").textContent = "Type your name."; $("name").focus(); return; }
  if (!CODE.test(code)) { $("codel").hidden = false; $("err").textContent = "Type the 4 letters shown on the TV."; $("code").focus(); return; }
  store.set("name", name); document.activeElement.blur();
  const root = document.documentElement;
  if (/Android/.test(navigator.userAgent) && root.requestFullscreen) root.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
  join(code); keepAwake();
};
document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (conn) conn.wake(); keepAwake(); updater.check(); } });
addEventListener("online", () => conn && conn.wake());

// Reloading this page mid-evening goes straight back in. So does opening the app from the home screen: the TV keeps its code.
let was = ""; try { was = sessionStorage.getItem("games.in") || ""; } catch (e) { /* storage off */ }
if (!was && installed()) was = store.get("code") || "";
if (CODE.test(was) && (!CODE.test(scanned) || scanned === was) && $("name").value) { name = $("name").value; join(was); }
render();
updater.check();
new MutationObserver(() => updater.apply()).observe(document.body, { attributeFilter: ["data-v"] }); // back at the menu: an update may be waiting
