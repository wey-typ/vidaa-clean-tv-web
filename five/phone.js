// Five Alight — phone page. Usually a controller: it shows your own hand and sends what you want to do; the TV
// (or laptop) decides everything. With ?host=1 this phone also runs the game itself for a phones-only game: then
// every phone draws the board and players tap squares directly.
import { connect, randomId, randomCode } from "./net.js?v=20270102";
import { hub } from "../games/bridge.js?v=20270102";
import { createHost, LEVELS, SETTING_CHOICES } from "./host.js?v=20270102e";
import { qrSvg } from "./qr.js";
import { createBoard } from "./phoneboard.js?v=20270102e";
import { TEAM, cardFace, cardWords, avatar, art, LANTERNS, icon, esc, isWild, isSnuff } from "./look.js?v=20270102e";
import { play, unlock, setSound, setMusic } from "./sound.js";
import { createPhoneMusic } from "../ytmusic/phone.js?v=20261227c";

// Any tap allows sound from then on.
document.addEventListener("pointerdown", unlock, { capture: true });

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const PHONE_URL = "https://wey-typ.github.io/vidaa-clean-tv-web/five/p.html";
const games = hub(); // inside the Games app: already connected, with a name
const KEEP = games ? "fivep.hub." : "fivep.";
const store = {
  get: (k) => { try { return localStorage.getItem(KEEP + k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(KEEP + k, v); } catch (e) { /* private mode */ } },
  del: (k) => { try { localStorage.removeItem(KEEP + k); } catch (e) { /* private mode */ } },
};

let id = store.get("id");
if (!id) { id = randomId(); store.set("id", id); }
let conn = null, st = null, joinedOnce = false, lostAt = null, lastTurnKey = null, wakeLock = null, helloSent = false;
let satOut = false;                // left the lobby, inside the Games app (elsewhere that goes to the join screen)
let screenless = false;           // the last state said there is no TV: draw the board here
const hosting = params.get("host") === "1";
let host = null, hostCode = null, hostConn = "connecting", refusals = 0;

for (const el of document.querySelectorAll(".lamp")) el.innerHTML = art("lantern-gold");
$("code").value = (params.get("c") || store.get("code") || "").toUpperCase().slice(0, 4);
$("name").value = store.get("name") || "";
const where = () => (screenless ? "the host" : "the TV");
// Inside the Games app one phone is the host: only it starts games, changes settings and works the TV's menus.
const boss = () => !games || !games.host || games.host.me;
const starter = () => (games && games.host && games.host.name) || where();
if (games) games.onHost = () => { if (st) onState(st); };

function show(name) {
  for (const s of ["join", "lobby", "hostlobby", "game"]) $(s).classList.toggle("on", s === name);
  if (name === "join" || name === "hostlobby") setPad("off");
  if (name !== "game") { $("pad").classList.remove("manual"); document.body.classList.remove("manual"); }
}

// The controller under the hand. Modes:
//   aim    — placing a card: the pad moves the light on the TV, A places, B goes back.
//   remote — the TV lobby or a TV menu: the pad works like the TV remote (OK and Back).
//   menu   — someone's turn, no TV menu open: only B, which opens the TV's game menu.
//   dim    — nothing to do.   off — hidden (phones-only games draw the board instead).
let padMode = "off";
function setPad(mode) {
  padMode = mode;
  const pad = $("pad");
  pad.classList.toggle("on", mode !== "off");
  pad.classList.toggle("live", mode === "aim" || mode === "remote");
  pad.classList.toggle("menu", mode === "menu");
  for (const b of pad.querySelectorAll(".dpad button")) b.disabled = !(mode === "aim" || mode === "remote");
  $("placebtn").disabled = !(mode === "aim" || mode === "remote");
  $("backbtn").disabled = !(mode === "aim" || mode === "remote" || mode === "menu");
  $("placebtn").textContent = mode === "remote" ? "OK" : "Place";
  $("backbtn").textContent = mode === "menu" ? "Menu" : "Back";
  $("padlabel").textContent = mode === "remote" ? "TV remote: move and choose on the TV screen." : mode === "menu" ? "Menu opens the game menu on the TV." : "";
}

function bar(text) { $("bar").textContent = text || ""; $("bar").classList.toggle("on", !!text); }

// To the game: through the relay, or straight into the host when this phone runs it.
function send(data) {
  if (host) host.onRelay({ type: "msg", from: id, data });
  else if (conn) conn.send({ data });
}

// ---------- joining someone else's game ----------
function join(code, name) {
  if (conn) conn.close();
  $("joinerr").textContent = "";
  bar("Connecting…");
  store.set("code", code); store.set("name", name);
  helloSent = false;
  conn = connect({
    code, role: "phone", id,
    onState: (s) => { if (s !== "open") { if (joinedOnce) bar("Reconnecting to " + where() + "…"); if (!lostAt) lostAt = Date.now(); } else { bar(""); lostAt = null; } },
    onReady: () => { joinedOnce = true; send({ t: "hello", name }); helloSent = true; },
    onMessage: (m) => { if (m.type === "msg" && m.data) onTv(m.data); },
    onRefused: (c) => {
      if (c === 4010) { bar(""); stop("Five Alight is open in another tab or browser on this phone."); return false; }
      if (c === 4008) { bar(""); stop("This game is full (12 players)."); return false; }
      if (c === 4004) {
        // The game's screen has gone (reload, or it was turned off). Keep trying for a while if we were playing.
        if (joinedOnce && (!lostAt || Date.now() - lostAt < 180000)) { bar(cap(where()) + " has disconnected. Waiting for it…"); return true; }
        bar(""); stop("No game with code " + code + ". Check the code and try again."); return false;
      }
      return true;
    },
  });
}
const cap = (x) => String(x).charAt(0).toUpperCase() + String(x).slice(1);

function stop(text) {
  if (conn) { conn.close(); conn = null; }
  joinedOnce = false;
  show("join");
  $("joinerr").textContent = text;
}

$("joinbtn").addEventListener("click", () => {
  unlock(); play("click");
  const name = $("name").value.trim();
  if (hosting) {
    if (!name) { $("joinerr").textContent = "Type your name."; $("name").focus(); return; }
    startHosting(name);
    return;
  }
  const code = $("code").value.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z]{4}$/.test(code)) { $("joinerr").textContent = "The code is 4 letters, shown on the screen or the host's phone."; return; }
  if (!name) { $("joinerr").textContent = "Type your name."; $("name").focus(); return; }
  join(code, name);
});
$("code").addEventListener("input", () => { $("code").value = $("code").value.toUpperCase().replace(/[^A-Z]/g, ""); });

// ---------- hosting a phones-only game ----------
function loadSave() { try { return JSON.parse(store.get("hostsave")); } catch (e) { return null; } }

function startHosting(name) {
  store.set("name", name);
  hostCode = store.get("hostcode") || randomCode();
  host = createHost({
    screenless: true,
    saved: loadSave(),
    save: (s) => store.set("hostsave", JSON.stringify(s)),
    send: (to, data) => {
      if (to === id) Promise.resolve().then(() => onTv(data)); // this phone's own player
      else if (conn) conn.send({ to, data });
    },
    onChange: () => queueRender(),
  });
  host.onRelay({ type: "join", from: id });
  send({ t: "hello", name });
  hostNetwork();
  keepAwake();
}

function hostNetwork() {
  store.set("hostcode", hostCode);
  conn = connect({
    code: hostCode, role: "tv",
    onState: (s) => { hostConn = s; bar(s === "open" ? "" : "Connecting to the game service…"); queueRender(); },
    onReady: () => { refusals = 0; host.broadcast(); },
    onMessage: (m) => host.onRelay(m),
    onRefused: (c) => {
      if (c !== 4009) return true;
      // The room is still held by this phone's previous page, or someone else has the code.
      refusals++;
      if (refusals > 8 && !host.snapshot().game) { conn.close(); hostCode = randomCode(); refusals = 0; hostNetwork(); return false; }
      return true;
    },
  });
}

function closeRoom() {
  if (conn) conn.close();
  conn = null; host = null;
  store.del("hostsave"); store.del("hostcode");
  setMusic(false);
  location.href = "./";
}

let renderQueued = false;
function queueRender() { if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); } }

// ---------- messages from the game ----------
// YouTube Music on the TV: the music button appears once the TV says it can play music.
let music = null;
function onTv(d) {
  if (d.t === "music") {
    if (host) return; // phones-only game: no TV to play on
    if (!music) music = createPhoneMusic({ send });
    music.onState(d.st);
    return;
  }
  if (d.t === "oops") { play("nope"); flash(d.code === "no-squares" ? "That card has nowhere to go." : "That didn't work. Try again."); return; }
  if (d.t !== "state") return;
  st = d;
  screenless = !!st.screenless;
  // Back in the lobby without a seat (e.g. joined during a game): ask for one once.
  if (st.screen === "lobby" && !st.seated && !st.kicked && !helloSent) { send({ t: "hello", name: store.get("name") }); helloSent = true; }
  if (st.screen !== "lobby") helloSent = false;
  render();
}

let flashTimer = null;
function flash(text) { $("hint").textContent = text; clearTimeout(flashTimer); flashTimer = setTimeout(render, 2200); }

// ---------- rendering ----------
function render() {
  if (!st) return;
  document.body.classList.toggle("screenless", screenless);
  if (host) { const s = host.snapshot(); setSound(s.settings.sound !== "off"); setMusic(s.settings.music !== "off"); }
  if (host && st.screen === "lobby") return renderHostLobby();
  if (st.screen === "lobby" || (!st.me && st.screen !== "lobby")) return renderLobby();
  show("game");
  const pub = st.pub, me = st.me;
  const turn = pub.seats[pub.turn];
  const mine = me.myTurn;
  if (mine && pub.n !== lastTurnKey) {
    lastTurnKey = pub.n;
    if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    play("turn");
  }
  if (screenless) boardSounds(pub);
  keepAwake();

  // Status: whose turn, and the team's lanterns.
  const myTeam = me.team;
  const lit = pub.lines.filter((l) => l.team === myTeam).length;
  const lamps = Array.from({ length: pub.need }, (_, k) => art(k < lit ? "lantern-gold" : "lantern-gold-unlit")).join("");
  let big, small;
  if (pub.over) {
    big = pub.over.draw ? "A draw" : pub.over.winner === myTeam ? "Your side wins!" : TEAM[pub.over.winner].name + " wins";
    small = host ? "Choose what's next below" : "Waiting for " + where();
  } else if (mine) {
    big = "Your turn";
    small = me.aiming ? (screenless ? "Tap a lit square to place" : "Move the light on the TV, then Place") : "Tap a card to play it";
  } else {
    big = esc(turn.name) + "'s turn";
    small = pub.aim ? (turn.kind === "cpu" ? "Playing " : "Placing ") + cardWords(pub.aim.card) : turn.away ? "Away" : "Choosing a card";
  }
  const who = pub.over ? null : turn;
  $("status").className = mine && !pub.over ? "mine" : "";
  $("status").style.setProperty("--tc", TEAM[myTeam].color); $("status").style.setProperty("--ti", TEAM[myTeam].ink);
  $("status").innerHTML = (who ? avatar(who.team, who.name, "", who.kind === "cpu") : `<div class="av face">${art(pub.over.draw ? "lantern-gold" : LANTERNS[pub.over.winner])}</div>`) +
    `<div><div class="big">${big}</div><div class="small">${small}</div></div>` +
    `<div id="lamps" aria-label="${TEAM[myTeam].name}: ${lit} of ${pub.need} lines">${lamps}</div>`;

  // Over
  if (pub.over) {
    $("over").innerHTML = pub.over.draw ? "<h1>Nobody could move</h1>" :
      `${art("trophy", "cup")}<h1>${pub.over.winner === myTeam ? "Your side lit the lanterns!" : TEAM[pub.over.winner].name + " lit the lanterns"}</h1>` +
      `<p class="dim">${host ? "" : games && boss() ? "Use the pad to choose what's next." : cap(starter()) + " can start another game."}</p>`;
  } else $("over").innerHTML = "";

  const aiming = !!(mine && me.aiming && pub.aim);

  // Phones-only: the board, with this card's squares lit.
  if (screenless) {
    drawStrip(pub);
    const legal = new Set(aiming ? pub.aim.targets : []);
    const spots = new Set(pub.aim && pub.aim.spots ? pub.aim.spots.filter((c) => !legal.has(c) && !(pub.aim.cpu && c === pub.aim.cell)) : []);
    board(pub.board).draw({ chips: pub.chips, lines: pub.lines, legal, spots,
      cursor: pub.aim && pub.aim.cpu ? pub.aim.cell : null, last: pub.last && pub.last.cell !== undefined ? pub.last.cell : null });
    $("boardwrap").style.display = "";
  }

  // TV games: hand and controller share one screen. The controller places cards, and drives the TV's menus.
  const remote = st.remote && !screenless && boss();
  setPad(screenless ? "off" : aiming ? "aim" : remote && st.tvMenu ? "remote" : pub.over ? "off" : remote ? "menu" : "dim");
  $("handwrap").style.display = pub.over ? "none" : "";
  // Manual draw: the Draw button is always there in these games, enabled only while you may draw.
  const manual = !!pub.manualDraw && !pub.over;
  const canDraw = !!me.canDraw && !me.drawPending && manual;
  document.body.classList.toggle("manual", manual);
  $("pad").classList.toggle("manual", manual && !screenless);
  for (const b of [$("drawbtn"), $("drawpad")]) {
    b.disabled = !canDraw;
    b.classList.toggle("ready", canDraw);
  }
  $("drawpad").textContent = me.drawPending ? "Wait" : "Draw";
  $("drawbtn").textContent = me.drawPending ? "Drawing…" : "Draw a card";

  const canSwap = mine && !pub.swapped;
  const sel = aiming ? pub.aim.card : null;
  let selDone = false;
  $("hand").innerHTML = me.hand.map((c, i) => {
    const dead = me.dead[i];
    const isSel = !selDone && c === sel && (selDone = true);
    const note = dead ? (canSwap ? "Swap" : "Dead") : "";
    return `<div class="card${dead ? " dead" : ""}${mine ? "" : " idle"}${isSel ? " sel" : ""}" data-i="${i}">${cardFace(c)}<div class="note">${note}</div></div>`;
  }).join("");
  $("passbox").classList.toggle("on", mine && me.plays === 0 && !pub.over);
  let hint = "";
  if (!pub.over && me.drawPending) hint = "Your card comes in a moment: the player before you has a few seconds to draw first.";
  else if (!pub.over && me.canDraw && !aiming) hint = "Press Draw. Once the next player draws, a card you haven't drawn is lost.";
  else if (!pub.over) {
    if (aiming) hint = aimHelp(sel) + (screenless ? " Tap a lit square." : " Use the pad, then Place.");
    else if (mine) hint = me.plays === 0 ? "None of your cards can be played." : screenless ? "Tap a card to see where it goes." : "Tap a card to play it. Its squares light up on the TV.";
    else hint = "Your cards. Plan your next move while you wait.";
  }
  $("hint").textContent = hint;
  renderHostBox(pub);
}

function aimHelp(card) {
  if (isWild(card)) return "Wild: any empty square.";
  if (isSnuff(card)) return "Snuff: pick a chip to remove.";
  return cardWords(card) + ": one of its two squares.";
}

// The board for phones-only games, built on first use.
let boardView = null, boardName = null;
function board(name = "lantern") {
  if (!boardView || boardName !== name) {
    // A fresh element, so the old one's tap listener goes with it.
    const old = $("pboard"), el = old.cloneNode(false);
    old.replaceWith(el);
    boardView = createBoard(el, onSquare, name);
    boardName = name;
  }
  return boardView;
}
function onSquare(cell) {
  if (!st || !st.me || !st.me.myTurn || !st.me.aiming || !st.pub.aim) return;
  if (!st.pub.aim.targets.includes(cell)) { play("nope"); return; }
  play("place", st.me.team);
  send({ t: "place", n: st.pub.n, cell });
}

// Who is playing, in turn order, for phones-only games (there's no TV to show it).
function drawStrip(pub) {
  $("pstrip").innerHTML = pub.seats.map((p, i) =>
    `<div class="p${i === pub.turn && !pub.over ? " now" : ""}">${avatar(p.team, p.name, "", p.kind === "cpu")}${esc(p.name)}</div>`).join("");
}

// With no TV, each phone plays the board sounds itself.
let soundN = null, soundLines = 0, soundOver = false;
function boardSounds(pub) {
  if (soundN === null) { soundN = pub.n; soundLines = pub.lines.length; soundOver = !!pub.over; return; }
  if (pub.n !== soundN && pub.last) {
    const l = pub.last;
    if (l.kind === "place" && !(pub.seats[l.seat] && pub.seats[l.seat].me)) play("place", l.team);
    else if (l.kind === "remove") play("snuff");
    else if (l.kind === "swap") play("swap");
  }
  if (pub.lines.length > soundLines && !pub.over) setTimeout(() => play("line"), 250);
  if (pub.over && !soundOver) play(pub.over.draw ? "swap" : "win");
  soundN = pub.n; soundLines = pub.lines.length; soundOver = !!pub.over;
}

// Choices only the host phone can make during a game: what to do about an away player, and what's next after a win.
function renderHostBox(pub) {
  const box = $("hostbox");
  if (!host) { box.innerHTML = ""; return; }
  const s = host.snapshot();
  let html = "";
  if (s.awayPrompt && s.awaySeat) {
    html = `<div class="box"><b>${esc(s.awaySeat.name)} is away${s.awayDraw ? " with a card to draw" : ""}</b><button data-h="wait">Keep waiting</button>` +
      `<button data-h="turn">${s.awayDraw ? "Computer draws for them now" : "Computer plays this turn"}</button><button data-h="until">Computer plays until they're back</button></div>`;
  } else if (pub.over) {
    html = `<div class="box"><button class="primary" data-h="again">Play again</button><button data-h="lobby">Back to the lobby</button></div>`;
  } else {
    html = `<button class="end" data-h="end">End this game</button>`;
  }
  if (box.innerHTML !== html) box.innerHTML = html;
}
$("hostbox").addEventListener("click", (e) => {
  const b = e.target.closest("[data-h]");
  if (!b || !host) return;
  play("click");
  const h = b.dataset.h;
  if (h === "wait" || h === "turn" || h === "until") host.awayChoice(h);
  else if (h === "again") host.playAgain();
  else if (h === "lobby") host.toLobby();
  else if (h === "end" && confirm("End this game for everyone and go back to the lobby?")) host.toLobby();
});

function renderLobby() {
  show("lobby");
  const l = st.lobby;
  if (st.screen !== "lobby") {
    $("lobbytitle").textContent = "A game is on";
    $("lobbytext").textContent = "You'll be able to join the next one.";
  } else if (st.kicked) {
    $("lobbytitle").textContent = "You're watching";
    $("lobbytext").textContent = cap(where()) + " took you out of this game. Tap below to join again.";
  } else if (st.seated) {
    const me = l.seats.find((s) => s.me), n = l.seats.length;
    $("lobbytitle").textContent = n > 3 && TEAM[me.team] ? "You're on " + TEAM[me.team].name : "You're in";
    $("lobbytext").textContent = !(st.remote && !screenless && boss()) ? "Waiting for " + starter() + " to start the game." : st.tvMenu ? "A menu is open on the TV. Use the pad." :
      n < 2 ? "Add a computer player, or wait for another phone." : n <= 3 ? n + " players, everyone for themselves" : n + " players, " + l.sides + " teams";
  } else if (satOut) {
    $("lobbytitle").textContent = "You're sitting out";
    $("lobbytext").textContent = "Tap below to join again.";
  } else {
    $("lobbytitle").textContent = "The game is full";
    $("lobbytext").textContent = "12 players at most.";
  }
  $("sitbtn").style.display = st.screen === "lobby" && !st.seated && (st.kicked || satOut) ? "" : "none";
  $("quitbtn").style.display = st.screen === "lobby" && st.seated ? "" : "none";
  const mayRun = st.remote && !screenless && boss() && (games || st.seated);
  setPad(mayRun && st.tvMenu && (games || st.screen === "lobby" || st.me) ? "remote" : "off");
  const solo = l.seats.length <= 3, mine = l.seats.find((s) => s.me);
  const big = mine && !solo ? LANTERNS[mine.team] || LANTERNS[0] : "lantern-gold";
  if ($("lobbylamp").dataset.a !== big) { $("lobbylamp").innerHTML = art(big); $("lobbylamp").dataset.a = big; }
  const canRun = st.screen === "lobby" && mayRun && !st.tvMenu;
  const ownTeam = !canRun && games && st.screen === "lobby" && st.seated && !boss() && !solo; // everyone may change their own team
  $("lobbyacts").style.display = canRun || ownTeam ? "" : "none";
  for (const b of $("lobbyacts").querySelectorAll("[data-act]")) {
    const a = b.dataset.act;
    b.style.display = (ownTeam && a !== "team") || (a === "team" && !mine) || ((a === "team" || a === "auto" || a === "sides") && solo) ? "none" : "";
    b.disabled = a === "start" ? l.seats.length < 2 : a === "cpu" ? l.seats.length >= 12 : a === "uncpu" ? !l.seats.some((s) => s.kind === "cpu") : false;
    if (a === "sides") b.textContent = "Teams: " + l.sides;
  }
  $("lobbylist").innerHTML = l.seats.map((s) => `<div class="row${s.me ? " me" : ""}">${avatar(s.team < 3 ? s.team : 0, s.name, "", s.kind === "cpu")}<span>${esc(s.name)}${s.me ? " (you)" : ""}</span>` +
    `<span class="tag">${s.kind === "cpu" ? "Computer" : s.away ? "Away" : solo ? "" : TEAM[s.team] ? TEAM[s.team].name : ""}</span></div>`).join("");
}

// ---------- the host phone's lobby ----------
const SETTING_ROWS = [
  ["need", "Lines to win", (v) => (v === "auto" ? "Auto" : v)],
  ["timer", "Turn timer", (v) => ({ off: "Off", soft: "Reminder", hard: "Strict" })[v] || v],
  ["secs", "Seconds per turn", (v) => v + " s"],
  ["standIn", "Offer computer for away players", (v) => (v ? "After " + v + " s" : "Never")],
  ["sound", "Sound effects", (v) => (v === "on" ? "On" : "Off")],
  ["music", "Music", (v) => (v === "on" ? "On" : "Off")],
  ["board", "Board", (v) => (v === "ordered" ? "Ordered" : "Lantern")],
  ["draw", "Drawing cards", (v) => (v === "manual" ? "Manual" : "Automatic")],
];

function renderHostLobby() {
  show("hostlobby");
  const s = host.snapshot();
  $("hcode").textContent = hostCode;
  const url = PHONE_URL + "?c=" + hostCode;
  if ($("hqr").dataset.url !== url) { $("hqr").innerHTML = qrSvg(url, 118); $("hqr").dataset.url = url; }
  $("hconn").textContent = hostConn === "open" ? "" : "Connecting to the game service…";
  const n = s.seats.length, solo = n <= 3;
  $("hcount").textContent = n === 1 ? "1 player. Add one more to start." : n + " players" + (solo ? "" : ", " + s.sides + " teams");
  $("hseats").innerHTML = s.seats.map((x) => {
    const team = !solo && x.team < 3 ? `<button class="pill team" style="--tc:${TEAM[x.team].color};--ti:${TEAM[x.team].ink}" data-team="${x.id}">${TEAM[x.team].name}</button>` : "";
    const level = x.kind === "cpu" ? `<button class="pill" data-level="${x.id}">${cap(x.level)}</button>` : "";
    const remove = x.id === id ? "" : `<button class="x" data-remove="${x.id}" aria-label="Remove ${esc(x.name)}">✕</button>`;
    return `<div class="row${x.id === id ? " me" : ""}">${avatar(x.team < 3 ? x.team : 0, x.name, "", x.kind === "cpu")}<span class="nm">${esc(x.name)}${x.id === id ? " (you)" : x.away ? " (away)" : ""}</span>${level}${team}${remove}</div>`;
  }).join("");
  $("hauto").style.display = $("hsides").style.display = n > 3 ? "" : "none";
  $("hsides").textContent = "Sides: " + s.sides;
  $("hsetlist").innerHTML = SETTING_ROWS.map(([k, label, fmt]) => `<button class="setrow" data-set="${k}"><span>${label}</span><span>${fmt(s.settings[k])}</span></button>`).join("");
  $("hmsg").textContent = s.message || (n >= 2 ? s.problem || "" : "");
  keepAwake();
}

$("hseats").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || !host) return;
  play("click");
  if (b.dataset.team) host.cycleTeam(b.dataset.team, 1);
  else if (b.dataset.level) { const x = host.snapshot().seats.find((q) => q.id === b.dataset.level); host.setLevel(x.id, LEVELS[(LEVELS.indexOf(x.level) + 1) % 3]); }
  else if (b.dataset.remove) host.removeSeat(b.dataset.remove);
});
$("hsetlist").addEventListener("click", (e) => {
  const b = e.target.closest("[data-set]");
  if (!b || !host) return;
  play("click");
  const k = b.dataset.set, ch = SETTING_CHOICES[k], cur = ch.indexOf(host.snapshot().settings[k]);
  host.setSetting(k, ch[(cur + 1) % ch.length]);
});
$("haddcpu").addEventListener("click", () => { play("click"); host && host.addCpu(); });
$("hauto").addEventListener("click", () => { play("click"); host && host.autoTeams(); });
$("hsides").addEventListener("click", () => { play("click"); host && host.setTeams(host.snapshot().sides === 2 ? 3 : 2); });
$("hstart").addEventListener("click", () => { play("select"); host && host.start(); });
$("hclose").addEventListener("click", () => { play("back"); if (confirm("Close the room? Everyone in it will be disconnected.")) closeRoom(); });

// ---------- input ----------
$("hand").addEventListener("click", (e) => {
  const el = e.target.closest(".card");
  if (!el || !st || !st.me || !st.me.myTurn) return;
  const i = Number(el.dataset.i), card = st.me.hand[i];
  if (st.me.dead[i]) { if (!st.pub.swapped) { play("swap"); send({ t: "dead", card, n: st.pub.n }); } else play("nope"); return; }
  play("pick");
  send({ t: "pick", card, n: st.pub.n });
});
for (const b of document.querySelectorAll(".dpad [data-d]")) {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (padMode === "remote") send({ t: "key", k: b.dataset.d });
    else if (padMode === "aim") send({ t: "dir", d: b.dataset.d });
    else return;
    play("tick"); if (navigator.vibrate) navigator.vibrate(8);
  });
}
$("placebtn").addEventListener("click", () => {
  if (!st) return;
  if (padMode === "remote") { play("select"); send({ t: "key", k: "ok" }); return; }
  if (padMode !== "aim") return;
  play("place", st.me.team); send({ t: "place", n: st.pub.n });
});
$("backbtn").addEventListener("click", () => {
  play("back");
  if (padMode === "remote" || padMode === "menu") send({ t: "key", k: "back" });
  else if (padMode === "aim") send({ t: "back" });
});
for (const b of [$("drawbtn"), $("drawpad")]) b.addEventListener("click", () => { play("pick"); if (navigator.vibrate) navigator.vibrate(20); send({ t: "draw" }); });
$("passbtn").addEventListener("click", () => { if (!st) return; play("click"); send({ t: "pass", n: st.pub.n }); });
$("lobbyacts").addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b && !b.disabled) { play(b.dataset.act === "start" ? "select" : "click"); send({ t: "lobby", act: b.dataset.act }); } });
$("quitbtn").addEventListener("click", () => { play("back"); send({ t: "quit" }); if (games) { satOut = true; return; } if (conn) conn.close(); conn = null; joinedOnce = false; show("join"); });
$("sitbtn").addEventListener("click", () => { play("click"); satOut = false; send({ t: "sit", name: store.get("name") }); });

// Keep the screen on during a game, and all the time on the host phone (where the browser allows it).
async function keepAwake() {
  if (wakeLock || !navigator.wakeLock || document.visibilityState !== "visible") return;
  try { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => (wakeLock = null)); } catch (e) { /* not allowed yet */ }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") { if (conn) conn.wake(); if (host || (st && st.screen !== "lobby")) keepAwake(); }
});

// ---------- start ----------
if (games) join("", games.me.name);
else show("join");
if (games) { /* no join screen */ } else if (hosting) {
  // This phone will run the game. The join screen asks only for a name.
  $("codebox").style.display = "none";
  $("joinbtn").textContent = "Open a room";
  document.querySelector("#join .hero p").textContent = "This phone runs a game for phones only. Everyone sees the board on their own phone. Others join with the code you'll get.";
  // Coming back to a room this phone was running (reload, or the browser was closed): reopen it straight away.
  if (store.get("hostcode") && $("name").value && loadSave()) startHosting($("name").value);
} else {
  const autoCode = $("code").value;
  // Coming back to the same game (page reload, phone woke up, scanned again): rejoin straight away.
  if (/^[A-HJ-NP-Z]{4}$/.test(autoCode) && $("name").value && store.get("code") === autoCode) join(autoCode, $("name").value);
}

// Layout check without a TV: ?demo=hand | aim | wait | lobby | board
if (params.get("demo")) {
  const d = params.get("demo");
  const seats = [{ name: "Ana", kind: "phone", team: 0, count: 6, me: true }, { name: "Lumen", kind: "cpu", level: "hard", team: 1, count: 6 },
    { name: "Ben", kind: "phone", team: 0, count: 6 }, { name: "Wisp", kind: "cpu", level: "normal", team: 1, count: 6 }];
  const mine = d !== "wait";
  const chips = Array(100).fill(-1);
  [12, 13, 23, 34, 45, 56, 61, 72].forEach((c, k) => (chips[c] = k % 2));
  st = { t: "state", screen: d === "lobby" ? "lobby" : "game", seated: true, screenless: d === "board", remote: true, tvMenu: null,
    lobby: { seats: seats.map((s) => ({ ...s, away: false })), sides: 2 },
    pub: { seats, teams: 2, need: 2, chips, lines: [{ team: 0, cells: [] }], turn: mine ? 0 : 1, n: 9, swapped: false, over: null,
      last: { kind: "place", cell: 72, seat: 1, team: 1 },
      aim: d === "aim" || d === "board" ? { card: "7H", targets: [28], spots: [28, 61], cell: 28 } : d === "wait" ? { card: "7H" } : null },
    me: { seat: 0, hand: ["7H", "JD", "QS", "2C", "JS", "TD", "5D"], dead: [false, false, false, true, false, false, false], myTurn: mine, team: 0, plays: 5, aiming: d === "aim" || d === "board", canDraw: d === "wait" } };
  if (d === "board") st.pub.board = "ordered";
  st.pub.manualDraw = true;
  screenless = st.screenless;
  render();
}
