// The Games app's rules, on the TV: who is here, which game is open, and which messages go where. No DOM, no network.
// n is the launch number. It goes up each time a game opens or closes, and anything carrying an old n is dropped, so a
// late message from one game can never reach the next.
import { gameById } from "./catalog.js?v=20270102e";

export const MAX_PHONES = 12; // the relay's limit
export const HOST_WAIT = 10000; // a host who drops has this long to come back before the next person takes over
const cleanName = (x) => String(x ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 10).trim() || "Player";

// One phone is the host: only it opens games, goes back to the menu and sends a game's hostOnly messages. The first to
// join is the host; the host can hand over, and when the host is gone the next person in joining order takes over.
// opts: { send(to, data), toGame(relayMessage), onOpen(game, n), onClose(), onRemote(message), extra() -> more for the phones, onChange(), save(state), schedule(fn, ms), cancel(t) }
export function createSession(opts) {
  const call = (f, ...a) => (opts[f] ? opts[f](...a) : undefined);
  let game = null, n = 0, loaded = false, playing = false, note = "";
  let phones = []; // {id, k, name, on, ready}: ready = its controller for this game has loaded; k names it to other phones (ids are secret)
  let host = null, handover = null; // the host's id; the timer running while the host is away
  const schedule = opts.schedule || ((f, ms) => setTimeout(f, ms)), cancel = opts.cancel || ((t) => clearTimeout(t));

  const find = (id) => phones.find((p) => p.id === id);
  const here = (p) => p.on && p.name;
  const publicState = (p) => { const h = find(host); return { t: "state", game: game && game.id, n, loaded, playing, note,
    you: p.k, host: h ? { k: h.k, name: h.name, on: h.on } : null, people: phones.filter(here).map(({ k, name }) => ({ k, name })), ...call("extra") }; };
  const tell = (p) => call("send", p.id, { hub: publicState(p) });
  const tellAll = () => phones.filter((p) => p.on).forEach(tell);

  function nextHost() {
    const from = phones.findIndex((p) => p.id === host) + 1;
    const next = [...phones.slice(from), ...phones.slice(0, from)].find(here);
    if (next) host = next.id;
  }
  function checkHost() {
    const h = find(host), someone = phones.some(here);
    if (!h && someone) nextHost();
    const waiting = h && !h.on && someone;
    if (!waiting && handover !== null) { cancel(handover); handover = null; }
    else if (waiting && handover === null) handover = schedule(() => { handover = null; nextHost(); changed(); tellAll(); }, HOST_WAIT);
  }
  function changed() {
    checkHost();
    call("save", { game: game && game.id, n, host, phones: phones.map(({ id, k, name }) => ({ id, k, name })) });
    call("onChange");
  }

  function start(g) {
    game = g; n++; loaded = playing = false; note = "";
    for (const p of phones) p.ready = false;
    changed(); tellAll(); call("onOpen", g, n);
  }

  function openGame(id, at) {
    const g = gameById(id);
    if (g && !game && at === n) start(g);
  }

  function toMenu(at, why = "") {
    if (!game || at !== n) return;
    game = null; n++; loaded = playing = false; note = why;
    for (const p of phones) p.ready = false;
    call("onClose"); changed(); tellAll();
  }

  const newKey = () => { let k = 1; while (phones.some((p) => p.k === k)) k++; return k; };
  function add(id) {
    let p = find(id);
    if (!p) {
      // Make room by forgetting whoever has been away longest.
      while (phones.length >= MAX_PHONES && phones.some((x) => !x.on)) phones.splice(phones.findIndex((x) => !x.on), 1);
      phones.push((p = { id, k: newKey(), name: "" }));
    }
    p.on = true; p.ready = false;
    return p;
  }

  function fromPhone(p, h) {
    if (h.t === "hello") { p.name = cleanName(h.name); changed(); tellAll(); }
    else if (h.t === "open") { if (p.id === host) openGame(h.game, h.n); }
    else if (h.t === "menu") { if (p.id === host) toMenu(h.n); }
    else if (h.t === "r") { if (p.id === host) call("onRemote", h); } // the PKJ home screen, steered from the phone (../remote.js)
    else if (h.t === "host") { const to = phones.find((x) => x.k === h.k && here(x)); if (p.id === host && to) { host = to.id; changed(); tellAll(); } }
    else if (h.t === "ready" && game && loaded && h.n === n) { p.ready = true; call("toGame", { type: "join", from: p.id }); }
  }

  function onRelay(m) {
    if (m.type === "join") { const p = add(m.from); changed(); tell(p); return; }
    const known = find(m.from);
    if (m.type === "leave") {
      if (!known || !known.on) return;
      const was = known.ready;
      known.on = known.ready = false;
      if (was) call("toGame", { type: "leave", from: m.from });
      changed(); tellAll();
      return;
    }
    const d = m.data;
    if (m.type !== "msg" || !d || typeof d !== "object") return;
    const p = known && known.on ? known : add(m.from); // it is talking, so it is here
    if (d.hub && typeof d.hub === "object") fromPhone(p, d.hub);
    else if (d.d !== undefined && d.n === n && p.ready && (p.id === host || !(d.d && game.hostOnly(d.d)))) call("toGame", { type: "msg", from: m.from, data: d.d });
  }

  // The TV's connection was replaced: the relay closes every phone with it, and each one joins again.
  function allGone() {
    for (const p of phones) {
      if (p.ready) call("toGame", { type: "leave", from: p.id });
      p.on = p.ready = false;
    }
    checkHost();
  }

  // After the TV page reloads: same people, and the same game opened afresh.
  function restore(saved) {
    if (!saved) return;
    n = Number(saved.n) || 0;
    phones = [];
    for (const p of saved.phones || []) phones.push({ id: p.id, k: p.k || newKey(), name: p.name, on: false, ready: false });
    host = saved.host || null;
    const g = gameById(saved.game);
    if (g) start(g);
  }

  return {
    onRelay, openGame, toMenu, restore, allGone,
    gameReady(at) { if (game && at === n && !loaded) { loaded = true; changed(); tellAll(); } },
    gameSend(to, d, at) { if (game && at === n) call("send", to, { n, d }); },
    setPlaying(v, at) { if (game && at === n && playing !== !!v) { playing = !!v; changed(); tellAll(); } },
    tellAll,
    state: () => ({ game: game && game.id, n, loaded, playing, note, host, phones: phones.map(({ id, name, on }) => ({ id, name, on })) }),
  };
}
