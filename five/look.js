// Shared look for Five Alight: card faces, suit icons (SVG, so no font glyphs are needed), team colours and shapes.
export const TEAM = [
  { name: "Amber", color: "#F59F00", ink: "#2B1A00", shape: "round" },
  { name: "Jade", color: "#0E9F6E", ink: "#FFFFFF", shape: "diamond" },
  { name: "Violet", color: "#7B4DFF", ink: "#FFFFFF", shape: "hex" },
];

const PATH = {
  S: "M12 2C9.5 5.6 4 8.6 4 13.2a4 4 0 0 0 6.9 2.8L9.5 22h5l-1.4-6A4 4 0 0 0 20 13.2C20 8.6 14.5 5.6 12 2z",
  H: "M12 21.2S3.5 15.6 3.5 9.4A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.5 2.8c0 6.2-8.5 11.8-8.5 11.8z",
  D: "M12 1.8l7.6 10.2L12 22.2 4.4 12z",
  C: "M12 2.2a4.3 4.3 0 0 0-3.6 6.7 4.3 4.3 0 1 0 2.3 7.2L9.4 22h5.2l-1.3-5.9a4.3 4.3 0 1 0 2.3-7.2A4.3 4.3 0 0 0 12 2.2z",
  wild: "M12 1.5l2.9 6.9 7.4.6-5.6 4.9 1.7 7.3L12 17.3l-6.4 3.9 1.7-7.3L1.7 9l7.4-.6z",
  snuff: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 0 1 5.6 11.2L7.8 6.4A7 7 0 0 1 12 5zm-5.6 2.8l9.8 9.8A7 7 0 0 1 6.4 7.8z",
  lantern: "M9 2h6v2h1.5a1 1 0 0 1 1 1v1.2c1.9 1.3 3 3.6 3 6.3 0 3.2-1.6 5.9-4 7.2V21a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1v-1.3c-2.4-1.3-4-4-4-7.2 0-2.7 1.1-5 3-6.3V5a1 1 0 0 1 1-1H9z",
};
// A four-colour deck: every suit reads clearly on paper from across the room.
export const SUIT_COLOR = { S: "#1D2340", H: "#D0263E", D: "#1F5FD1", C: "#157A47" };

export const icon = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATH[name]}"/></svg>`;

const RANK = { T: "10" };
const SUIT_NAME = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };
export const isWild = (c) => c === "JD" || c === "JC";
export const isSnuff = (c) => c === "JH" || c === "JS";

// Plain words for a card, for status lines and screen readers.
export function cardWords(card) {
  if (isWild(card)) return "Wild";
  if (isSnuff(card)) return "Snuff";
  return (RANK[card[0]] || { A: "Ace", K: "King", Q: "Queen" }[card[0]] || card[0]) + " of " + SUIT_NAME[card[1]];
}

// A card face: rank + suit icon, or Wild / Snuff for Jacks.
export function cardFace(card, extra = "") {
  if (!card) return `<div class="cf empty ${extra}"></div>`;
  if (isWild(card) || isSnuff(card)) {
    const kind = isWild(card) ? "wild" : "snuff";
    return `<div class="cf jack ${kind} ${extra}" style="--sc:${SUIT_COLOR[card[1]]}">${icon(kind, "big")}<b>${isWild(card) ? "Wild" : "Snuff"}</b>${icon(card[1], "tiny")}</div>`;
  }
  return `<div class="cf ${extra}" style="--sc:${SUIT_COLOR[card[1]]}"><b>${RANK[card[0]] || card[0]}</b>${icon(card[1])}</div>`;
}

// A lantern chip in a team's colour and shape.
export const chip = (team, extra = "") => `<div class="chip ${TEAM[team].shape} ${extra}" style="--tc:${TEAM[team].color}"></div>`;

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
