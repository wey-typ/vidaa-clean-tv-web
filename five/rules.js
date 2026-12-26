// Five Alight game rules. Pure functions over a plain JSON state; no DOM, no network.
// Cards are "<rank><suit>": ranks A23456789TJQK, suits S H D C. Teams are numbers 0..teams-1.
import { layoutOf } from "./board.js";

export const CORNERS = [0, 9, 90, 99];
export const isCorner = (cell) => CORNERS.includes(cell);
export const isWild = (card) => card === "JD" || card === "JC";   // two-eyed: place anywhere
export const isSnuff = (card) => card === "JH" || card === "JS";  // one-eyed: remove a chip
export const isJack = (card) => card[0] === "J";

// Where each card sits, per layout. Everything reads the layout named in the game state (state.board).
const WHERE = {};
function whereIn(name) {
  const key = name === "ordered" ? "ordered" : "lantern";
  if (!WHERE[key]) { const w = {}; layoutOf(key).forEach((c, i) => c && (w[c] = w[c] || []).push(i)); WHERE[key] = w; }
  return WHERE[key];
}
export const boardOf = (state) => layoutOf(state && state.board);
export const cellsFor = (card, state) => whereIn(state && state.board)[card] || [];
const ALL = Array.from({ length: 100 }, (_, i) => i);

const HAND = { 2: 7, 3: 6, 4: 6, 6: 5, 8: 4, 9: 4, 10: 3, 12: 3 };
export const handSize = (seats) => HAND[seats] || null;

// Allowed numbers of sides for a seat count. 2 and 3 seats play solo.
export function teamOptions(seats) {
  if (seats === 2 || seats === 3) return [seats];
  if (!HAND[seats]) return [];
  return [2, 3].filter((t) => seats % t === 0);
}

// Reorder seats so sides alternate (A B A B, A B C A B C), keeping each side's own order.
export function arrangeSeats(seats, teams) {
  const by = Array.from({ length: teams }, (_, t) => seats.filter((s) => s.team === t));
  const out = [];
  for (let i = 0; i < by[0].length; i++) for (let t = 0; t < teams; t++) out.push(by[t][i]);
  return out;
}

export function newDeck() {
  const d = [];
  for (const s of "SHDC") for (const r of "A23456789TJQK") d.push(r + s, r + s);
  return d;
}

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const defaultNeed = (teams) => (teams === 2 ? 2 : 1);

// seats: [{id, name, kind: "phone"|"cpu", level, team}]; need: lines to win (null = default).
export function newGame({ seats, teams, need = null, board = "lantern", manualDraw = false }, rng = Math.random) {
  if (!teamOptions(seats.length).includes(teams)) throw new Error("bad-seats");
  const per = seats.length / teams;
  for (let t = 0; t < teams; t++) if (seats.filter((s) => s.team === t).length !== per) throw new Error("uneven-teams");
  const ordered = arrangeSeats(seats, teams);
  const deck = shuffle(newDeck(), rng);
  const size = handSize(seats.length);
  const hands = ordered.map(() => []);
  for (let k = 0; k < size; k++) for (let i = 0; i < ordered.length; i++) hands[i].push(deck.pop());
  return {
    v: 1, seats: ordered, teams, need: need || defaultNeed(teams), board: board === "ordered" ? "ordered" : "lantern",
    manualDraw: !!manualDraw, owed: [],
    chips: Array(100).fill(-1), lines: [], deck, discard: [], tops: ordered.map(() => null),
    hands, turn: 0, n: 1, swapped: false, passes: 0, over: null, last: null,
  };
}

export const teamOf = (state, seat) => state.seats[seat].team;

export function lockedCells(state) {
  const s = new Set();
  for (const l of state.lines) for (const c of l.cells) s.add(c);
  return s;
}

// Cells where this card may be played by this team.
export function targets(state, card, team) {
  if (isWild(card)) return ALL.filter((i) => !isCorner(i) && state.chips[i] === -1);
  if (isSnuff(card)) {
    const locked = lockedCells(state);
    return ALL.filter((i) => state.chips[i] !== -1 && state.chips[i] !== team && !locked.has(i));
  }
  return cellsFor(card, state).filter((i) => state.chips[i] === -1);
}

export const isDead = (state, card) => !isJack(card) && cellsFor(card, state).length > 0 && targets(state, card, -2).length === 0;

export function legalPlays(state, seat) {
  const team = teamOf(state, seat), out = [], seen = new Set();
  for (const card of state.hands[seat]) {
    if (seen.has(card)) continue;
    seen.add(card);
    for (const cell of targets(state, card, team)) out.push({ card, cell });
  }
  return out;
}

const owns = (chips, cell, team) => isCorner(cell) || chips[cell] === team;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

// New lines of five for `team` through `cell` after a chip was placed there.
export function findNewLines(chips, lines, team, cell) {
  const mine = lines.filter((l) => l.team === team).map((l) => l.cells);
  const found = [];
  const r0 = Math.floor(cell / 10), c0 = cell % 10;
  for (const [dr, dc] of DIRS) {
    // Walk back to the start of the run through `cell`, then collect the whole run.
    let r = r0, c = c0;
    while (r - dr >= 0 && r - dr < 10 && c - dc >= 0 && c - dc < 10 && owns(chips, (r - dr) * 10 + (c - dc), team)) { r -= dr; c -= dc; }
    const run = [];
    while (r >= 0 && r < 10 && c >= 0 && c < 10 && owns(chips, r * 10 + c, team)) { run.push(r * 10 + c); r += dr; c += dc; }
    for (let i = 0; i + 5 <= run.length; i++) {
      const win = run.slice(i, i + 5);
      if (!win.includes(cell)) continue;
      if (mine.every((m) => win.filter((x) => m.includes(x)).length <= 1)) { mine.push(win); found.push(win); }
    }
  }
  return found;
}

export const linesOf = (state, team) => state.lines.filter((l) => l.team === team).length;

function fail(code) { throw new Error(code); }

function checkTurn(state, seat) {
  if (state.over) fail("over");
  if (state.turn !== seat) fail("not-your-turn");
}

function drawInto(state, seat, rng) {
  if (state.deck.length === 0 && state.discard.length > 0) {
    state.deck = shuffle(state.discard, rng);
    state.discard = [];
  }
  if (state.deck.length) state.hands[seat].push(state.deck.pop());
}

function takeFromHand(state, seat, card) {
  const i = state.hands[seat].indexOf(card);
  if (i < 0) fail("not-in-hand");
  state.hands[seat].splice(i, 1);
}

function advance(state) {
  state.turn = (state.turn + 1) % state.seats.length;
  state.n += 1;
  state.swapped = false;
  // Manual draw: someone who lost every card to forgotten draws may draw one at the start of their turn.
  const owed = state.owed || (state.owed = []);
  if (state.manualDraw && state.hands[state.turn].length === 0 && !owed.includes(state.turn)) owed.push(state.turn);
}

// Manual draw. After placing or removing a chip a person draws by hand, any time until a player whose draw
// opened later draws theirs (usually the next player). state.owed lists seats with an open draw, oldest first.
// A draw closes the drawer's own window and every older one: those players lose that card for good.
function takeDraw(state, seat, rng) {
  const owed = state.owed || [];
  const k = owed.indexOf(seat);
  state.owed = owed.slice(k + 1);
  drawInto(state, seat, rng);
}

export const canDraw = (state, seat) => !state.over && !!state.owed && state.owed.includes(seat);

export function draw(state, seat, rng = Math.random) {
  if (!canDraw(state, seat)) fail("no-draw");
  const s = clone(state);
  takeDraw(s, seat, rng); // s.last stays the last move on the board
  return s;
}

const clone = (o) => JSON.parse(JSON.stringify(o));

// Swap one dead card for a fresh one, at most once per turn, before playing.
export function swapDead(state, seat, card, rng = Math.random) {
  checkTurn(state, seat);
  if (state.swapped) fail("already-swapped");
  if (!state.hands[seat].includes(card)) fail("not-in-hand");
  if (!isDead(state, card)) fail("not-dead");
  const s = clone(state);
  takeFromHand(s, seat, card);
  s.discard.push(card);
  s.tops[seat] = card;
  drawInto(s, seat, rng);
  s.swapped = true;
  s.last = { seat, card, kind: "swap" };
  return s;
}

export function play(state, seat, card, cell, rng = Math.random) {
  checkTurn(state, seat);
  if (!state.hands[seat].includes(card)) fail("not-in-hand");
  const team = teamOf(state, seat);
  if (!targets(state, card, team).includes(cell)) fail("bad-cell");
  const s = clone(state);
  takeFromHand(s, seat, card);
  s.discard.push(card);
  s.tops[seat] = card;
  let made = [];
  if (isSnuff(card)) {
    s.last = { seat, card, cell, kind: "remove", team: s.chips[cell] };
    s.chips[cell] = -1;
  } else {
    s.chips[cell] = team;
    made = findNewLines(s.chips, s.lines, team, cell);
    for (const cells of made) s.lines.push({ team, cells });
    s.last = { seat, card, cell, kind: "place", team, lines: made.length };
  }
  s.passes = 0;
  if (linesOf(s, team) >= s.need) {
    s.over = { winner: team };
    return s;
  }
  // Computer players always draw straight away (which also closes older open draws, as anyone's draw does).
  if (s.manualDraw && s.seats[seat].kind !== "cpu") { s.owed = (s.owed || []).filter((x) => x !== seat).concat(seat); }
  else if (s.manualDraw) { s.owed = (s.owed || []).filter((x) => x !== seat).concat(seat); takeDraw(s, seat, rng); }
  else drawInto(s, seat, rng);
  advance(s);
  return s;
}

// Allowed only when the player has no legal play. Everyone passing in a row ends the game as a draw.
export function pass(state, seat) {
  checkTurn(state, seat);
  if (legalPlays(state, seat).length) fail("has-plays");
  const s = clone(state);
  s.passes += 1;
  s.last = { seat, kind: "pass" };
  if (s.passes >= s.seats.length) { s.over = { draw: true }; return s; }
  advance(s);
  return s;
}

// What everyone may see. Never includes any hand, the deck order or the phones' ids.
export function publicView(state) {
  return {
    seats: state.seats.map((s, i) => ({ name: s.name, kind: s.kind, level: s.level || null, team: s.team, count: state.hands[i].length })),
    board: state.board || "lantern", manualDraw: !!state.manualDraw, owed: state.owed || [],
    teams: state.teams, need: state.need, chips: state.chips, lines: state.lines, tops: state.tops,
    deck: state.deck.length, turn: state.turn, n: state.n, swapped: state.swapped, over: state.over, last: state.last,
  };
}

// The private part for one seat: its hand and which cards in it are dead.
export function privateView(state, seat) {
  const hand = state.hands[seat];
  return { seat, hand: hand.slice(), dead: hand.map((c) => isDead(state, c)), canDraw: canDraw(state, seat) };
}
