// The Games app on the TV: the village menu, the one relay connection, and the frame the open game runs in.
import { connect, randomCode } from "../five/net.js?v=20270102";
import { qrSvg } from "../five/qr.js";
import { createTvMusic } from "../ytmusic/tv.js?v=20261227b";
import { GAMES, gameById } from "./catalog.js?v=20270102";
import { createSession } from "./session.js?v=20270102";
import { createPort } from "./bridge.js?v=20270102";

const $ = (id) => document.getElementById(id);
const KEYS = { 37: "left", 38: "up", 39: "right", 40: "down", 13: "ok", 32: "ok", 8: "back", 27: "back", 461: "back", 10009: "back" };
const COLORS = ["#C93A2C", "#2F6FD6", "#23834A", "#8A55D6", "#B5620A", "#C13A7E", "#197D86", "#6B5A2E", "#4B5BC0", "#9A3F22", "#50702A", "#7A3B6E"];
const HOME = "../", OPEN_LIMIT = 30000;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("games." + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem("games." + k, JSON.stringify(v)); } catch (e) { /* storage full or off */ } },
};

let conn = null, online = false, refusals = 0;
// Test hook, only for scripts: ?test&room=ABCD fixes the code, and the page then answers {probe: 1} with its frame rate.
const test = new URLSearchParams(location.search), testRoom = test.has("test") && /^[A-HJ-NP-Z]{4}$/.test(test.get("room") || "") ? test.get("room") : "";
const times = [];
if (testRoom) requestAnimationFrame(function tick(t) { times.push(t); if (times.length > 300) times.shift(); requestAnimationFrame(tick); });
let code = testRoom || store.get("code") || randomCode();
let frame = null, port = null, limit = 0, focus = 0, past = false, asking = -1;
const joinUrl = () => new URL("p.html?c=" + code, location.href).href;
const send = (to, data) => !!conn && conn.send({ to, data });

const music = createTvMusic({ send: (d) => send("*", { m: d }), onPlaying: () => { tellMusic(); render(); } });
const tellMusic = () => { const m = music.state(); if (port) port.music(m.on && m.playing, m.on); };

// ---------- the game's frame ----------
function closeFrame() {
  clearTimeout(limit);
  if (port) port.end();
  if (frame) frame.remove(); // removed, never navigated, so Back has no extra history to walk through
  frame = port = null; asking = -1; window.gamesHub = null;
}
function openFrame(game, n) {
  closeFrame();
  port = createPort({
    room: { code, url: joinUrl() },
    send: (o) => { session.gameSend(o.to, o.data, n); return online; },
    isOpen: () => online, buffered: () => (conn ? conn.buffered() : 0),
    onAttach: () => { clearTimeout(limit); session.gameReady(n); Promise.resolve().then(tellMusic); render(); focusFrame(); },
    onPlaying: (v) => session.setPlaying(v, n),
    onExit: () => session.toMenu(n),
    onBack: () => { if (session.state().playing) { asking = 0; window.focus(); render(); } else session.toMenu(n); },
  });
  window.gamesHub = { port };
  frame = document.createElement("iframe");
  frame.allow = "autoplay; fullscreen";
  frame.src = game.tv;
  frame.onload = () => { try { frame.contentWindow.addEventListener("keydown", () => music.unlock()); } catch (e) { /* not ours */ } };
  $("frame").append(frame);
  limit = setTimeout(() => session.toMenu(n, game.name + " didn't open. Try again."), OPEN_LIMIT);
}
// Only once the game is running: until then Back belongs to us, so a game that never opens can be left.
function focusFrame() { if (frame && asking < 0 && session.state().loaded) { frame.focus(); try { frame.contentWindow.focus(); } catch (e) { /* not ours */ } } }

const session = createSession({
  send, toGame: (m) => port && port.deliver(m), onOpen: openFrame,
  onClose: () => { closeFrame(); window.focus(); past = true; },
  onChange: () => render(), save: (s) => { if (!testRoom) store.set("save", s); },
});

// ---------- drawing ----------
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
$("places").append(...GAMES.map((g, i) => {
  const d = el("div", undefined, "place wood"); d.append(el("b", g.name), el("span", `${g.min} to ${g.max} players`));
  d.onclick = () => { focus = i; press("ok"); };
  return d;
}));
let drawnCode = "";
function render() {
  const s = session.state(), here = s.phones.filter((p) => p.on && p.name);
  if (here.length) past = true;
  document.body.dataset.v = s.game ? (s.loaded ? "game" : "load") : past ? "menu" : "join";
  [...$("places").children].forEach((d, i) => d.classList.toggle("on", i === focus));
  if (s.game) $("loading").textContent = "Opening " + gameById(s.game).name + "…";
  $("note").textContent = s.game ? "" : s.note;
  $("names").className = here.length > 7 ? "many" : "";
  $("names").replaceChildren(...here.map((p) => { const d = el("div", undefined, "wood"), i = el("i", p.name[0].toUpperCase()); i.style.background = COLORS[s.phones.indexOf(s.phones.find((x) => x.id === p.id)) % COLORS.length]; d.append(i, p.name); return d; }));
  if (drawnCode !== code) { drawnCode = code; $("qr").innerHTML = qrSvg(joinUrl(), 336); $("code").textContent = $("code2").textContent = code; $("addr").textContent = location.host + location.pathname.replace(/tv\.html$/, "").replace(/\/$/, ""); }
  $("ask").classList.toggle("on", asking >= 0);
  if (asking >= 0) { $("askp").textContent = gameById(s.game).keeps === "scores" ? "This round will be lost. Total scores stay." : "The game is saved."; $("ask").querySelectorAll("span").forEach((x, i) => x.classList.toggle("on", i === asking)); }
  $("link").classList.toggle("on", !online);
  const box = document.getElementById("ytm-box"); // games leave room for it bottom right; the menu has its signs there
  if (box) { box.classList.toggle("br", !!s.game); box.classList.toggle("tr", !s.game); }
}

// ---------- remote ----------
function press(key) {
  const s = session.state();
  if (asking >= 0) {
    if (key === "left" || key === "right") asking = key === "left" ? 0 : 1;
    else if (key === "back" || (key === "ok" && asking === 0)) { asking = -1; render(); focusFrame(); return; }
    else if (key === "ok") { session.toMenu(s.n); return; }
  } else if (s.game) {
    if (key === "back" && !s.loaded) session.toMenu(s.n); else focusFrame(); // the game should have had this key
  } else if (key === "back") { location.href = HOME; return; }
  else if (!past) past = true;
  else if (key === "left") focus = Math.max(0, focus - 1);
  else if (key === "right") focus = Math.min(GAMES.length - 1, focus + 1);
  else if (key === "ok") session.openGame(GAMES[focus].id, s.n);
  render();
}
addEventListener("keydown", (e) => {
  music.unlock();
  const key = KEYS[e.keyCode];
  if (!key) return;
  e.preventDefault();
  if (!(e.repeat && (key === "ok" || key === "back"))) press(key);
});

// ---------- relay ----------
function network() {
  if (!testRoom) store.set("code", code);
  conn = connect({
    code, role: "tv",
    onState: (s) => { const was = online; online = s === "open"; if (was && !online && port) port.down(); render(); },
    onReady: () => { refusals = 0; online = true; if (port) port.up(); session.allGone(); session.tellAll(); render(); },
    onMessage: (m) => {
      if (m.type === "msg" && m.data && m.data.m) { music.handle(m.data.m); return; }
      if (testRoom && m.type === "msg" && m.data && m.data.probe) {
        const gaps = times.slice(1).map((t, i) => t - times[i]);
        send(m.from, { probe: { fps: +(1000 * gaps.length / (times[times.length - 1] - times[0])).toFixed(1), worst: Math.round(Math.max(...gaps)), view: document.body.dataset.v, game: session.state().game, size: [innerWidth, innerHeight], keys: document.activeElement.tagName } });
        return;
      }
      session.onRelay(m);
      if (m.type === "join") music.resend();
    },
    onRefused: (c) => {
      // The code is still held by our own previous page for a few seconds, or someone else has it.
      if (c === 4009 && ++refusals > 8 && !session.state().game) { conn.close(); code = randomCode(); refusals = 0; setTimeout(network, 0); return false; }
      return true;
    },
  });
}

function fit() { const k = Math.min(innerWidth / 1920, innerHeight / 1080); $("stage").style.transform = `translate(${(innerWidth - 1920 * k) / 2}px,${(innerHeight - 1080 * k) / 2}px) scale(${k})`; }
addEventListener("resize", fit); fit();
if (!testRoom) session.restore(store.get("save"));
render();
network();
