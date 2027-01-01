// The board drawn on a phone, for games played on phones only. Built once; each update only changes classes.
import { layoutOf } from "./board.js";
import { CORNERS } from "./rules.js";
import { SUIT_COLOR, icon, art } from "./look.js?v=20270102e";

const RANK = { T: "10" };

export function createBoard(el, onTap, layout = "lantern") {
  const BOARD = layoutOf(layout);
  let html = "";
  for (let i = 0; i < 100; i++) {
    if (CORNERS.includes(i)) html += `<div class="bc free" data-cell="${i}">${art("lantern-gold")}</div>`;
    else html += `<div class="bc" data-cell="${i}" style="--sc:${SUIT_COLOR[BOARD[i][1]]}"><b>${RANK[BOARD[i][0]] || BOARD[i][0]}</b>${icon(BOARD[i][1])}</div>`;
  }
  el.innerHTML = html;
  const cells = Array.from(el.children);
  let prev = null;
  const changedAt = new Array(100).fill(0); // keep the flash class while its animation plays
  el.addEventListener("click", (e) => {
    const c = e.target.closest(".bc");
    if (c) onTap(Number(c.dataset.cell));
  });

  // view: {chips, lines, legal: Set, spots: Set, cursor: cell|null, last: cell|null}
  function draw(v) {
    const locked = new Set();
    for (const l of v.lines) for (const c of l.cells) locked.add(c);
    el.classList.toggle("aiming", v.legal.size > 0);
    for (let i = 0; i < 100; i++) {
      if (CORNERS.includes(i)) continue;
      const t = v.chips[i];
      let cls = "bc" + (t >= 0 ? " t" + t : "") + (locked.has(i) ? " locked" : "") + (v.legal.has(i) ? " legal" : "") +
        (v.spots.has(i) ? " spot" : "") + (v.cursor === i ? " cur" : "") + (v.last === i ? " last" : "");
      if (prev && prev[i] !== t) changedAt[i] = Date.now();
      if (Date.now() - changedAt[i] < 800) cls += t >= 0 ? " fresh" : " gone";
      if (cells[i].className !== cls) cells[i].className = cls;
    }
    prev = v.chips.slice();
  }
  return { draw };
}
