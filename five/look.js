// Shared look for Five Alight: card faces, suit icons (SVG, so no font glyphs are needed), team colours and shapes.
export const TEAM = [
  { name: "Amber", color: "#F59F00", ink: "#2B1A00", shape: "round" },
  { name: "Jade", color: "#0E9F6E", ink: "#FFFFFF", shape: "diamond" },
  { name: "Violet", color: "#7B4DFF", ink: "#FFFFFF", shape: "hex" },
];

const PATH = {
  // Classic card pips.
  S: "M12 1.6C9.6 5.8 3.6 9 3.6 14.1c0 2.6 2 4.4 4.3 4.4 1.5 0 2.7-.6 3.4-1.6-.3 2.2-1.2 3.7-2.6 5.1h6.6c-1.4-1.4-2.3-2.9-2.6-5.1.7 1 1.9 1.6 3.4 1.6 2.3 0 4.3-1.8 4.3-4.4C20.4 9 14.4 5.8 12 1.6z",
  H: "M12 21.4l-1.4-1.3C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.6 11.6z",
  D: "M12 1.5l7.2 10.5L12 22.5 4.8 12z",
  C: "M12 2.2a4.4 4.4 0 0 0-3.9 6.4A4.4 4.4 0 1 0 10.8 16.6c-.3 2.3-1.2 3.9-2.6 5.2h7.6c-1.4-1.3-2.3-2.9-2.6-5.2a4.4 4.4 0 1 0 2.7-8A4.4 4.4 0 0 0 12 2.2z",
  wild: "M12 1.5l2.9 6.9 7.4.6-5.6 4.9 1.7 7.3L12 17.3l-6.4 3.9 1.7-7.3L1.7 9l7.4-.6z",
  snuff: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 0 1 5.6 11.2L7.8 6.4A7 7 0 0 1 12 5zm-5.6 2.8l9.8 9.8A7 7 0 0 1 6.4 7.8z",
  lantern: "M9 2h6v2h1.5a1 1 0 0 1 1 1v1.2c1.9 1.3 3 3.6 3 6.3 0 3.2-1.6 5.9-4 7.2V21a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1v-1.3c-2.4-1.3-4-4-4-7.2 0-2.7 1.1-5 3-6.3V5a1 1 0 0 1 1-1H9z",
};
// Two-colour deck, as on ordinary playing cards.
export const SUIT_COLOR = { S: "#17171C", H: "#CC1F2F", D: "#CC1F2F", C: "#17171C" };

export const icon = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATH[name]}"/></svg>`;

// Painted pieces (art/five-alight/ has the masters and the style guide).
export const art = (name, cls = "") => `<img class="art ${cls}" src="art/${name}.webp" alt="" draggable="false">`;
export const LANTERNS = ["lantern-amber", "lantern-jade", "lantern-violet"];
// The computer players are characters; people are shown by their initial.
const CHARACTERS = ["Lumen", "Wisp", "Ember", "Moth", "Flint", "Nova", "Pip", "Juno", "Orbit", "Sol", "Kit", "Rook"];
export const character = (name) => (CHARACTERS.includes(name) ? name.toLowerCase() : "");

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

// A card face like a playing card: rank and small pip in the corner, big pip in the middle.
// Jacks show what they do (Wild / Snuff) in the middle instead.
export function cardFace(card, extra = "") {
  if (!card) return `<div class="cf empty ${extra}"></div>`;
  const corner = `<span class="corner"><b>${RANK[card[0]] || card[0]}</b>${icon(card[1])}</span>`;
  if (isWild(card) || isSnuff(card)) {
    const kind = isWild(card) ? "wild" : "snuff";
    return `<div class="cf jack ${kind} ${extra}" style="--sc:${SUIT_COLOR[card[1]]}">${corner}<span class="mid">${art(kind === "wild" ? "wild-star" : "snuffer")}<i>${isWild(card) ? "Wild" : "Snuff"}</i></span></div>`;
  }
  return `<div class="cf ${extra}" style="--sc:${SUIT_COLOR[card[1]]}">${corner}<span class="mid">${icon(card[1])}</span></div>`;
}

// A lantern chip in a team's colour and shape.
export const chip = (team, extra = "") => `<div class="chip ${TEAM[team].shape} ${extra}" style="--tc:${TEAM[team].color}"></div>`;

// A player's token: their team's shape and colour with their initial on it, or the computer player's character.
export const avatar = (team, name, extra = "", cpu = false) => cpu && character(name) ?
  `<div class="av ${TEAM[team].shape} toon ${extra}" style="--tc:${TEAM[team].color}">${art(character(name))}</div>` :
  `<div class="av ${TEAM[team].shape} ${extra}" style="--tc:${TEAM[team].color};--ti:${TEAM[team].ink}"><span>${esc(String(name || "?").trim().charAt(0).toUpperCase() || "?")}</span></div>`;

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
