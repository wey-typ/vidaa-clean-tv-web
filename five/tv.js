// Five Alight — TV page. The TV runs the game (host.js); this file draws it and handles the remote.
import { layoutOf } from "./board.js";
import { CORNERS } from "./rules.js";
import { createHost, LEVELS, SETTING_CHOICES } from "./host.js?v=20270102e";
import { connect, randomCode } from "./net.js?v=20270102";
import { hub } from "../games/bridge.js?v=20270102";
import { qrSvg } from "./qr.js";
import { TEAM, SUIT_COLOR, cardWords, cardFace, chip, avatar, art, LANTERNS, character, icon, esc, isWild, isSnuff } from "./look.js?v=20270102e";
import { play, unlock, setSound, setMusic } from "./sound.js";
import { createTvMusic } from "../ytmusic/tv.js?v=20261227b";

const $ = (id) => document.getElementById(id);
const PHONE_URL = "https://wey-typ.github.io/vidaa-clean-tv-web/five/p.html";
const KEYS = { 37: "left", 38: "up", 39: "right", 40: "down", 13: "ok", 32: "ok", 8: "back", 27: "back", 461: "back", 10009: "back" };
const params = new URLSearchParams(location.search);
// ?screen=laptop: opened from the start page on a computer. Same game; mouse and keyboard words, Home is the start page.
const laptop = params.get("screen") === "laptop";
const HOME_URL = laptop ? "./" : "../";
const demo = params.get("demo");
// Inside the Games app: it holds the connection, the code and the music player, and leaving goes back to its menu.
const games = hub();
const KEEP = games ? "five.hub." : "five.";
const leave = () => (games ? games.exit() : (location.href = HOME_URL));
const LEAVE = games ? "Leave to Games" : "Leave to Home";
if (games) $("backto").textContent = "Games";

// ---------- storage ----------
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(KEEP + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(KEEP + k, JSON.stringify(v)); } catch (e) { /* storage full or off */ } },
};

// ---------- host + network ----------
let conn = null, connState = "connecting";
let code = games ? games.room.code : store.get("code") || randomCode();
let refusals = 0;
const saved = demo ? null : store.get("save");

let renderQueued = false;
const queueRender = () => { if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); } };

// YouTube Music chosen from the phones, in a small corner player. Our own tune pauses while it plays.
let ytPlaying = false;
const music = games ? { handle: () => false, resend() {}, unlock() {} } : createTvMusic({
  send: (data) => conn && conn.send({ to: "*", data }),
  onPlaying: (v) => { if (v !== ytPlaying) { ytPlaying = v; queueRender(); } },
});

const host = createHost({
  send: (id, data) => conn && conn.send({ to: id, data }),
  save: (s) => { if (!demo) store.set("save", s); },
  onChange: queueRender,
  saved,
  here: games ? games.room.here : null, lobbyAway: games ? 30000 : 0, anyPhone: !!games,
  cpuDelay: demo ? 0 : 1500, aimShow: demo ? 0 : 900,
  // A seated phone can work the lobby, settings and menus like the remote.
  onKey: (k) => { unlock(); press(k, true); },
  onSettings: () => { unlock(); if (!menu) { openSettings(); sfx("select"); render(); } },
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
    onMessage: (m) => {
      if (m.type === "msg" && music.handle(m.data)) return;
      if (m.type === "join") music.resend();
      host.onRelay(m);
    },
    onMusic: (playing, on) => { ytPlaying = playing; document.body.classList.toggle("ytm-on", on); queueRender(); },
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
let seatsSeen = 0, overTimer = null;
function render() {
  const s = host.snapshot();
  if (games) games.setPlaying(s.screen !== "lobby");
  setSound(s.settings.sound !== "off");
  if (!demo) setMusic(s.settings.music !== "off" && !ytPlaying);
  if (s.screen === "lobby" && s.seats.length > seatsSeen) sfx("join");
  seatsSeen = s.seats.length;
  if (s.screen === "lobby" && cells) { cells = null; turnShown = null; }
  if (s.game && shown.n !== null && s.game.n < shown.n) { cells = null; turnShown = null; } // a new game
  if (s.game && cells && builtBoard !== (s.game.board || "lantern")) cells = null;
  // Menus that belong to a screen we've left (a phone pressed Play again, or ended the game).
  if (menu && menu.kind === "over" && s.screen !== "over") menu = null;
  if (menu && (menu.kind === "leave" || menu.kind === "peek") && s.screen === "lobby") menu = null;
  $("lobby").classList.toggle("on", s.screen === "lobby");
  $("game").classList.toggle("on", s.screen !== "lobby");
  if (s.screen === "lobby") renderLobby(s); else renderGame(s);
  if (!menu && s.awayPrompt && s.screen === "game") openAwayMenu(s);
  if (menu && menu.kind === "away" && !s.awayPrompt) menu = null;
  // Let the last line draw and the fanfare play before the win menu covers the board.
  if (s.screen === "over" && s.game && s.game.over) {
    if (!menu && overTimer === "shown") openOverMenu(s); // e.g. back from "Look at the board"
    else if (!menu && !overTimer) overTimer = setTimeout(() => { overTimer = "shown"; if (!menu && host.snapshot().screen === "over") { openOverMenu(host.snapshot()); render(); } }, demo ? 0 : 2600);
  } else if (overTimer) { if (overTimer !== "shown") clearTimeout(overTimer); overTimer = null; }
  renderMenu();
}

// A string of five lanterns across the top of the lobby; one lights for each player who joins.
let garlandLit = -1;
function drawGarland(n) {
  const lit = Math.min(5, n);
  if (lit === garlandLit) return;
  garlandLit = lit;
  const P = [[960, 26], [1380, 150], [1800, 26]];
  let html = `<path d="M${P[0]} Q${P[1]} ${P[2]}" fill="none" stroke="#4A5196" stroke-width="3"/>`;
  for (let k = 0; k < 5; k++) {
    const t = 0.12 + k * 0.19, u = 1 - t;
    const x = u * u * P[0][0] + 2 * u * t * P[1][0] + t * t * P[2][0];
    const y = u * u * P[0][1] + 2 * u * t * P[1][1] + t * t * P[2][1];
    if (k < lit) html += `<image href="art/glow-gold.webp" x="${x - 75}" y="${y - 27}" width="150" height="150"/>`;
    html += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 16}" stroke="#4A5196" stroke-width="3"/>` +
      `<image href="art/lantern-gold${k < lit ? "" : "-unlit"}.webp" x="${x - 38}" y="${y + 8}" width="76" height="76"/>`;
  }
  $("garland").innerHTML = html;
}

function renderLobby(s) {
  if (!$("lamp").firstChild) $("lamp").innerHTML = art("lantern-gold");
  $("code").textContent = code;
  const url = games ? games.room.url : PHONE_URL + "?c=" + code;
  if ($("qr").dataset.url !== url) { $("qr").innerHTML = qrSvg(url, 288); $("qr").dataset.url = url; }
  $("lobbyurl").textContent = "Link: wey-typ.github.io/vidaa-clean-tv-web/" + (games ? "games" : "five/p.html");
  drawGarland(s.seats.length);
  $("conn").textContent = demo ? "Demo mode (offline)" : connState === "open" ? "" : "Connecting to the game service…";
  const n = s.seats.length;
  $("seatcount").innerHTML = n === 0 ? "Waiting for players" : n + (n === 1 ? " player" : " players") +
    `<small>${n === 1 ? "Add one more to start" : n <= 3 ? "Everyone for themselves" : s.sides + " teams"}</small>`;
  const order = seatOrder(s);
  const focusedSeat = lobbyFocus.area === "seats" ? order[lobbyFocus.i] : null;
  const seatRow = (x) => `<div class="seat${x.away ? " away" : ""}${focusedSeat && focusedSeat.id === x.id ? " focus" : ""}" data-seat="${order.indexOf(x)}">` +
    `${avatar(x.team < 3 ? x.team : 0, x.name, "", x.kind === "cpu")}<span class="who"><span class="nm">${esc(x.name)}</span>` +
    `${x.kind === "cpu" ? `<span class="tag2">Computer, ${x.level}</span>` : x.away ? '<span class="tag2">Away</span>' : ""}</span></div>`;
  const open = n < 12 ? '<div class="seat open">Open seat</div>' : "";
  let html = "";
  if (n <= 3) {
    html = `<div class="team">${order.map(seatRow).join("")}${n === 0 ? '<div class="seat open">Scan the code to join, or add a computer player</div>' : open}</div>`;
  } else {
    for (let t = 0; t < s.sides; t++) {
      const rows = order.filter((x) => x.team === t);
      html += `<div class="team" style="--tc:${TEAM[t].color}"><h3>${chip(t)}${TEAM[t].name}</h3>${rows.map(seatRow).join("")}${open}</div>`;
    }
    const stray = order.filter((x) => x.team >= s.sides);
    if (stray.length) html += `<div class="team"><h3>No team</h3>${stray.map(seatRow).join("")}</div>`;
  }
  $("teams").innerHTML = html;
  $("teams").classList.toggle("tight", Math.max(...Array.from($("teams").children, (x) => x.querySelectorAll(".seat").length)) > 5);
  const btns = lobbyButtons(s);
  if (lobbyFocus.area === "btns" && lobbyFocus.i >= btns.length) lobbyFocus.i = btns.length - 1;
  if (lobbyFocus.area === "seats" && lobbyFocus.i >= order.length) lobbyFocus = order.length ? { area: "seats", i: order.length - 1 } : { area: "btns", i: 0 };
  $("btns").innerHTML = btns.map((b, i) => `<div class="btn${b.primary ? " primary" : ""}${lobbyFocus.area === "btns" && lobbyFocus.i === i ? " focus" : ""}" data-btn="${i}">${b.label}</div>`).join("");
  $("msg").textContent = s.message || (s.seats.length >= 2 ? s.problem || "" : "");
}

// ---------- the board: built once, then only changed squares are touched ----------
const STEP = 97;
const center = (cell) => [(cell % 10) * STEP + 45.5, Math.floor(cell / 10) * STEP + 45.5];
const SUIT_INK = SUIT_COLOR;
const RANKS = { T: "10" };
let cells = null, cursorEl = null, builtBoard = null;
let shown = { chips: null, locked: null, legal: new Set(), spots: new Set(), lines: 0, aimCell: null, aiming: false, n: null, turnSeat: null, overSeen: false };

// The face of a card as rank + suit (or Wild / Snuff), coloured by suit ink.
function face(card) {
  if (isWild(card) || isSnuff(card)) return `${icon(isWild(card) ? "wild" : "snuff")}<b style="font-size:.55em">${isWild(card) ? "Wild" : "Snuff"}</b>`;
  return `<b>${RANKS[card[0]] || card[0]}</b>${icon(card[1])}`;
}
const cardBox = (card, cls) => `<div class="pc ${cls}">${cardFace(card)}</div>`;
const isJack = (c) => c[0] === "J";

function buildBoard(name) {
  const b = $("board");
  const BOARD = layoutOf(name);
  builtBoard = name;
  let html = "";
  for (let i = 0; i < 100; i++) {
    const pos = `left:${(i % 10) * STEP}px;top:${Math.floor(i / 10) * STEP}px`;
    if (CORNERS.includes(i)) html += `<div class="sq free" style="${pos}">${art("lantern-gold")}</div>`;
    else html += `<div class="sq" style="${pos};--sc:${SUIT_INK[BOARD[i][1]]}">${face(BOARD[i])}<i class="bd"></i></div>`;
  }
  html += `<div id="cursor"></div>`;
  b.innerHTML = html;
  cells = Array.from(b.querySelectorAll(".sq"));
  cursorEl = $("cursor");
  shown = { chips: Array(100).fill(-1), locked: new Set(), legal: new Set(), spots: new Set(), lines: 0, aimCell: null, aiming: false, n: null, turnSeat: null, overSeen: false };
  $("threads").innerHTML = "";
}

function flash(i, cls, ms) {
  const el = cells[i];
  el.classList.remove("fresh", "gone");
  void el.offsetWidth; // restart the animation
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}

function setSquare(i, team) {
  const el = cells[i];
  el.classList.remove("t0", "t1", "t2");
  if (team >= 0) el.classList.add("t" + team);
}

function updateBoard(s) {
  const g = s.game;
  if (!cells) buildBoard(g.board || "lantern");
  const fresh = shown.n !== null && g.n !== shown.n;
  // Chips: only squares whose owner changed.
  for (let i = 0; i < 100; i++) {
    if (CORNERS.includes(i) || g.chips[i] === shown.chips[i]) continue;
    const was = shown.chips[i];
    setSquare(i, g.chips[i]);
    if (fresh || shown.n === g.n) {
      if (g.chips[i] >= 0) { flash(i, "fresh", 600); sfx("place", g.chips[i]); }
      else if (was >= 0) { flash(i, "gone", 750); sfx("snuff"); }
    }
    shown.chips[i] = g.chips[i];
  }
  // Finished lines: gold edge on their squares and a thread drawn across.
  const locked = new Set();
  for (const l of g.lines) for (const c of l.cells) locked.add(c);
  for (const c of locked) if (!shown.locked.has(c)) cells[c].classList.add("locked");
  for (const c of shown.locked) if (!locked.has(c)) cells[c].classList.remove("locked");
  shown.locked = locked;
  if (g.lines.length !== shown.lines) {
    const animate = g.lines.length > shown.lines && shown.n !== null;
    $("threads").innerHTML = g.lines.map((l, k) => {
      const [x1, y1] = center(l.cells[0]), [x2, y2] = center(l.cells[4]);
      const cls = animate && k >= shown.lines ? ' class="draw"' : "";
      return `<line${cls} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#FFD24A" stroke-width="10" stroke-linecap="round"/>`;
    }).join("");
    if (animate && !g.over) setTimeout(() => sfx("line"), 250);
    shown.lines = g.lines.length;
  }
  if (g.last && g.last.kind === "swap" && fresh === false && shown.swapN !== g.n && g.swapped) { shown.swapN = g.n; sfx("swap"); }
  // Legal squares and the cursor (only while a person is aiming).
  const aiming = !!(s.aim && !s.aim.cpu);
  const legal = new Set(aiming ? s.aim.targets : []);
  if (aiming !== shown.aiming) { $("board").classList.toggle("aiming", aiming); shown.aiming = aiming; if (aiming) sfx("pick"); }
  for (const c of legal) if (!shown.legal.has(c)) cells[c].classList.add("legal");
  for (const c of shown.legal) if (!legal.has(c)) cells[c].classList.remove("legal");
  shown.legal = legal;
  // The card's other square, already taken: still marked so the player can see both places it belongs.
  const spots = new Set(s.aim && s.aim.spots ? s.aim.spots.filter((c) => !legal.has(c) && !(s.aim.cpu && c === s.aim.cell)) : []);
  for (const c of spots) if (!shown.spots.has(c)) cells[c].classList.add("spot");
  for (const c of shown.spots) if (!spots.has(c)) cells[c].classList.remove("spot");
  shown.spots = spots;
  const cur = s.aim ? s.aim.cell : null;
  if (cur !== shown.aimCell) {
    if (cur === null) cursorEl.classList.remove("on");
    else {
      const appear = shown.aimCell === null;
      if (appear) cursorEl.style.transition = "none";
      cursorEl.style.transform = `translate(${(cur % 10) * STEP}px, ${Math.floor(cur / 10) * STEP}px)`;
      cursorEl.classList.add("on");
      if (appear) { void cursorEl.offsetWidth; cursorEl.style.transition = ""; } else sfx("tick");
    }
    shown.aimCell = cur;
  }
  shown.n = g.n;
}

// ---------- the side panel ----------
let turnShown = null;
function renderGame(s) {
  const g = s.game;
  if (!g) return;
  updateBoard(s);
  if (!$("wm2").firstChild) $("wm2").innerHTML = art("lantern-gold") + "Five Alight";
  $("roomcode").innerHTML = demo ? "Demo" : `Rejoin code<b>${code}</b>`;

  const turnSeat = g.seats[g.turn];
  const turnId = g.over ? "over" : g.n + ":" + g.turn;
  let html, tc, ti;
  if (g.over) {
    tc = g.over.draw ? "#FFC93C" : TEAM[g.over.winner].color;
    ti = g.over.draw ? "#2A1E00" : TEAM[g.over.winner].ink;
    html = `<div class="av face">${art(g.over.draw ? "lantern-gold" : LANTERNS[g.over.winner])}</div>` + (g.over.draw ? `<div class="txt"><div class="who">A draw</div><div class="what">No one could move.</div></div>`
      : `<div class="txt"><div class="who">${TEAM[g.over.winner].name} wins</div><div class="what">${winnersText(g)}</div></div>`);
  } else {
    tc = TEAM[turnSeat.team].color; ti = TEAM[turnSeat.team].ink;
    let what;
    if (s.aim) what = (s.aim.cpu ? "Playing " : "Placing ") + cardWords(s.aim.card).replace(/^(Wild|Snuff)$/, "a $1");
    else if (turnSeat.kind === "cpu" || s.standIn.includes(turnSeat.id)) what = "Thinking";
    else if (s.awaySeat) what = "Away, waiting for their phone";
    else what = "Choosing a card on their phone";
    html = (turnSeat.kind === "cpu" && character(turnSeat.name) ? `<div class="av face">${art(character(turnSeat.name))}</div>` : avatar(turnSeat.team, turnSeat.name)) + `<div class="txt"><div class="who">${esc(turnSeat.name)}</div><div class="what">${what}</div></div>` +
      (s.aim ? cardBox(s.aim.card, "big") : "") + `<div id="clock"></div>`;
  }
  const t = $("turn");
  t.style.setProperty("--tc", tc); t.style.setProperty("--ti", ti);
  t.innerHTML = html;
  if (turnId !== turnShown) {
    t.classList.remove("slide"); void t.offsetWidth; t.classList.add("slide");
    if (turnShown !== null && !g.over && turnSeat.kind === "phone" && !s.standIn.includes(turnSeat.id)) sfx("turn");
    if (g.over && turnShown !== null) sfx(g.over.draw ? "swap" : "win");
    turnShown = turnId;
  }
  updateClock();

  let sc = "";
  for (let k = 0; k < g.teams; k++) {
    const have = g.lines.filter((l) => l.team === k).length;
    const lamps = Array.from({ length: g.need }, (_, j) => art(j < have ? "lantern-gold" : "lantern-gold-unlit")).join("");
    sc += `<div class="score" style="--tc:${TEAM[k].color}">${chip(k)}<span class="nm">${TEAM[k].name}</span><span class="lamps">${lamps}</span></div>`;
  }
  $("scores").innerHTML = sc;

  $("players").innerHTML = g.seats.map((p, i) => {
    const away = p.kind === "phone" && !s.online.includes(p.id);
    const owes = g.manualDraw && g.owed && g.owed.includes(i) && !g.over && p.kind !== "cpu" && !s.standIn.includes(p.id) && !s.wanted.includes(i);
    const badge = owes ? `<span class="badge draw">Hasn't drawn</span>` : p.kind === "cpu" ? `<span class="badge">${cap(p.level)}</span>` : s.standIn.includes(p.id) ? `<span class="badge">Computer playing</span>` : away ? `<span class="badge away">Away</span>` : "";
    return `<div class="pl${i === g.turn && !g.over ? " now" : ""}">${avatar(p.team, p.name, "", p.kind === "cpu")}<span class="nm">${esc(p.name)}</span>${badge}` +
      `<span class="cnt">${g.hands[i].length} cards</span>${g.tops[i] ? cardBox(g.tops[i], "mini") : '<div class="pc mini none"></div>'}</div>`;
  }).join("");
  $("footer").innerHTML = `<span>Draw pile: ${g.deck.length}${g.manualDraw ? " · Manual draw" : ""}</span><span>${g.need === 1 ? "1 line" : g.need + " lines"} to win · ${laptop ? "Click or Esc" : "Back"} for the menu</span>`;
}

function sfx(name, team) { if (!demo) play(name, team); }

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
  host.setTvMenu(menu ? menu.kind : null); // phones show their pad as a remote while a menu is open
  const o = $("overlay");
  if (!menu) { o.classList.remove("on"); o.innerHTML = ""; return; }
  o.classList.add("on");
  const items = menu.items.map((it, i) => `<div class="opt${i === menu.i ? " focus" : ""}" data-opt="${i}"><span>${it.label}</span>${it.value !== undefined ? `<span class="val">${it.value()}</span>` : ""}</div>`).join("");
  o.classList.toggle("peek", menu.kind === "peek");
  o.classList.toggle("win", menu.kind === "over");
  if (menu.kind === "peek") { o.innerHTML = ""; return; }
  o.innerHTML = `<div class="panel ${menu.cls || ""}" style="${menu.tc ? "--tc:" + menu.tc : ""}"><h1>${menu.title}</h1>${menu.text ? `<p>${menu.text}</p>` : ""}${items}<div class="hint">${laptop ? "Click to choose · Esc to close" : menu.hint || "Up / Down to choose · OK to select · Back to close"}</div></div>`;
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
  need: (v) => (v === "auto" ? "Auto" : v),
  timer: (v) => ({ off: "Off", soft: "Soft (just a countdown)", hard: "Hard (computer plays at zero)" })[v],
  secs: (v) => v + " seconds",
  standIn: (v) => (v ? "After " + v + " seconds" : "Never"),
  sound: (v) => (v === "on" ? "On" : "Off"),
  music: (v) => (v === "on" ? "On" : "Off"),
  draw: (v) => (v === "manual" ? "Manual" : "Automatic"),
  board: (v) => (v === "ordered" ? "Ordered" : "Lantern"),
};

function openSettings() {
  const row = (k, label) => ({ label, value: () => SETTING_LABELS[k](host.snapshot().settings[k]),
    change: (d) => { const ch = SETTING_CHOICES[k], cur = ch.indexOf(host.snapshot().settings[k]); host.setSetting(k, ch[(cur + d + ch.length) % ch.length]); } });
  // Draw and Board shape the game itself, so they change only in the lobby.
  const lobby = host.snapshot().screen === "lobby";
  menu = { kind: "settings", title: "Game settings", items: [
    row("need", "Lines to win"), ...(lobby ? [row("board", "Board"), row("draw", "Drawing cards")] : []),
    row("timer", "Turn timer"), row("secs", "Timer length"), row("standIn", "Computer for away players"), row("sound", "Sound effects"), row("music", "Music"),
    { label: "Done", act: () => (menu = null) },
  ], i: 0, cls: "compact", hint: "◀ ▶ to change · Back when done" };
}

function openAwayMenu(s) {
  const who = s.awaySeat ? esc(s.awaySeat.name) : "This player";
  const draw = !!s.awayDraw; // their card to draw is holding up everyone else's draw
  menu = { kind: "away", title: who + " is away", text: draw ? "They still have a card to draw, so the next draws wait for them. They can rejoin with the code at any time."
    : "Their phone has disconnected. They can rejoin with the code at any time.", items: [
    { label: "Keep waiting", act: () => { host.awayChoice("wait"); menu = null; } },
    { label: draw ? "Computer draws for them now" : "Computer plays this turn", act: () => { host.awayChoice("turn"); menu = null; } },
    { label: "Computer plays until " + who + " is back", act: () => { host.awayChoice("until"); menu = null; } },
  ], i: 0 };
}

function openOverMenu(s) {
  const g = s.game;
  menu = { kind: "over", cls: "win", tc: g.over.draw ? null : TEAM[g.over.winner].color,
    title: g.over.draw ? "It's a draw" : `${art("trophy")}${TEAM[g.over.winner].name} wins!`,
    text: g.over.draw ? "Nobody could make another move." : winnersText(g) + " lit " + g.lines.filter((l) => l.team === g.over.winner).length + " lines.",
    items: [
      { label: "Play again", act: () => { menu = null; host.playAgain(); } },
      { label: "Look at the board", act: () => { menu = { kind: "peek", title: "", items: [], i: 0 }; } },
      { label: "Back to the lobby", act: () => { menu = null; host.toLobby(); } },
      { label: LEAVE, home: true, act: leave },
    ], i: 0, hint: "Up / Down to choose · OK to select" };
}

function openLeaveMenu() {
  menu = { kind: "leave", title: "Game menu", text: "The game is saved. Open Five Alight again to carry on.", items: [
    { label: "Keep playing", act: () => (menu = null) },
    { label: "Game settings", act: () => openSettings() },
    { label: "End this game (back to the lobby)", act: () => { menu = null; host.toLobby(); } },
    { label: LEAVE, home: true, act: leave },
  ], i: 0 };
}

// ---------- remote ----------
// fromPhone: a key from a phone used as a remote. Phones can't take the TV away from the game (Home stays remote-only).
function press(key, fromPhone) {
  const s = host.snapshot();
  const it0 = menu && menu.items[menu.i];
  if (fromPhone && key === "ok" && it0 && it0.home && !games) { sfx("nope"); return; }
  if (fromPhone && key === "back" && !menu && s.screen === "lobby") { sfx("nope"); return; }
  sfx(key === "ok" ? "select" : key === "back" ? "back" : "move");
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
  if (key === "back") { leave(); return; }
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
  if (laptop && e.keyCode === 8) return; // Backspace on a laptop shouldn't leave the game; Esc does
  const key = KEYS[e.keyCode];
  unlock(); // the first remote press allows sound
  music.unlock();
  if (!key) return;
  e.preventDefault();
  press(key);
});

// ---------- mouse (laptop) ----------
// Clicking does what moving the focus there and pressing OK would do.
document.addEventListener("click", (e) => {
  unlock();
  const t = e.target.closest("[data-opt],[data-btn],[data-seat]");
  if (menu) {
    if (t && t.dataset.opt !== undefined) { menu.i = Number(t.dataset.opt); press("ok"); }
    else if (!e.target.closest(".panel")) press("back");
    return;
  }
  const s = host.snapshot();
  if (s.screen === "lobby") {
    if (!t) return;
    lobbyFocus = t.dataset.btn !== undefined ? { area: "btns", i: Number(t.dataset.btn) } : { area: "seats", i: Number(t.dataset.seat) };
    press("ok");
  } else press("ok"); // during a game, a click opens the menu
});

// Fit the 1920×1080 screen into any window (a laptop); on the TV this is 1:1 and does nothing.
function fit() {
  const k = Math.min(innerWidth / 1920, innerHeight / 1080);
  const b = document.body;
  if (Math.abs(k - 1) < 0.02) { b.style.transform = ""; b.style.left = b.style.top = ""; return; }
  b.style.transform = `scale(${k})`;
  b.style.left = Math.max(0, (innerWidth - 1920 * k) / 2) + "px";
  b.style.top = Math.max(0, (innerHeight - 1080 * k) / 2) + "px";
}
addEventListener("resize", fit);
fit();
if (laptop) {
  document.documentElement.classList.add("laptop");
  addEventListener("keydown", (e) => { if (e.key === "f" || e.key === "F") (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); });
}

// ---------- start ----------
if (demo) {
  for (let i = 0; i < Number(params.get("seats") || 4); i++) host.addCpu();
  if (params.get("board")) host.setSetting("board", params.get("board"));
  if (params.get("draw")) host.setSetting("draw", params.get("draw"));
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
