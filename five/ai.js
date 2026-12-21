// Five Alight computer players: Easy, Normal and Hard. One-ply scoring, cheap enough for the TV's ARM chip.
import * as R from "./rules.js";

// Every run of five squares on the board, and for each square the runs through it.
const WINDOWS = [];
const THROUGH = Array.from({ length: 100 }, () => []);
for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) {
    const cells = [];
    for (let k = 0; k < 5; k++) {
      const rr = r + dr * k, cc = c + dc * k;
      if (rr < 0 || rr > 9 || cc < 0 || cc > 9) break;
      cells.push(rr * 10 + cc);
    }
    if (cells.length === 5) { const w = WINDOWS.length; WINDOWS.push(cells); for (const x of cells) THROUGH[x].push(w); }
  }
}

// How many of `team`'s squares a window holds, and whether anyone else holds one. Corners count for all.
function tally(chips, w, team) {
  let own = 0, other = false;
  for (const x of WINDOWS[w]) {
    if (R.isCorner(x) || chips[x] === team) own++;
    else if (chips[x] !== -1) other = true;
  }
  return { own, other };
}

const BUILD = [1, 3, 10, 40, 0];
const BLOCK = [0, 1, 5, 60, 4000];

// Value of putting `team`'s chip on an empty `cell`.
function placeValue(state, team, cell, blockWeight = 1) {
  let v = 0;
  for (const w of THROUGH[cell]) {
    const t = tally(state.chips, w, team);
    if (!t.other) v += BUILD[Math.min(t.own, 4)];
    for (let u = 0; u < state.teams; u++) {
      if (u === team) continue;
      const o = tally(state.chips, w, u);
      if (!o.other) v += blockWeight * BLOCK[Math.min(o.own, 4)];
    }
  }
  const made = R.findNewLines(withChip(state.chips, cell, team), state.lines, team, cell).length;
  if (made) v += 20000 * made + (R.linesOf(state, team) + made >= state.need ? 1e6 : 0);
  return v;
}

function withChip(chips, cell, team) { const c = chips.slice(); c[cell] = team; return c; }

// Value of removing the chip on `cell` (owned by another team).
function removeValue(state, cell) {
  const u = state.chips[cell];
  let v = 0;
  for (const w of THROUGH[cell]) {
    const o = tally(state.chips, w, u);
    if (!o.other) v += [0, 0, 2, 12, 900, 900][o.own];
  }
  return v;
}

// Open fours: runs of five where `team` has four and the fifth square is empty.
function openFours(chips, team) {
  const gaps = new Set();
  for (let w = 0; w < WINDOWS.length; w++) {
    const t = tally(chips, w, team);
    if (t.own === 4 && !t.other) for (const x of WINDOWS[w]) if (chips[x] === -1 && !R.isCorner(x)) gaps.add(x);
  }
  return gaps;
}

const JACK_COST = { easy: 0, normal: 30, hard: 45 };

function score(state, seat, card, cell, level) {
  const team = R.teamOf(state, seat);
  let v;
  if (R.isSnuff(card)) v = removeValue(state, cell) - JACK_COST[level];
  else v = placeValue(state, team, cell, level === "easy" ? 0.2 : 1) - (R.isWild(card) ? JACK_COST[level] : 0);
  if (level === "hard" && !R.isSnuff(card)) {
    const after = withChip(state.chips, cell, team);
    const mine = openFours(after, team).size;
    if (mine >= 2) v += 1500;
    else if (mine === 1) v += 150;
  }
  return v;
}

// Returns {type: "swap", card} | {type: "play", card, cell} | {type: "pass"}.
export function chooseMove(state, seat, level = "normal", rng = Math.random) {
  const hand = state.hands[seat];
  if (!state.swapped) {
    const dead = hand.find((c) => R.isDead(state, c));
    if (dead) return { type: "swap", card: dead };
  }
  const plays = R.legalPlays(state, seat);
  if (!plays.length) return { type: "pass" };
  if (level === "easy" && rng() < 0.6) {
    const p = plays[Math.floor(rng() * plays.length)];
    return { type: "play", card: p.card, cell: p.cell };
  }
  let best = null, bv = -Infinity;
  for (const p of plays) {
    const v = score(state, seat, p.card, p.cell, level) + rng() * 0.5; // tiny jitter breaks ties
    if (v > bv) { bv = v; best = p; }
  }
  return { type: "play", card: best.card, cell: best.cell };
}

// Apply a chosen move to the state (used by the TV and by tests).
export function applyMove(state, seat, move, rng = Math.random) {
  if (move.type === "swap") return R.swapDead(state, seat, move.card, rng);
  if (move.type === "pass") return R.pass(state, seat);
  return R.play(state, seat, move.card, move.cell, rng);
}
