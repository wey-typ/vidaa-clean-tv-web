// Connection to the matchmaker relay, with automatic reconnect.
// The transport is hidden behind connect(): a later WebRTC path can slot in here without touching the game.
import { hub } from "../games/bridge.js?v=20270102";

export const RELAY = "wss://vct-relay.vct-relay.workers.dev/ws/";
export const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O

export const randomCode = () => Array.from({ length: 4 }, () => CODE_LETTERS[Math.floor(Math.random() * 24)]).join("");
export const randomId = () => Array.from({ length: 10 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 32)]).join("");

// opts: { code, role: "tv"|"phone", id,
//         onReady()            connected and accepted (after every reconnect),
//         onMessage(msg)       relay messages: join / leave / msg,
//         onState(s)           "connecting" | "open" | "waiting",
//         onRefused(code)      4004 no room / 4008 full / 4009 in use / 4010 opened elsewhere; return true to keep retrying }
export function connect(opts) {
  const games = hub();
  if (games) return throughGames(games, opts);
  let ws = null, stopped = false, delay = 800, timer = null, lastHeard = Date.now();
  const url = () => RELAY + opts.code + "?role=" + opts.role + (opts.role === "phone" ? "&id=" + opts.id : "");
  const state = (s) => opts.onState && opts.onState(s);

  function ready(sock) {
    if (sock !== ws || sock.ready) return;
    sock.ready = true;
    delay = 800;
    state("open");
    opts.onReady && opts.onReady();
  }

  function retry() {
    if (stopped) return;
    clearTimeout(timer);
    state("waiting");
    timer = setTimeout(open, delay);
    delay = Math.min(delay * 1.6, 6000);
  }

  function refused(code) {
    const keep = opts.onRefused ? opts.onRefused(code) : true;
    if (!keep) stopped = true;
  }

  function open() {
    if (stopped) return;
    state("connecting");
    let sock;
    try { sock = new WebSocket(url()); } catch (e) { retry(); return; }
    ws = sock;
    sock.onopen = () => {
      lastHeard = Date.now();
      // The relay greets a TV with "ready"; a phone just gets in. A refusal would arrive within moments.
      if (opts.role === "phone") setTimeout(() => sock.readyState === 1 && ready(sock), 200);
    };
    sock.onmessage = (e) => {
      if (sock !== ws) return;
      lastHeard = Date.now();
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.type === "refused") { sock.refused = true; refused(m.code); return; }
      if (m.type === "ready") { ready(sock); return; }
      if (m.type === "msg" && m.data && m.data.t === "ping") return;
      opts.onMessage && opts.onMessage(m);
    };
    sock.onclose = (e) => {
      if (sock !== ws) return;
      ws = null;
      if (!sock.refused && (e.code === 4010 || e.code === 4004)) refused(e.code);
      retry();
    };
  }

  // Keep the link warm, and treat long silence (sleeping phone, Wi-Fi change) as a dead link.
  const watchdog = setInterval(() => {
    if (stopped || !ws || ws.readyState !== 1) return;
    send(opts.role === "tv" ? { to: "*", data: { t: "ping" } } : { data: { t: "ping" } });
    if (Date.now() - lastHeard > 75000) { drop(); retry(); }
  }, 25000);

  // A dead link can take a long time to report closing: forget it now and start a fresh one.
  function drop() {
    const old = ws; ws = null;
    if (old) try { old.close(); } catch (e) { /* ignore */ }
  }

  function send(obj) {
    if (!ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify(obj));
    return true;
  }

  open();
  return {
    send,
    close() { stopped = true; clearTimeout(timer); clearInterval(watchdog); if (ws) try { ws.close(); } catch (e) { /* ignore */ } },
    // After the phone wakes up: try again at once rather than waiting out the backoff.
    wake() {
      if (stopped) return;
      delay = 800;
      if (ws && ws.readyState === 1) {
        if (Date.now() - lastHeard < 30000) return;
        drop();
      }
      clearTimeout(timer); if (!ws) open();
    },
    isOpen: () => !!ws && ws.readyState === 1,
    buffered: () => (ws ? ws.bufferedAmount : 0),
  };
}

// Inside the Games app the outer page holds the connection, so there is nothing to open, refuse or retry here.
function throughGames(games, opts) {
  return games.attach({
    onReady() { opts.onState && opts.onState("open"); opts.onReady && opts.onReady(); },
    onMessage(m) { if (!(m.type === "msg" && m.data && m.data.t === "ping")) opts.onMessage && opts.onMessage(m); },
    onClose() { opts.onState && opts.onState("waiting"); },
    onMusic(playing, on) { opts.onMusic && opts.onMusic(playing, on); },
  });
}
