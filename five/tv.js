// Five Alight — TV page. The TV runs the game (host.js); this file draws it and handles the remote.
import { BOARD } from "./board.js";
import { CORNERS } from "./rules.js";
import { createHost, LEVELS, SETTING_CHOICES } from "./host.js";
import { connect, randomCode } from "./net.js";
import { qrSvg } from "./qr.js";
import { TEAM, cardFace, cardWords, chip, icon, esc } from "./look.js";

const $ = (id) => document.getElementById(id);
const PHONE_URL = "https://wey-typ.github.io/vidaa-clean-tv-web/five/p.html";
const HOME_URL = "../";
const KEYS = { 37: "left", 38: "up", 39: "right", 40: "down", 13: "ok", 8: "back", 27: "back", 461: "back", 10009: "back" };
const params = new URLSearchParams(location.search);
const demo = params.get("demo");

// ---------- storage ----------
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("five." + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem("five." + k, JSON.stringify(v)); } catch (e) { /* storage full or off */ } },
};

// ---------- host + network ----------
let conn = null, connState = "connecting";
let code = store.get("code") || randomCode();
let refusals = 0;
const saved = demo ? null : store.get("save");

let renderQueued = false;
const queueRender = () => { if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); } };

const host = createHost({
  send: (id, data) => conn && conn.send({ to: id, data }),
  save: (s) => { if (!demo) store.set("save", s); },
  onChange: queueRender,
  saved,
  cpuDelay: demo ? 0 : 1500, aimShow: demo ? 0 : 900,
  // Demo mode (?demo=game&moves=40) fast-forwards computer turns and stops after a number of moves.
  schedule: (fn, ms) => setTimeout(() => {
    const g = demo && host.snapshot().game;
    if (g && demo === "game" && g.n > Number(params.get("moves") || 40)) return;
    fn();
  }, ms),
});

function startNetwork() {
  store.set("code", code);
  conn = connect({
    code, role: "tv",
    onState: (s) => { connState = s; queueRender(); },
    onReady: () => { refusals = 0; host.broadcast(); },
    onMessage: (m) => host.onRelay(m),
    onRefused: (c) => {
      if (c !== 4009) return true;
      // The room is still held by our previous page (it closes within seconds), or by someone else.
      refusals++;
      if (refusals > 8 && !host.snapshot().game) {
        conn.close(); code = randomCode(); refusals = 0; startNetwork();
        return false;
      }
      return true;
    },
  });
}

// ---------- remote focus state ----------
let lobbyFocus = { area: "btns", i: 0 };
let menu = null; // {kind, title, text, items: [{label, act, value?, change?}], i}

function lobbyButtons(s) {
  const b = [{ id: "start", label: "Start game", primary: true }, { id: "cpu", label: "Add computer" }];
  if (s.seats.length > 3) b.push({ id: "auto", label: "Auto teams" });
  if (s.seats.length > 3) b.push({ id: "sides", label: "Sides: " + s.sides });
  b.push({ id: "settings", label: "Settings" });
  return b;
}

function seatOrder(s) {
  // Seats in the order they're drawn: by team column, then join order.
  if (s.seats.length <= 3) return s.seats;
  const out = [];
  for (let t = 0; t < s.sides; t++) for (const x of s.seats) if (x.team === t) out.push(x);
  for (const x of s.seats) if (x.team >= s.sides) out.push(x);
  return out;
}

// ---------- rendering ----------
function render() {
  const s = host.snapshot();
  $("lobby").classList.toggle("on", s.screen === "lobby");
  $("game").classList.toggle("on", s.screen !== "lobby");
  if (s.screen === "lobby") renderLobby(s); else renderGame(s);
  if (!menu && s.awayPrompt && s.screen === "game") openAwayMenu(s);
  if (menu && menu.kind === "away" && !s.awayPrompt) menu = null;
  if (!menu && s.screen === "over" && s.game && s.game.over) openOverMenu(s);
  renderMenu();
}

function renderLobby(s) {
  $("lamp").innerHTML = icon("lantern");
  $("code").textContent = code;
  const url = PHONE_URL + "?c=" + code;
  if ($("qr").dataset.url !== url) { $("qr").innerHTML = qrSvg(url, 288); $("qr").dataset.url = url; }
  $("lobbyurl").textContent = "or open wey-typ.github.io/vidaa-clean-tv-web/five/p.html";
  $("conn").textContent = demo ? "Demo mode (offline)" : connState === "open" ? "" : "Connecting to the game service…";
  const n = s.seats.length;
  $("seatcount").textContent = n === 0 ? "Waiting for players" : n + (n === 1 ? " player" : " players") + (n > 0 && n <= 3 ? " · everyone for themselves" : " · " + s.sides + " teams");
  const order = seatOrder(s);
  const focusedSeat = lobbyFocus.area === "seats" ? order[lobbyFocus.i] : null;
  const seatRow = (x) => `<div class="seat${x.away ? " away" : ""}${focusedSeat && focusedSeat.id === x.id ? " focus" : ""}">` +
    `${esc(x.name)}<span class="tag2">${x.kind === "cpu" ? "Computer · " + x.level : x.away ? "away" : "phone"}</span></div>`;
  let html = "";
  if (n <= 3) {
    html = `<div class="team">${order.map(seatRow).join("") || '<div class="empty-team">Scan the code to join. Up to 12 players.</div>'}</div>`;
  } else {
    for (let t = 0; t < s.sides; t++) {
      const rows = order.filter((x) => x.team === t);
      html += `<div class="team"><h3>${chip(t)}${TEAM[t].name}</h3>${rows.map(seatRow).join("") || '<div class="empty-team">Empty</div>'}</div>`;
    }
    const stray = order.filter((x) => x.team >= s.sides);
    if (stray.length) html += `<div class="team"><h3>No team</h3>${stray.map(seatRow).join("")}</div>`;
  }
  $("teams").innerHTML = html;
  const btns = lobbyButtons(s);
  if (lobbyFocus.area === "btns" && lobbyFocus.i >= btns.length) lobbyFocus.i = btns.length - 1;
  if (lobbyFocus.area === "seats" && lobbyFocus.i >= order.length) lobbyFocus = order.length ? { area: "seats", i: order.length - 1 } : { area: "btns", i: 0 };
  $("btns").innerHTML = btns.map((b, i) => `<div class="btn${b.primary ? " primary" : ""}${lobbyFocus.area === "btns" && lobbyFocus.i === i ? " focus" : ""}">${b.label}</div>`).join("");
  $("msg").textContent = s.message || (s.seats.length >= 2 ? s.problem || "" : "");
}

const center = (cell) => [(cell % 10) * 97 + 47, Math.floor(cell / 10) * 97 + 47];

function renderGame(s) {
  const g = s.game;
  if (!g) return;
  const legal = new Set(s.aim ? s.aim.targets : []);
  const locked = new Set();
  for (const l of g.lines) for (const c of l.cells) locked.add(c);
  const lastCell = g.last && g.last.cell !== undefined ? g.last.cell : -1;
  let html = "";
  for (let i = 0; i < 100; i++) {
    if (CORNERS.includes(i)) { html += `<div class="sq free">${icon("lantern")}</div>`; continue; }
    const t = g.chips[i];
    const cls = ["sq"];
    if (t >= 0) cls.push("has");
    if (locked.has(i)) cls.push("locked");
    if (s.aim && !s.aim.cpu && legal.has(i)) cls.push("legal");
    if (s.aim && s.aim.cell === i) cls.push("cur");
    if (i === lastCell && !s.aim) cls.push("last");
    html += `<div class="${cls.join(" ")}">${cardFace(BOARD[i])}${t >= 0 ? chip(t) : ""}</div>`;
  }
  $("board").innerHTML = html;
  $("threads").innerHTML = g.lines.map((l) => {
    const [x1, y1] = center(l.cells[0]), [x2, y2] = center(l.cells[4]);
    const c = TEAM[l.team].color;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="26" stroke-linecap="round" opacity=".25"/>` +
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".9"/>`;
  }).join("");

  $("wm2").innerHTML = icon("lantern") + "Five Alight";
  $("roomcode").innerHTML = demo ? "Demo" : `Rejoin with code <b>${code}</b>`;

  const turnSeat = g.seats[g.turn];
  if (g.over) {
    $("turn").innerHTML = g.over.draw ? `<div><div class="who">A draw</div><div class="what">No one could move.</div></div>`
      : `<div class="turnchip">${chip(g.over.winner)}</div><div><div class="who">${TEAM[g.over.winner].name} wins</div><div class="what">${winnersText(g)}</div></div>`;
  } else {
    const away = s.awaySeat;
    let what;
    if (s.aim) what = (s.aim.cpu ? "Playing " : "Placing ") + cardWords(s.aim.card).replace(/^(Wild|Snuff)$/, "a $1");
    else if (turnSeat.kind === "cpu" || s.standIn.includes(turnSeat.id)) what = "Thinking…";
    else if (away) what = "Away · waiting for their phone";
    else what = "Choosing a card";
    $("turn").innerHTML = `<div class="turnchip">${chip(turnSeat.team)}</div><div><div class="who">${esc(turnSeat.name)}</div><div class="what">${what}</div></div>` +
      (s.aim ? `<div class="bigcard">${cardFace(s.aim.card)}</div>` : "") + `<div id="clock"></div>`;
  }
  updateClock();

  let sc = "";
  for (let t = 0; t < g.teams; t++) {
    const have = g.lines.filter((l) => l.team === t).length;
    const lamps = Array.from({ length: g.need }, (_, k) => icon("lantern", k < have ? "lit" : "")).join("");
    sc += `<div class="score" style="color:${TEAM[t].color}">${chip(t)}<span class="nm" style="color:var(--ink)">${TEAM[t].name}</span><span class="lamps">${lamps}</span></div>`;
  }
  $("scores").innerHTML = sc;

  $("players").innerHTML = g.seats.map((p, i) => {
    const away = p.kind === "phone" && !s.online.includes(p.id);
    const badge = p.kind === "cpu" ? `<span class="badge">${p.level}</span>` : s.standIn.includes(p.id) ? `<span class="badge">computer playing</span>` : away ? `<span class="badge away">away</span>` : "";
    return `<div class="pl${i === g.turn && !g.over ? " now" : ""}">${chip(p.team)}<span class="nm">${esc(p.name)}</span>${badge}` +
      `<span class="cnt">${g.hands[i].length} cards</span><div class="mini${g.tops[i] ? "" : " none"}">${g.tops[i] ? cardFace(g.tops[i]) : ""}</div></div>`;
  }).join("");
  $("footer").innerHTML = `<span>Draw pile ${g.deck.length}</span><span>${g.need === 1 ? "1 line" : g.need + " lines"} to win · Back for menu</span>`;
}

function winnersText(g) {
  const names = g.seats.filter((p) => p.team === g.over.winner).map((p) => p.name);
  return esc(names.join(" & "));
}

function updateClock() {
  const el = $("clock");
  if (!el) return;
  const s = host.snapshot();
  if (!s.deadline || !s.game || s.game.over) { el.textContent = ""; return; }
  const left = Math.max(0, Math.ceil((s.deadline - Date.now()) / 1000));
  el.textContent = left + "s";
  el.classList.toggle("low", left <= 10);
}
setInterval(updateClock, 500);

// ---------- menus (overlays) ----------
function renderMenu() {
  const o = $("overlay");
  if (!menu) { o.classList.remove("on"); o.innerHTML = ""; return; }
  o.classList.add("on");
  const items = menu.items.map((it, i) => `<div class="opt${i === menu.i ? " focus" : ""}"><span>${it.label}</span>${it.value !== undefined ? `<span class="val">${it.value()}</span>` : ""}</div>`).join("");
  o.innerHTML = `<div class="panel ${menu.cls || ""}"><h1>${menu.title}</h1>${menu.text ? `<p>${menu.text}</p>` : ""}${items}<div class="hint">${menu.hint || "Up / Down to choose · OK to select · Back to close"}</div></div>`;
}

function openSeatMenu(seat) {
  const items = [];
  if (seat.kind === "cpu") {
    items.push({ label: "Level", value: () => cap((host.snapshot().seats.find((x) => x.id === seat.id) || seat).level),
      change: (d) => { const cur = (host.snapshot().seats.find((x) => x.id === seat.id) || seat).level; host.setLevel(seat.id, LEVELS[(LEVELS.indexOf(cur) + d + 3) % 3]); } });
  }
  items.push({ label: "Remove " + esc(seat.name), act: () => { host.removeSeat(seat.id); menu = null; } });
  items.push({ label: "Done", act: () => (menu = null) });
  menu = { kind: "seat", title: esc(seat.name), text: seat.kind === "cpu" ? "Computer player" : "Playing on a phone", items, i: 0,
    hint: "◀ ▶ to change · OK to select · Back to close" };
}

const cap = (x) => String(x).charAt(0).toUpperCase() + String(x).slice(1);
const SETTING_LABELS = {
  need: (v) => (v === "auto" ? "Auto (2 for two sides, 1 for three)" : v),
  timer: (v) => ({ off: "Off", soft: "Soft (just a countdown)", hard: "Hard (computer plays at zero)" })[v],
  secs: (v) => v + " seconds",
  standIn: (v) => (v ? "After " + v + " seconds" : "Never"),
};

function openSettings() {
  const row = (k, label) => ({ label, value: () => SETTING_LABELS[k](host.snapshot().settings[k]),
    change: (d) => { const ch = SETTING_CHOICES[k], cur = ch.indexOf(host.snapshot().settings[k]); host.setSetting(k, ch[(cur + d + ch.length) % ch.length]); } });
  menu = { kind: "settings", title: "Game settings", items: [
    row("need", "Lines to win"), row("timer", "Turn timer"), row("secs", "Timer length"), row("standIn", "Offer computer for away players"),
    { label: "Done", act: () => (menu = null) },
  ], i: 0, hint: "◀ ▶ to change · Back when done" };
}

function openAwayMenu(s) {
  const who = s.awaySeat ? esc(s.awaySeat.name) : "This player";
  menu = { kind: "away", title: who + " is away", text: "Their phone has disconnected. They can rejoin with the code at any time.", items: [
    { label: "Keep waiting", act: () => { host.awayChoice("wait"); menu = null; } },
    { label: "Computer plays this turn", act: () => { host.awayChoice("turn"); menu = null; } },
    { label: "Computer plays until " + who + " is back", act: () => { host.awayChoice("until"); menu = null; } },
  ], i: 0 };
}

function openOverMenu(s) {
  const g = s.game;
  menu = { kind: "over", cls: "win",
    title: g.over.draw ? "It's a draw" : `${chip(g.over.winner)}${TEAM[g.over.winner].name} wins!`,
    text: g.over.draw ? "Nobody could make another move." : winnersText(g) + " lit " + g.lines.filter((l) => l.team === g.over.winner).length + " lines.",
    items: [
      { label: "Play again", act: () => { menu = null; host.playAgain(); } },
      { label: "Look at the board", act: () => { menu = { kind: "peek", title: "", items: [], i: 0 }; } },
      { label: "Back to the lobby", act: () => { menu = null; host.toLobby(); } },
      { label: "Leave to Home", act: () => (location.href = HOME_URL) },
    ], i: 0, hint: "Up / Down to choose · OK to select" };
}

function openLeaveMenu() {
  menu = { kind: "leave", title: "Game menu", text: "The game is saved. Open Five Alight again to carry on.", items: [
    { label: "Keep playing", act: () => (menu = null) },
    { label: "Game settings", act: () => openSettings() },
    { label: "End this game (back to the lobby)", act: () => { menu = null; host.toLobby(); } },
    { label: "Leave to Home", act: () => (location.href = HOME_URL) },
  ], i: 0 };
}

// ---------- remote ----------
function press(key) {
  const s = host.snapshot();
  if (menu && menu.kind === "peek") { menu = null; render(); return; }
  if (menu) {
    const it = menu.items[menu.i];
    if (key === "up") menu.i = (menu.i + menu.items.length - 1) % menu.items.length;
    else if (key === "down") menu.i = (menu.i + 1) % menu.items.length;
    else if ((key === "left" || key === "right") && it && it.change) it.change(key === "left" ? -1 : 1);
    else if (key === "ok" && it) { if (it.change) it.change(1); else it.act(); }
    else if (key === "back" && menu.kind !== "over" && menu.kind !== "away") menu = null;
    render();
    return;
  }
  if (s.screen === "lobby") return lobbyKey(key, s);
  if (key === "back" || key === "ok") { openLeaveMenu(); render(); }
}

function lobbyKey(key, s) {
  const order = seatOrder(s), btns = lobbyButtons(s);
  const f = lobbyFocus;
  if (key === "back") { location.href = HOME_URL; return; }
  if (f.area === "btns") {
    if (key === "left") f.i = Math.max(0, f.i - 1);
    else if (key === "right") f.i = Math.min(btns.length - 1, f.i + 1);
    else if (key === "up" && order.length) lobbyFocus = { area: "seats", i: order.length - 1 };
    else if (key === "ok") {
      const id = btns[f.i].id;
      if (id === "start") host.start();
      else if (id === "cpu") host.addCpu();
      else if (id === "auto") host.autoTeams();
      else if (id === "sides") host.setTeams(s.sides === 2 ? 3 : 2);
      else if (id === "settings") openSettings();
    }
  } else {
    const seat = order[f.i];
    if (key === "up") f.i = Math.max(0, f.i - 1);
    else if (key === "down") { if (f.i < order.length - 1) f.i++; else lobbyFocus = { area: "btns", i: 0 }; }
    else if ((key === "left" || key === "right") && seat && s.seats.length > 3) {
      host.cycleTeam(seat.id, key === "left" ? -1 : 1);
      const again = seatOrder(host.snapshot()).findIndex((x) => x.id === seat.id);
      if (again >= 0) lobbyFocus.i = again;
    } else if (key === "ok" && seat) openSeatMenu(seat);
  }
  render();
}

document.addEventListener("keydown", (e) => {
  const key = KEYS[e.keyCode];
  if (!key) return;
  e.preventDefault();
  press(key);
});

// ---------- start ----------
if (demo) {
  for (let i = 0; i < Number(params.get("seats") || 4); i++) host.addCpu();
  if (demo === "game" || demo === "over") {
    host.start();
  }
} else {
  startNetwork();
}
render();

// Screenshot hook: ?keys=down,ok replays remote keys after load.
const replay = params.get("keys");
if (replay) setTimeout(() => replay.split(",").forEach((k) => press(k)), 300);
