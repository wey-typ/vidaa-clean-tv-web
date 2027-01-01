// The Games app on a phone: join once, pick a game, and hold whichever controller goes with the game on the TV.
import { connect, randomId } from "../five/net.js?v=20270102";
import { createPhoneMusic } from "../ytmusic/phone.js?v=20261227c";
import { GAMES, gameById } from "./catalog.js?v=20270102";
import { createPort } from "./bridge.js?v=20270102";

const $ = (id) => document.getElementById(id);
const CODE = /^[A-HJ-NP-Z]{4}$/, TV_GONE = 180000;
const store = {
  get: (k) => { try { return localStorage.getItem("gamesp." + k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem("gamesp." + k, v); } catch (e) { /* private mode */ } },
};
let id = store.get("id");
if (!id) { id = randomId(); store.set("id", id); }
let conn = null, online = false, everIn = false, lostAt = 0, name = "", st = null, music = null;
let frame = null, port = null, attached = false, dropped = false, lock = null;

const sendHub = (h) => !!conn && conn.send({ data: { hub: h } });

// ---------- the controller's frame ----------
function closeFrame() {
  if (port) port.end();
  if (frame) frame.remove();
  frame = port = null; attached = false; window.gamesHub = null;
  $("ask").classList.remove("on");
}
function openFrame(game, n) {
  closeFrame();
  port = createPort({
    me: { id, name },
    send: (o) => !!conn && conn.send({ data: { n, d: o.data } }),
    isOpen: () => online, buffered: () => (conn ? conn.buffered() : 0),
    onAttach: () => { attached = true; dropped = !sendHub({ t: "ready", n }); }, // not sent: again once we are back
    onExit: leaveGame, onBack: leaveGame,
  });
  port.n = n;
  window.gamesHub = { port };
  frame = document.createElement("iframe");
  frame.allow = "autoplay; fullscreen; screen-wake-lock; vibrate";
  frame.src = game.phone;
  $("frame").append(frame);
}

function onState(s) {
  st = s;
  if (!s.game || !s.loaded) closeFrame();
  else if (!port || port.n !== s.n) openFrame(gameById(s.game), s.n);
  else if (dropped && attached) { dropped = false; sendHub({ t: "ready", n: s.n }); port.up(); } // same game, new connection
  if (!s.playing) $("ask").classList.remove("on");
  render();
}

function leaveGame() {
  if (!st || !st.game) return;
  if (!st.playing) { sendHub({ t: "menu", n: st.n }); return; }
  $("askp").textContent = gameById(st.game).keeps === "scores" ? "This round will be lost. Total scores stay." : "This game is saved, so you can come back to it.";
  $("ask").classList.add("on");
}
$("back").onclick = leaveGame;
$("no").onclick = () => $("ask").classList.remove("on");
$("yes").onclick = () => { $("ask").classList.remove("on"); if (st) sendHub({ t: "menu", n: st.n }); };

// ---------- drawing ----------
$("games").append(...GAMES.map((g) => {
  const b = document.createElement("button"); b.className = "game wood"; b.type = "button"; b.dataset.game = g.id;
  b.innerHTML = `<i style="background-image:url(img/${g.id}.webp)"></i><div><b>${g.name}</b><span>${g.line}</span><span>${g.min} to ${g.max} players</span></div>`;
  b.onclick = () => st && sendHub({ t: "open", game: g.id, n: st.n });
  return b;
}));
function render() {
  document.body.dataset.v = !everIn || !st ? "join" : !st.game ? "menu" : st.loaded ? "game" : "load";
  $("who").textContent = name;
  $("note").textContent = (st && !st.game && st.note) || "";
  if (st && st.game) $("loading").textContent = "Opening " + gameById(st.game).name + " on the TV…";
}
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
      if (everIn) offline("Reconnecting to the TV…");
    },
    onReady: () => { online = true; sendHub({ t: "hello", name }); },
    onMessage: (m) => {
      const d = m.type === "msg" && m.data;
      if (!d) return;
      if (d.hub && d.hub.t === "state") {
        if (!everIn) { everIn = true; $("err").textContent = ""; store.set("code", code); try { sessionStorage.setItem("games.in", code); } catch (e) { /* storage off */ } }
        onState(d.hub);
      } else if (d.m) {
        if (!music) { music = createPhoneMusic({ send: (x) => conn && conn.send({ data: { m: x } }) }); $("bar").insertBefore(document.getElementById("ytmp-btn"), $("back")); }
        music.onState(d.m.st);
      } else if (port && d.n === port.n) port.deliver({ type: "msg", from: "tv", data: d.d });
    },
    onRefused: (c) => {
      if (c === 4010) { stop("Games is open in another tab on this phone."); return false; }
      if (c === 4008) { stop("The Games room is full (12 phones)."); return false; }
      if (c === 4004) {
        if (everIn && Date.now() - (lostAt || Date.now()) < TV_GONE) { offline("Waiting for the TV to come back…"); return true; }
        stop(everIn ? "The TV has closed Games." : "No Games room with the code " + code + ". Check the letters on the TV."); return false;
      }
      return true;
    },
  });
}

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
document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (conn) conn.wake(); keepAwake(); } });
addEventListener("online", () => conn && conn.wake());

// Reloading this page mid-evening goes straight back in.
let was = ""; try { was = sessionStorage.getItem("games.in") || ""; } catch (e) { /* storage off */ }
if (CODE.test(was) && (!CODE.test(scanned) || scanned === was) && $("name").value) { name = $("name").value; join(was); }
render();
