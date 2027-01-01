// How a game gets its connection inside the Games app. The outer page makes a port for the frame it opens; the game
// finds it with hub() and uses it in place of its own relay connection. Both are on the same address, so they call
// each other directly. On its own page a game gets null and connects by itself, as always.
export const MAX_MSG = 16384;  // the relay drops anything longer without saying so
const ENVELOPE = 40;           // room for {"n":123,"d":...}

export function hub(w = window) {
  try {
    if (w.parent === w || !/[?&]hub=1(&|$)/.test(w.location.search)) return null;
    return (w.parent.gamesHub && w.parent.gamesHub.port) || null;
  } catch (e) { return null; } // framed by a page from another address
}

// Outer page. opts: { me: {id, name}, host (phones), room: {code, url, here: [phone ids]} (TV), onBack(), send(obj) -> bool, isOpen(), buffered(), onAttach(), onExit(), onPlaying(bool), error(text) }
export function createPort(opts) {
  let game = null, live = true, started = false, waiting = [];
  const link = {
    send(obj) {
      if (!live) return false;
      const size = JSON.stringify(obj).length + ENVELOPE;
      if (size > MAX_MSG) { (opts.error || console.error)("Games: message of " + size + " characters is too big for the relay"); return false; }
      return opts.send(obj);
    },
    isOpen: () => live && opts.isOpen(),
    buffered: () => (live ? opts.buffered() : 0),
    wake() {}, close() {}, // the Games app looks after the connection
  };
  const port = {
    me: opts.me,
    // Phones: who runs the game. The game sets onHost to hear when it changes; the TV drops host-only messages from others.
    host: opts.host || null, onHost: null, // {me: bool, name, on}
    setHost(h) { const was = JSON.stringify(port.host); port.host = h; if (live && was !== JSON.stringify(h) && port.onHost) port.onHost(h); },
    // handlers: { onReady(), onMessage(relayMessage), onClose(), onMusic(playing, on) }
    attach(handlers) {
      game = handlers;
      Promise.resolve().then(() => {
        if (!live) return;
        started = true;
        opts.onAttach && opts.onAttach(); // first: the TV must know this controller is here before the game's hello arrives
        if (game.onReady) game.onReady();
        const held = waiting; waiting = [];
        for (const m of held) game.onMessage(m);
      });
      return link;
    },
    setPlaying(v) { if (live && opts.onPlaying) opts.onPlaying(!!v); },
    exit() { if (live && opts.onExit) opts.onExit(); },
    back() { if (live && opts.onBack) opts.onBack(); }, // for a game with no Back of its own: the Games app asks first
    room: opts.room || null,                           // on the TV: {code, url} for the game's lobby to show
    // for the outer page
    deliver(m) { if (!live) return; if (started) game.onMessage(m); else waiting.push(m); },
    music(playing, on) { if (live && started && game.onMusic) game.onMusic(playing, on); },
    down() { if (live && started && game.onClose) game.onClose(); },
    up() { if (live && started && game.onReady) game.onReady(); },
    end() { live = false; waiting = []; },
  };
  return port;
}
