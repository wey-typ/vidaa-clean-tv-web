// The Games app's rules, on the TV: who is here, which game is open, and which messages go where. No DOM, no network.
// n is the launch number. It goes up each time a game opens or closes, and anything carrying an old n is dropped, so a
// late message from one game can never reach the next.
import { gameById } from "./catalog.js?v=20270102";

export const MAX_PHONES = 12; // the relay's limit
const cleanName = (x) => String(x ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 10).trim() || "Player";

// opts: { send(to, data), toGame(relayMessage), onOpen(game, n), onClose(), onChange(), save(state) }
export function createSession(opts) {
  const call = (f, ...a) => opts[f] && opts[f](...a);
  let game = null, n = 0, loaded = false, playing = false, note = "";
  let phones = []; // {id, name, on, ready}: ready = its controller for this game has loaded

  const find = (id) => phones.find((p) => p.id === id);
  const publicState = () => ({ t: "state", game: game && game.id, n, loaded, playing, note,
    names: phones.filter((p) => p.on && p.name).map((p) => p.name) });
  const tell = (to) => call("send", to, { hub: publicState() });
  function changed() {
    call("save", { game: game && game.id, n, phones: phones.map(({ id, name }) => ({ id, name })) });
    call("onChange");
  }

  function start(g) {
    game = g; n++; loaded = playing = false; note = "";
    for (const p of phones) p.ready = false;
    changed(); tell("*"); call("onOpen", g, n);
  }

  function openGame(id, at) {
    const g = gameById(id);
    if (g && !game && at === n) start(g);
  }

  function toMenu(at, why = "") {
    if (!game || at !== n) return;
    game = null; n++; loaded = playing = false; note = why;
    for (const p of phones) p.ready = false;
    call("onClose"); changed(); tell("*");
  }

  function add(id) {
    let p = find(id);
    if (!p) {
      // Make room by forgetting whoever has been away longest.
      while (phones.length >= MAX_PHONES && phones.some((x) => !x.on)) phones.splice(phones.findIndex((x) => !x.on), 1);
      phones.push((p = { id, name: "" }));
    }
    p.on = true; p.ready = false;
    return p;
  }

  function fromPhone(p, h) {
    if (h.t === "hello") { p.name = cleanName(h.name); changed(); tell("*"); }
    else if (h.t === "open") openGame(h.game, h.n);
    else if (h.t === "menu") toMenu(h.n);
    else if (h.t === "ready" && game && loaded && h.n === n) { p.ready = true; call("toGame", { type: "join", from: p.id }); }
  }

  function onRelay(m) {
    if (m.type === "join") { add(m.from); changed(); tell(m.from); return; }
    const known = find(m.from);
    if (m.type === "leave") {
      if (!known || !known.on) return;
      const was = known.ready;
      known.on = known.ready = false;
      if (was) call("toGame", { type: "leave", from: m.from });
      changed(); tell("*");
      return;
    }
    const d = m.data;
    if (m.type !== "msg" || !d || typeof d !== "object") return;
    const p = known && known.on ? known : add(m.from); // it is talking, so it is here
    if (d.hub && typeof d.hub === "object") fromPhone(p, d.hub);
    else if (d.d !== undefined && d.n === n && p.ready) call("toGame", { type: "msg", from: m.from, data: d.d });
  }

  // The TV's connection was replaced: the relay closes every phone with it, and each one joins again.
  function allGone() {
    for (const p of phones) {
      if (p.ready) call("toGame", { type: "leave", from: p.id });
      p.on = p.ready = false;
    }
  }

  // After the TV page reloads: same people, and the same game opened afresh.
  function restore(saved) {
    if (!saved) return;
    n = Number(saved.n) || 0;
    phones = (saved.phones || []).map((p) => ({ id: p.id, name: p.name, on: false, ready: false }));
    const g = gameById(saved.game);
    if (g) start(g);
  }

  return {
    onRelay, openGame, toMenu, restore, allGone,
    gameReady(at) { if (game && at === n && !loaded) { loaded = true; changed(); tell("*"); } },
    gameSend(to, d, at) { if (game && at === n) call("send", to, { n, d }); },
    setPlaying(v, at) { if (game && at === n && playing !== !!v) { playing = !!v; changed(); tell("*"); } },
    tellAll: () => tell("*"),
    state: () => ({ game: game && game.id, n, loaded, playing, note, phones: phones.map(({ id, name, on }) => ({ id, name, on })) }),
  };
}
