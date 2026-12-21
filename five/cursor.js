// The TV board cursor: it only ever rests on a legal square and snaps between them.
const VEC = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
const rc = (i) => [Math.floor(i / 10), i % 10];

// Start on the legal square nearest to `from` (default: the board's middle).
export function nearest(targets, from = 44) {
  if (!targets.length) return null;
  const [fr, fc] = rc(from);
  let best = targets[0], bd = Infinity;
  for (const t of targets) {
    const [r, c] = rc(t);
    const d = (r - fr) ** 2 + (c - fc) ** 2;
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

// Move from `from` in direction `dir`. Picks the closest square ahead, favouring squares in line;
// if nothing is ahead it wraps to the far side, so two squares can always be toggled.
export function step(targets, from, dir) {
  const v = VEC[dir];
  if (!v || !targets.length) return from;
  if (!targets.includes(from)) return nearest(targets, from);
  const [fr, fc] = rc(from);
  let ahead = null, as = Infinity, wrap = null, ws = Infinity;
  for (const t of targets) {
    if (t === from) continue;
    const [r, c] = rc(t);
    const dr = r - fr, dc = c - fc;
    const along = dr * v[0] + dc * v[1];
    const perp = Math.abs(dr * v[1] - dc * v[0]);
    if (along > 0) {
      const s = along + 2 * perp;
      if (s < as) { as = s; ahead = t; }
    } else {
      const s = along + 2 * perp; // most negative = farthest behind, nearly in line
      if (s < ws) { ws = s; wrap = t; }
    }
  }
  return ahead ?? wrap ?? from;
}
