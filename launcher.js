export const TILES = [
  { id: "youtube", label: "YouTube" },
  { id: "airplay", label: "AirPlay" },
  { id: "browser", label: "Browser" },
];

export const KEYS = [
  ["a", "b", "c", "d", "e", "f", "g", "h", "i"],
  ["j", "k", "l", "m", "n", "o", "p", "q", "r"],
  ["s", "t", "u", "v", "w", "x", "y", "z", "."],
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["space", "del", "clear", "search"],
];

const CODES = { 37: "left", 38: "up", 39: "right", 40: "down", 13: "ok",
                8: "back", 27: "back", 461: "back", 10009: "back" };

export const keyName = (code) => CODES[code] ?? null;

export const initialState = () => ({ screen: "home", focus: 0, row: 0, col: 0, query: "" });

export function searchUrl(q) {
  const t = q.trim();
  if (/^https?:\/\//i.test(t)) return t;
  if (!/\s/.test(t) && /^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(t)) return "https://" + t;
  return "https://www.google.com/search?q=" + encodeURIComponent(t);
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function home(s, key) {
  if (key === "left" || key === "right") {
    return { state: { ...s, focus: clamp(s.focus + (key === "left" ? -1 : 1), 0, TILES.length - 1) }, action: null };
  }
  if (key !== "ok") return { state: s, action: null };
  const id = TILES[s.focus].id;
  if (id === "youtube") return { state: s, action: { type: "navigate", url: "https://www.youtube.com/tv" } };
  if (id === "airplay") return { state: { ...s, screen: "airplay" }, action: null };
  return { state: s, action: { type: "openBrowser" } };
}

function search(s, key) {
  if (key === "back") return { state: { ...s, screen: "home", query: "", row: 0, col: 0 }, action: null };
  if (key === "up" || key === "down") {
    const row = clamp(s.row + (key === "up" ? -1 : 1), 0, KEYS.length - 1);
    return { state: { ...s, row, col: clamp(s.col, 0, KEYS[row].length - 1) }, action: null };
  }
  if (key === "left" || key === "right") {
    return { state: { ...s, col: clamp(s.col + (key === "left" ? -1 : 1), 0, KEYS[s.row].length - 1) }, action: null };
  }
  if (key !== "ok") return { state: s, action: null };
  const k = KEYS[s.row][s.col];
  if (k === "space") return { state: { ...s, query: s.query + " " }, action: null };
  if (k === "del") return { state: { ...s, query: s.query.slice(0, -1) }, action: null };
  if (k === "clear") return { state: { ...s, query: "" }, action: null };
  if (k === "search") {
    return { state: s, action: s.query.trim() ? { type: "navigate", url: searchUrl(s.query) } : null };
  }
  return { state: { ...s, query: s.query + k }, action: null };
}

export function step(s, key) {
  if (s.screen === "airplay") {
    return { state: key === "back" || key === "ok" ? { ...s, screen: "home" } : s, action: null };
  }
  if (s.screen === "search") return search(s, key);
  return home(s, key);
}
