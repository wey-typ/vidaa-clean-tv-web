// PKJ Remote, the TV side: lets the host's phone steer the PKJ home screen. It uses the Games app's room (same code,
// same people, same host), so a phone joins once and stays connected when the TV goes from PKJ to Games and back.
import { connect, randomCode } from "./five/net.js?v=20270102";
import { createSession } from "./games/session.js?v=20270102f";

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("games." + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem("games." + k, JSON.stringify(v)); } catch (e) { /* storage full or off */ } },
};

// opts: { info() -> what the phone shows, onAct(message), onPeople(list, code, joinUrl) }
export function createRemote(opts) {
  let gone = false; // on the way to another site: nothing more may be sent, or it would hide that message
  let conn = null, refusals = 0, code = store.get("code") || randomCode();
  const saved = store.get("save");
  const session = createSession({
    send: (to, data) => !!conn && conn.send({ to, data }),
    extra: () => ({ remote: opts.info() }), onRemote: opts.onAct,
    onChange: () => people(),
    save: (s) => store.set("save", { ...s, game: saved ? saved.game : null }), // a game left open in Games is still there afterwards
  });
  const people = () => opts.onPeople(session.state().phones.filter((p) => p.on && p.name).map((p) => ({ name: p.name, host: p.id === session.state().host })),
    code, new URL("games/p.html?c=" + code, location.href).href);
  session.restore(saved && { ...saved, game: null });
  function open() {
    store.set("code", code); people();
    conn = connect({
      code, role: "tv", onReady: () => { refusals = 0; session.allGone(); session.tellAll(); people(); },
      onMessage: (m) => session.onRelay(m),
      // Our own previous page can hold the code for a few seconds; after that somebody else has it.
      onRefused: (c) => { if (c === 4009 && ++refusals > 8) { conn.close(); code = randomCode(); refusals = 0; setTimeout(open, 0); return false; } return true; },
    });
  }
  open();
  addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); }); // Back from that site can show this page as it was left
  return {
    changed: () => { if (!gone) session.tellAll(); },
    // The TV is about to open a page that isn't ours: the phone can't follow, so tell it where the TV went.
    leaving(site) { gone = true; for (const p of session.state().phones) if (p.on && conn) conn.send({ to: p.id, data: { hub: { t: "away", site } } }); },
  };
}

// The arrow on the TV. It clicks the page's own elements. onOver(isTextField) is called when that changes.
export function createPointer(el, { onOver, onHover }) {
  let x = 960, y = 540, text = false, timer = 0;
  const under = () => document.elementFromPoint(x, y);
  function place() {
    el.style.transform = `translate(${x}px,${y}px)`; el.classList.add("on");
    clearTimeout(timer); timer = setTimeout(() => el.classList.remove("on"), 8000);
    const at = under(), t = !!(at && at.closest("[data-text]"));
    if (at) onHover(at);
    if (t !== text) { text = t; onOver(t); }
  }
  return {
    move(dx, dy) { x = Math.max(0, Math.min(1919, x + (Number(dx) || 0))); y = Math.max(0, Math.min(1079, y + (Number(dy) || 0))); place(); },
    tap() { if (!el.classList.contains("on")) { place(); return; } const at = under(); if (at) at.click(); place(); },
    refresh() { if (el.classList.contains("on")) place(); },
    hide() { el.classList.remove("on"); if (text) { text = false; onOver(false); } },
    overText: () => text,
  };
}
