// The game host that runs on the TV: lobby, seats, settings, turns, computer players, away players, timers.
// No DOM and no network here: messages go out through `send(phoneId, data)`, so the whole protocol runs in tests.
import * as R from "./rules.js";
import { chooseMove, applyMove } from "./ai.js";
import { nearest, step } from "./cursor.js";

export const TEAM_NAMES = ["Amber", "Jade", "Violet"];
export const LEVELS = ["easy", "normal", "hard"];
export const MAX_SEATS = 12;
export const DEFAULT_SETTINGS = { need: "auto", timer: "off", secs: 60, standIn: 20, sound: "on", music: "on", draw: "auto", board: "lantern" };
export const SETTING_CHOICES = {
  need: ["auto", 1, 2, 3], timer: ["off", "soft", "hard"], secs: [30, 60, 90], standIn: [10, 20, 45, 0], sound: ["on", "off"], music: ["on", "off"],
  draw: ["auto", "manual"], board: ["lantern", "ordered"],
};
// Settings that shape a game itself: they change only in the lobby, and the game keeps what it started with.
export const LOBBY_ONLY = ["draw", "board"];
const KEY_NAMES = ["up", "down", "left", "right", "ok", "back"];
const CPU_NAMES = ["Lumen", "Wisp", "Ember", "Moth", "Flint", "Nova", "Pip", "Juno", "Orbit", "Sol", "Kit", "Rook"];

const cleanName = (n) => String(n || "").replace(/[\u0000-\u001f<>&"]/g, "").trim().slice(0, 14) || "Player";

export function createHost(opts) {
  const send = opts.send;
  const onChange = opts.onChange || (() => {});
  const save = opts.save || (() => {});
  const schedule = opts.schedule || ((fn, ms) => setTimeout(fn, ms));
  const cancel = opts.cancel || ((t) => clearTimeout(t));
  const now = opts.now || (() => Date.now());
  const rng = opts.rng || Math.random;
  const cpuDelay = opts.cpuDelay ?? 1500;
  const aimShow = opts.aimShow ?? 900;
  const saved = opts.saved || {};
  const screenless = !!opts.screenless;  // phones-only game: every phone shows the board itself
  const anyPhone = !!opts.anyPhone;        // Games app: only its host's phone gets this far, and it may run things without a seat
  const onKey = opts.onKey || null;        // a phone used as a remote: its key presses go to the TV's menus
  let tvMenu = null;                       // which TV menu is open, so phones know their pad drives it

  let seats = saved.seats || [];          // lobby seats: {id, name, kind, level, team}
  let settings = { ...DEFAULT_SETTINGS, ...(saved.settings || {}) };
  let teamsPref = saved.teamsPref || 2;
  let game = saved.game || null;
  let screen = game ? (game.over ? "over" : "game") : "lobby";
  let standIn = new Set(saved.standIn || []);
  const kicked = new Set(saved.kicked || []);
  let aim = null;                          // {card, cell, targets, spots, cpu}
  let cursorHome = 44;
  const online = new Set();
  // Inside the Games app people come and go between games, so the lobby must not fill up with those who have left.
  // here: the phones connected as we open (others lose their saved lobby seat); lobbyAway: ms an absent phone keeps its seat.
  const lobbyAway = opts.lobbyAway || 0, awaySince = new Map();
  let sweepTimer = null;
  if (screen === "lobby" && opts.here && opts.here.length) seats = seats.filter((s) => s.kind !== "phone" || opts.here.includes(s.id));
  let message = null;
  let timers = { cpu: null, away: null, clock: null };
  let turnKey = null, awayPrompt = false, deadline = null, deadlineN = null, oneTurn = false;
  // Manual draw. A player who just placed gets GRACE ms to press Draw before anyone after them can draw
  // (a later draw waits out the grace instead of closing their window early). An away player's open draw
  // holds the others' draws until they're back, or until the table lets the computer draw for them.
  const GRACE = opts.drawGrace ?? 3000;
  let opened = {};                 // seat -> when its draw opened
  const wanted = new Set();        // seats whose draw should happen as soon as it's allowed
  let drawTimer = null, drawAway = null, drawAwayTimer = null, drawPrompt = false;

  const seatIndex = (id) => (game ? game.seats.findIndex((s) => s.id === id) : -1);
  const current = () => (game && !game.over ? game.seats[game.turn] : null);
  const isAway = (s) => s.kind === "phone" && !online.has(s.id);
  const byComputer = (s) => s.kind === "cpu" || standIn.has(s.id) || oneTurn;

  function sides() {
    const n = seats.length;
    if (n <= 3) return Math.max(n, 2);
    const opts2 = R.teamOptions(n);
    return opts2.includes(teamsPref) ? teamsPref : opts2[0] || teamsPref;
  }

  function teamCounts(t = sides()) {
    const c = Array(t).fill(0);
    for (const s of seats) if (s.team < t) c[s.team]++;
    return c;
  }

  function balancedTeam() {
    const c = teamCounts(teamsPref === 3 ? 3 : 2);
    return c.indexOf(Math.min(...c));
  }

  // ---- outgoing ----
  function stateFor(id) {
    const lobby = {
      seats: seats.map((s) => ({ name: s.name, kind: s.kind, level: s.level || null, team: s.team, away: isAway(s), me: s.id === id })),
      sides: sides(), settings,
    };
    const out = { t: "state", screen, lobby, teamNames: TEAM_NAMES, seated: seats.some((s) => s.id === id), kicked: kicked.has(id), screenless,
      remote: !!onKey, tvMenu };
    if (game) {
      const pub = R.publicView(game);
      pub.seats.forEach((p, i) => { p.away = isAway(game.seats[i]); p.me = game.seats[i].id === id; p.stand = standIn.has(game.seats[i].id); });
      pub.aim = aim ? { card: aim.card, cell: aim.cell, targets: aim.targets, spots: aim.spots, cpu: !!aim.cpu } : null;
      pub.deadline = deadline ? Math.max(0, deadline - now()) : null;
      pub.awayPrompt = awayPrompt || drawPrompt;
      const aw = awaySeatNow();
      pub.away = aw ? { name: aw.name, draw: !awayPrompt && drawPrompt } : null;
      out.pub = pub;
      const i = seatIndex(id);
      if (i >= 0) {
        out.me = { ...R.privateView(game, i), myTurn: !game.over && game.turn === i && !byComputer(game.seats[i]),
          team: game.seats[i].team, plays: R.legalPlays(game, i).length, aiming: !!(aim && !aim.cpu && game.turn === i),
          drawPending: wanted.has(i) && R.canDraw(game, i) };
      }
    }
    return out;
  }

  function broadcast() {
    for (const id of online) send(id, stateFor(id));
  }

  function sweepLobby() {
    if (sweepTimer) { cancel(sweepTimer); sweepTimer = null; }
    if (!lobbyAway) return;
    const away = screen === "lobby" ? seats.filter(isAway) : [];
    for (const id of [...awaySince.keys()]) if (!away.some((s) => s.id === id)) awaySince.delete(id);
    for (const s of away) if (!awaySince.has(s.id)) awaySince.set(s.id, now());
    const gone = away.filter((s) => now() - awaySince.get(s.id) >= lobbyAway);
    if (gone.length) seats = seats.filter((s) => !gone.includes(s));
    const left = away.filter((s) => !gone.includes(s)).map((s) => awaySince.get(s.id) + lobbyAway - now());
    if (left.length) sweepTimer = schedule(() => { sweepTimer = null; changed(); }, Math.min(...left));
  }

  function changed() {
    sweepLobby();
    settleDraws();
    save({ seats, settings, teamsPref, game, standIn: [...standIn], kicked: [...kicked] });
    scheduleTurn();
    broadcast();
    onChange();
  }

  // ---- turn engine ----
  function clearTimers() {
    for (const k of Object.keys(timers)) if (timers[k]) { cancel(timers[k]); timers[k] = null; }
  }

  function scheduleTurn() {
    if (!game || game.over) {
      if (game && game.over) screen = "over";
      clearTimers(); turnKey = null; awayPrompt = false; deadline = null;
      return;
    }
    const s = current();
    const key = [game.n, game.turn, byComputer(s), isAway(s)].join("|");
    if (key === turnKey) return;
    turnKey = key;
    clearTimers();
    awayPrompt = false;
    if (byComputer(s)) { timers.cpu = schedule(cpuStep, cpuDelay); deadline = null; return; }
    if (isAway(s)) {
      deadline = null;
      if (settings.standIn) timers.away = schedule(() => { awayPrompt = true; broadcast(); onChange(); }, settings.standIn * 1000);
      return;
    }
    if (settings.timer !== "off") {
      if (deadlineN !== game.n || !deadline) { deadline = now() + settings.secs * 1000; deadlineN = game.n; }
      timers.clock = schedule(onClock, Math.max(0, deadline - now()));
    } else deadline = null;
  }

  function onClock() {
    timers.clock = null;
    if (!game || game.over || settings.timer !== "hard") return;
    aim = null;
    oneTurn = true; // the computer plays this one turn
    turnKey = null;
    changed();
  }

  function cpuStep() {
    timers.cpu = null;
    if (!game || game.over) return;
    const s = current(), seat = game.turn, n = game.n;
    const level = s.kind === "cpu" ? s.level || "normal" : oneTurn && settings.timer === "hard" ? "easy" : "normal";
    const move = chooseMove(game, seat, level, rng);
    if (move.type !== "play") { doMove(seat, move, true); return; }
    aim = { card: move.card, cell: move.cell, targets: [move.cell], spots: spotsFor(move.card, [move.cell]), cpu: true };
    broadcast(); onChange();
    timers.cpu = schedule(() => { timers.cpu = null; if (game && game.n === n) doMove(seat, move, true); }, aimShow);
  }

  function doMove(seat, move, byCpu) {
    try {
      game = applyMove(game, seat, move, rng);
      // The computer playing for a person (away, or the strict timer) draws for them too.
      if (byCpu && R.canDraw(game, seat)) wanted.add(seat);
    } catch (e) {
      const s = game.seats[seat];
      if (s.kind === "phone") send(s.id, { t: "oops", code: e.message });
      return false;
    }
    if (move.type === "play") cursorHome = move.cell;
    if (move.type !== "swap") { aim = null; oneTurn = false; }
    turnKey = null; // same turn after a swap, but the next step still needs scheduling
    changed();
    return true;
  }

  // Where a card belongs on the board: both of its squares, even one already taken, so players can see them.
  // Jacks have no squares of their own, so their spots are just the legal targets.
  function spotsFor(card, targets) {
    const own = R.cellsFor(card, game);
    return own.length ? own.slice() : targets.slice();
  }

  // ---- manual draw: grace, computers, away players ----
  const drawsForThem = (i) => game.seats[i].kind === "cpu" || standIn.has(game.seats[i].id);
  function awaySeatNow() {
    if (drawPrompt && !awayPrompt && game && drawAway !== null) return game.seats[drawAway];
    return current() && isAway(current()) ? current() : null;
  }
  function clearDrawAway() {
    if (drawAwayTimer) { cancel(drawAwayTimer); drawAwayTimer = null; }
    drawAway = null; drawPrompt = false;
  }

  // Run every draw that's allowed now. A wanted draw waits while an older open draw is still in its grace,
  // or belongs to an away player. Then it happens, closing the older windows as the rules say.
  function settleDraws() {
    if (drawTimer) { cancel(drawTimer); drawTimer = null; }
    if (!game || !game.manualDraw || game.over) { opened = {}; wanted.clear(); clearDrawAway(); return; }
    const owed0 = game.owed || [];
    for (const k of Object.keys(opened)) if (!owed0.includes(Number(k))) delete opened[k];
    for (const i of owed0) if (opened[i] === undefined) opened[i] = now();
    for (const i of [...wanted]) if (!owed0.includes(i)) wanted.delete(i);
    for (const i of owed0) if (drawsForThem(i)) wanted.add(i);
    let next = Infinity, blocker = null;
    for (let progress = true; progress;) {
      progress = false; next = Infinity; blocker = null;
      const owed = game.owed || [];
      for (let k = 0; k < owed.length; k++) {
        const i = owed[k];
        if (!wanted.has(i)) continue;
        let wait = 0, held = null;
        for (const b of owed.slice(0, k)) {
          if (isAway(game.seats[b]) && !drawsForThem(b) && !wanted.has(b)) { held = b; break; }
          wait = Math.max(wait, opened[b] + GRACE - now());
        }
        if (held !== null) { if (blocker === null) blocker = held; continue; }
        if (wait > 0) { next = Math.min(next, wait); continue; }
        game = R.draw(game, i, rng);
        wanted.delete(i);
        progress = true;
        break;
      }
    }
    if (next < Infinity) drawTimer = schedule(() => { drawTimer = null; changed(); }, next);
    // An away player holding up the others: after the usual wait, ask the table what to do.
    if (blocker === null) { clearDrawAway(); return; }
    if (blocker !== drawAway) {
      clearDrawAway();
      drawAway = blocker;
      if (settings.standIn) drawAwayTimer = schedule(() => { drawAwayTimer = null; drawPrompt = true; broadcast(); onChange(); }, settings.standIn * 1000);
    }
  }

  // ---- incoming from the relay ----
  function onRelay(m) {
    if (m.type === "join" && game && game.manualDraw) {
      // Back from a dropped connection: a fresh grace to press Draw.
      const i = seatIndex(m.from);
      if (i >= 0 && (game.owed || []).includes(i)) opened[i] = now();
    }
    if (m.type === "join") { online.add(m.from); if (seatIndex(m.from) >= 0 || seats.some((s) => s.id === m.from)) changed(); return; }
    if (m.type === "leave") { online.delete(m.from); if (aim && !aim.cpu && current() && current().id === m.from) aim = null; changed(); return; }
    if (m.type === "msg" && m.data && typeof m.data === "object") onPhone(m.from, m.data);
  }

  function seatPhone(id, name) {
    if (seats.some((s) => s.id === id) || screen !== "lobby" || seats.length >= MAX_SEATS) return;
    seats.push({ id, name, kind: "phone", team: balancedTeam() });
  }

  function onPhone(id, d) {
    online.add(id);
    if (d.t === "hello") {
      const name = cleanName(d.name);
      standIn.delete(id);
      const lobbySeat = seats.find((s) => s.id === id);
      if (lobbySeat) lobbySeat.name = name;
      if (game) { const i = seatIndex(id); if (i >= 0) game.seats[i].name = name; }
      if (!lobbySeat && !kicked.has(id)) seatPhone(id, name);
      changed();
      return;
    }
    if (d.t === "sit") { kicked.delete(id); seatPhone(id, cleanName(d.name)); changed(); return; }
    if (d.t === "quit" && screen === "lobby") { removeSeat(id); return; }
    // A seated phone used as a remote for the TV's lobby, settings and menus.
    if (d.t === "key") {
      if (onKey && KEY_NAMES.includes(d.k) && (anyPhone || seats.some((s) => s.id === id) || seatIndex(id) >= 0)) onKey(d.k);
      return;
    }
    // The lobby's buttons on a seated phone, when a TV runs the game.
    if (d.t === "lobby") { if (onKey && screen === "lobby" && (anyPhone || seats.some((s) => s.id === id))) lobbyAct(id, d.act); return; }
    if (!game || game.over) return;
    const i = seatIndex(id);
    // Manual draw: allowed out of turn, until a later player draws.
    if (d.t === "draw") {
      if (i >= 0 && R.canDraw(game, i)) { wanted.add(i); changed(); }
      return;
    }
    if (i < 0 || game.turn !== i || byComputer(game.seats[i])) return;
    if (d.n !== undefined && d.n !== game.n) return; // stale
    if (d.t === "pick") {
      if (!game.hands[i].includes(d.card)) return;
      const targets = R.targets(game, d.card, game.seats[i].team);
      if (!targets.length) { send(id, { t: "oops", code: "no-squares" }); return; }
      aim = { card: d.card, targets, spots: spotsFor(d.card, targets), cell: nearest(targets, cursorHome) };
      changed();
    } else if (d.t === "dir" && aim && !aim.cpu) {
      aim.cell = step(aim.targets, aim.cell, d.d);
      cursorHome = aim.cell;
      onChange(); // only the TV shows the cursor: no need to message every phone on each arrow press
    } else if (d.t === "back" && aim && !aim.cpu) {
      aim = null; changed();
    } else if (d.t === "place" && aim && !aim.cpu) {
      // A phone showing the board can name the square directly.
      if (d.cell !== undefined) { if (!aim.targets.includes(d.cell)) return; aim.cell = d.cell; }
      doMove(i, { type: "play", card: aim.card, cell: aim.cell });
    } else if (d.t === "dead") {
      doMove(i, { type: "swap", card: d.card });
    } else if (d.t === "pass") {
      doMove(i, { type: "pass" });
    }
  }

  // ---- lobby actions (TV remote, and phones) ----
  function lobbyAct(id, act) {
    if (act === "team" && seats.length > 3) cycleTeam(id, 1);
    else if (act === "cpu") addCpu();
    else if (act === "uncpu") { const c = seats.filter((s) => s.kind === "cpu").pop(); if (c) removeSeat(c.id); }
    else if (act === "auto") autoTeams();
    else if (act === "sides") setTeams(sides() === 2 ? 3 : 2);
    else if (act === "settings" && opts.onSettings) opts.onSettings();
    else if (act === "start") start();
  }
  function addCpu() {
    if (seats.length >= MAX_SEATS) return false;
    const used = new Set(seats.map((s) => s.name));
    const name = CPU_NAMES.find((n) => !used.has(n)) || "Lantern";
    seats.push({ id: "cpu-" + name.toLowerCase(), name, kind: "cpu", level: "normal", team: balancedTeam() });
    message = null; changed(); return true;
  }
  function removeSeat(id) {
    const s = seats.find((x) => x.id === id);
    if (!s) return;
    seats = seats.filter((x) => x.id !== id);
    if (s.kind === "phone") kicked.add(id);
    changed();
  }
  function setTeam(id, team) { const s = seats.find((x) => x.id === id); if (s) { s.team = ((team % 3) + 3) % 3; changed(); } }
  function cycleTeam(id, dir) {
    const s = seats.find((x) => x.id === id); if (!s) return;
    const t = sides(); s.team = (((s.team + dir) % t) + t) % t; changed();
  }
  function setLevel(id, level) { const s = seats.find((x) => x.id === id); if (s && LEVELS.includes(level)) { s.level = level; changed(); } }
  function setTeams(n) { teamsPref = n === 3 ? 3 : 2; autoTeams(); }
  function autoTeams() {
    const t = sides();
    seats.forEach((s, i) => (s.team = i % t));
    changed();
  }
  function setSetting(k, v) {
    if (LOBBY_ONLY.includes(k) && screen !== "lobby") return false;
    if (SETTING_CHOICES[k] && SETTING_CHOICES[k].includes(v)) { settings = { ...settings, [k]: v }; changed(); return true; }
    return false;
  }
  function setTvMenu(kind) { kind = kind || null; if (kind !== tvMenu) { tvMenu = kind; broadcast(); } }
  const gameOpts = () => ({ need: settings.need === "auto" ? null : settings.need, board: settings.board, manualDraw: settings.draw === "manual" });

  function startProblem() {
    const n = seats.length;
    if (n < 2) return "Need at least 2 players. Join with a phone or add a computer.";
    if (!R.teamOptions(n).length) return n + " seats can't be split evenly. Use 2, 3, 4, 6, 8, 9, 10 or 12.";
    if (n <= 3) return null;
    const t = sides(), per = n / t, c = teamCounts(t);
    if (seats.some((s) => s.team >= t) || c.some((x) => x !== per)) {
      return "Teams must be even: " + c.map((x, i) => TEAM_NAMES[i] + " " + x).join(" · ") + ". Press Auto teams.";
    }
    return null;
  }

  function start() {
    const problem = startProblem();
    if (problem) { message = problem; onChange(); return false; }
    const t = sides();
    const st = seats.map((s, i) => ({ ...s, team: seats.length <= 3 ? i : s.team }));
    game = R.newGame({ seats: st, teams: t, ...gameOpts() }, rng);
    screen = "game"; aim = null; message = null; turnKey = null; oneTurn = false; cursorHome = 44;
    changed();
    return true;
  }

  function playAgain() {
    if (!game) return;
    const st = game.seats.map((s) => seats.find((x) => x.id === s.id) ? { ...s, ...seats.find((x) => x.id === s.id), team: s.team } : s);
    game = R.newGame({ seats: st, teams: game.teams, ...gameOpts(), board: game.board || "lantern", manualDraw: !!game.manualDraw }, rng);
    screen = "game"; aim = null; turnKey = null; oneTurn = false;
    changed();
  }

  function toLobby() { game = null; screen = "lobby"; aim = null; clearTimers(); turnKey = null; changed(); }

  // Away player's turn: "wait" | "turn" (computer plays this turn) | "until" (computer plays until they're back).
  function awayChoice(choice) {
    if (drawPrompt && !awayPrompt && drawAway !== null && game) {
      // An away player's open draw is holding up the others.
      const seat = drawAway, id = game.seats[seat].id;
      clearDrawAway();
      if (choice === "until") standIn.add(id);
      else if (choice === "turn") wanted.add(seat);
      changed();
      return;
    }
    const s = current(); if (!s) return;
    awayPrompt = false;
    if (choice === "until") standIn.add(s.id);
    else if (choice === "turn") oneTurn = true;
    turnKey = null;
    changed();
  }

  function snapshot() {
    return {
      screen, seats: seats.map((s) => ({ ...s, away: isAway(s) })), settings, teamsPref, sides: sides(), message,
      game, aim, awayPrompt: awayPrompt || drawPrompt, screenless, deadline, online: [...online], standIn: [...standIn],
      awaySeat: awaySeatNow(), awayDraw: !awayPrompt && drawPrompt, wanted: [...wanted], problem: screen === "lobby" ? startProblem() : null,
    };
  }

  // After a reload the saved game resumes; phones reconnect on their own.
  if (game) scheduleTurn();

  return { onRelay, snapshot, addCpu, removeSeat, setTeam, cycleTeam, setLevel, setTeams, autoTeams, setSetting, start, playAgain,
    toLobby, awayChoice, stateFor, broadcast, setTvMenu };
}
