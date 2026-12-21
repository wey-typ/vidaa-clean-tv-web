// Five Alight — phone page. A controller: shows your own hand, sends what you want to do; the TV decides everything.
import { connect, randomId } from "./net.js";
import { TEAM, cardFace, cardWords, chip, avatar, icon, esc, isWild, isSnuff } from "./look.js";
import { play, unlock } from "./sound.js";

// Any tap allows sound from then on.
document.addEventListener("pointerdown", unlock, { capture: true });

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const store = {
  get: (k) => { try { return localStorage.getItem("fivep." + k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem("fivep." + k, v); } catch (e) { /* private mode */ } },
};

let id = store.get("id");
if (!id) { id = randomId(); store.set("id", id); }
let conn = null, st = null, joinedOnce = false, lostAt = null, lastTurnKey = null, wakeLock = null, helloSent = false;

for (const el of document.querySelectorAll(".lamp")) el.innerHTML = icon("lantern");
$("code").value = (params.get("c") || store.get("code") || "").toUpperCase().slice(0, 4);
$("name").value = store.get("name") || "";

function show(name) {
  for (const s of ["join", "lobby", "game"]) $(s).classList.toggle("on", s === name);
}

function bar(text) { $("bar").textContent = text || ""; $("bar").classList.toggle("on", !!text); }

function send(data) { if (conn) conn.send({ data }); }

// ---------- joining ----------
function join(code, name) {
  if (conn) conn.close();
  $("joinerr").textContent = "";
  bar("Connecting…");
  store.set("code", code); store.set("name", name);
  helloSent = false;
  conn = connect({
    code, role: "phone", id,
    onState: (s) => { if (s !== "open") { if (joinedOnce) bar("Reconnecting to the TV…"); if (!lostAt) lostAt = Date.now(); } else { bar(""); lostAt = null; } },
    onReady: () => { joinedOnce = true; send({ t: "hello", name }); helloSent = true; },
    onMessage: (m) => { if (m.type === "msg" && m.data) onTv(m.data); },
    onRefused: (c) => {
      if (c === 4010) { bar(""); stop("Five Alight is open in another tab or browser on this phone."); return false; }
      if (c === 4008) { bar(""); stop("This game is full (12 players)."); return false; }
      if (c === 4004) {
        // The TV has gone (reload, or it was turned off). Keep trying for a while if we were playing.
        if (joinedOnce && (!lostAt || Date.now() - lostAt < 180000)) { bar("The TV has disconnected. Waiting for it…"); return true; }
        bar(""); stop("No game with code " + code + ". Check the code on the TV."); return false;
      }
      return true;
    },
  });
}

function stop(text) {
  if (conn) { conn.close(); conn = null; }
  joinedOnce = false;
  show("join");
  $("joinerr").textContent = text;
}

$("joinbtn").addEventListener("click", () => {
  unlock(); play("click");
  const code = $("code").value.trim().toUpperCase();
  const name = $("name").value.trim();
  if (!/^[A-HJ-NP-Z]{4}$/.test(code)) { $("joinerr").textContent = "The code is 4 letters, shown on the TV."; return; }
  if (!name) { $("joinerr").textContent = "Type your name."; $("name").focus(); return; }
  join(code, name);
});
$("code").addEventListener("input", () => { $("code").value = $("code").value.toUpperCase().replace(/[^A-Z]/g, ""); });

// ---------- messages from the TV ----------
function onTv(d) {
  if (d.t === "oops") { play("nope"); flash(d.code === "no-squares" ? "That card has nowhere to go." : "That didn't work. Try again."); return; }
  if (d.t !== "state") return;
  st = d;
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
  keepAwake();

  // Status: whose turn, and the team's lanterns.
  const myTeam = me.team;
  const lit = pub.lines.filter((l) => l.team === myTeam).length;
  const lamps = Array.from({ length: pub.need }, (_, k) => icon("lantern", k < lit ? "lit" : "")).join("");
  let big, small;
  if (pub.over) {
    big = pub.over.draw ? "A draw" : pub.over.winner === myTeam ? "Your side wins!" : TEAM[pub.over.winner].name + " wins";
    small = "Waiting for the TV";
  } else if (mine) { big = "Your turn"; small = me.aiming ? "Move the light on the TV, then Place" : "Tap a card to play it"; }
  else { big = esc(turn.name) + "'s turn"; small = pub.aim ? (turn.kind === "cpu" ? "Playing " : "Placing ") + cardWords(pub.aim.card) : turn.away ? "Away" : "Choosing a card"; }
  const who = pub.over ? null : turn;
  $("status").className = mine && !pub.over ? "mine" : "";
  $("status").style.setProperty("--tc", TEAM[myTeam].color); $("status").style.setProperty("--ti", TEAM[myTeam].ink);
  $("status").innerHTML = (who ? avatar(who.team, who.name) : avatar(pub.over.draw ? myTeam : pub.over.winner, "★")) +
    `<div><div class="big">${big}</div><div class="small">${small}</div></div>` +
    `<div id="lamps" aria-label="${TEAM[myTeam].name}: ${lit} of ${pub.need} lines">${lamps}</div>`;

  // Over
  if (pub.over) {
    $("over").innerHTML = pub.over.draw ? "<h1>Nobody could move</h1>" :
      `${avatar(pub.over.winner, TEAM[pub.over.winner].name)}<h1>${pub.over.winner === myTeam ? "Your side lit the lanterns!" : TEAM[pub.over.winner].name + " lit the lanterns"}</h1><p class="dim">The TV can start another game.</p>`;
  } else $("over").innerHTML = "";

  // Hand and controller share one screen. The controller only works while a card is being placed.
  const aiming = !!(mine && me.aiming && pub.aim);
  $("pad").classList.toggle("on", !pub.over);
  $("pad").classList.toggle("live", aiming);
  for (const b of document.querySelectorAll("#pad button")) b.disabled = !aiming;
  $("handwrap").style.display = pub.over ? "none" : "";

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
  if (!pub.over) {
    if (aiming) hint = aimHelp(sel) + " Use the pad, then Place.";
    else if (mine) hint = me.plays === 0 ? "None of your cards can be played." : "Tap a card to play it. Its squares light up on the TV.";
    else hint = "Your cards. Plan your next move while you wait.";
  }
  $("hint").textContent = hint;
}

function aimHelp(card) {
  if (isWild(card)) return "Wild: any empty square.";
  if (isSnuff(card)) return "Snuff: pick a chip to remove.";
  return cardWords(card) + ": one of its two squares.";
}

function renderLobby() {
  show("lobby");
  const l = st.lobby;
  if (st.screen !== "lobby") {
    $("lobbytitle").textContent = "A game is on";
    $("lobbytext").textContent = "You'll be able to join the next one.";
  } else if (st.kicked) {
    $("lobbytitle").textContent = "You're watching";
    $("lobbytext").textContent = "The TV took you out of this game. Tap below to join again.";
  } else if (st.seated) {
    $("lobbytitle").textContent = "You're in";
    $("lobbytext").textContent = "Waiting for the TV to start the game.";
  } else {
    $("lobbytitle").textContent = "The game is full";
    $("lobbytext").textContent = "12 players at most.";
  }
  $("sitbtn").style.display = st.screen === "lobby" && st.kicked ? "" : "none";
  $("quitbtn").style.display = st.screen === "lobby" && st.seated ? "" : "none";
  const solo = l.seats.length <= 3;
  $("lobbylist").innerHTML = l.seats.map((s) => `<div class="row${s.me ? " me" : ""}">${avatar(s.team < 3 ? s.team : 0, s.name)}<span>${esc(s.name)}${s.me ? " (you)" : ""}</span>` +
    `<span class="tag">${s.kind === "cpu" ? "Computer" : s.away ? "Away" : solo ? "" : TEAM[s.team] ? TEAM[s.team].name : ""}</span></div>`).join("");
}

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
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); send({ t: "dir", d: b.dataset.d }); play("tick"); if (navigator.vibrate) navigator.vibrate(8); });
}
$("placebtn").addEventListener("click", () => { if (!st) return; play("place", st.me.team); send({ t: "place", n: st.pub.n }); });
$("backbtn").addEventListener("click", () => { play("back"); send({ t: "back" }); });
$("passbtn").addEventListener("click", () => { if (!st) return; play("click"); send({ t: "pass", n: st.pub.n }); });
$("quitbtn").addEventListener("click", () => { play("back"); send({ t: "quit" }); if (conn) conn.close(); conn = null; joinedOnce = false; show("join"); });
$("sitbtn").addEventListener("click", () => { play("click"); send({ t: "sit", name: store.get("name") }); });

// Keep the screen on during a game (where the browser allows it).
async function keepAwake() {
  if (wakeLock || !navigator.wakeLock || document.visibilityState !== "visible") return;
  try { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => (wakeLock = null)); } catch (e) { /* not allowed yet */ }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") { if (conn) conn.wake(); if (st && st.screen !== "lobby") keepAwake(); }
});

// ---------- start ----------
show("join");
const autoCode = $("code").value;
// Coming back to the same game (page reload, phone woke up, scanned again): rejoin straight away.
if (/^[A-HJ-NP-Z]{4}$/.test(autoCode) && $("name").value && store.get("code") === autoCode) join(autoCode, $("name").value);

// Layout check without a TV: ?demo=hand | aim | wait | lobby
if (params.get("demo")) {
  const d = params.get("demo");
  const seats = [{ name: "Ana", kind: "phone", team: 0, count: 6, me: true }, { name: "Lumen", kind: "cpu", level: "hard", team: 1, count: 6 },
    { name: "Ben", kind: "phone", team: 0, count: 6 }, { name: "Wisp", kind: "cpu", level: "normal", team: 1, count: 6 }];
  const mine = d !== "wait";
  st = { t: "state", screen: d === "lobby" ? "lobby" : "game", seated: true,
    lobby: { seats: seats.map((s) => ({ ...s, away: false })), sides: 2 },
    pub: { seats, teams: 2, need: 2, lines: [{ team: 0, cells: [] }], turn: mine ? 0 : 1, n: 9, swapped: false, over: null,
      aim: d === "aim" ? { card: "JD" } : d === "wait" ? { card: "7H" } : null },
    me: { seat: 0, hand: ["7H", "JD", "QS", "2C", "JS", "TD"], dead: [false, false, false, true, false, false], myTurn: mine, team: 0, plays: 5, aiming: d === "aim" } };
  render();
}
