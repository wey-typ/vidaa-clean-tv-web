import { parseLink } from "./ytmusic/link.js?v=2";

export const TILES = [
  { id: "airplay", label: "AirPlay" },
  { id: "browser", label: "Browser" },
  { id: "games", label: "Games" },
  // Little World is off PKJ until it is finished. To bring it back: { id: "little", label: "Little World" }
];

// Our games open from PKJ only; they have no tiles of their own on the TV's home.
export const GAME_URLS = {
  // Five Alight, Unfindable and Deep Sea Crew: phones join once and pick (games/catalog.js).
  games: "https://wey-typ.github.io/vidaa-clean-tv-web/games/tv.html",
  little: "https://wey-typ.github.io/vidaa-clean-tv-web/little/tv.html",
};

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

// What the Browser screen does with what was typed: YouTube links play in PKJ's own player, the rest leaves PKJ.
export function submit(s) {
  const q = s.query.trim();
  if (!q) return { state: s, action: null };
  const item = /youtu/i.test(q) ? parseLink(q) : null;
  return { state: s, action: item ? { type: "youtube", item } : { type: "navigate", url: searchUrl(q), away: true } };
}

export const typed = (s, text) => (s.screen === "search" ? { ...s, query: String(text ?? "").replace(/[\u0000-\u001f]/g, "").slice(0, 500) } : s);

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function home(s, key) {
  if (key === "left" || key === "right") {
    return { state: { ...s, focus: clamp(s.focus + (key === "left" ? -1 : 1), 0, TILES.length - 1) }, action: null };
  }
  if (key !== "ok") return { state: s, action: null };
  const id = TILES[s.focus].id;
  if (id === "airplay") return { state: { ...s, screen: "airplay" }, action: null };
  if (GAME_URLS[id]) return { state: s, action: { type: "navigate", url: GAME_URLS[id] } };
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
  if (k === "search") return submit(s);
  return { state: { ...s, query: s.query + k }, action: null };
}

export function step(s, key) {
  if (s.screen === "airplay") {
    return { state: key === "back" || key === "ok" ? { ...s, screen: "home" } : s, action: null };
  }
  if (s.screen === "search") return search(s, key);
  return home(s, key);
}
export function greeting(hour) {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

export function weatherText(code, isDay) {
  const c = Number(code);
  if (c === 0) return { text: "Clear", icon: isDay ? "sun" : "moon" };
  if (c === 1 || c === 2) return { text: "Partly cloudy", icon: "cloud" };
  if (c === 45 || c === 48) return { text: "Fog", icon: "fog" };
  if (c >= 51 && c <= 57) return { text: "Drizzle", icon: "rain" };
  if (c >= 61 && c <= 67) return { text: "Rain", icon: "rain" };
  if (c >= 80 && c <= 82) return { text: "Showers", icon: "rain" };
  if (c >= 95 && c <= 99) return { text: "Thunderstorm", icon: "storm" };
  return { text: "Cloudy", icon: "cloud" };
}

export const pickPhoto = (date, count) =>
  count > 0 ? Math.floor(date.getTime() / (15 * 60000)) % count : -1;

export function formatClock(d) {
  return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];
export const formatDate = (d) => `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;

export const weatherFresh = (atMs, nowMs) => nowMs - atMs < 3 * 3600000;
