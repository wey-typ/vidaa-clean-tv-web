// Link to the matchmaker relay (Cloudflare), standing in for the original local game server.
// The TV joins a room as "tv", each phone as "phone". Messages are JSON; the relay adds who sent them.
(function () {
  'use strict';
  const URL_BASE = 'wss://vct-relay.vct-relay.workers.dev/ws/';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, as the relay requires

  // STUN lets a phone and the TV find a direct Wi-Fi route without the old server's address fix-up.
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];

  const games = hub();

  function randomCode() { let s = ''; for (let i = 0; i < 4; i++) s += LETTERS[Math.floor(Math.random() * 24)]; return s; }
  function cleanCode(s) { s = String(s || '').toUpperCase().replace(/[^A-Z]/g, ''); return /^[A-HJ-NP-Z]{4}$/.test(s) ? s : ''; }

  // Inside the Games app (../games/bridge.js) the outer page holds the connection. This is hub() from there, for plain scripts.
  function hub() {
    try { return window.parent !== window && /[?&]hub=1(&|$)/.test(location.search) && window.parent.gamesHub ? window.parent.gamesHub.port : null; } catch (e) { return null; }
  }

  // opts: role, code, id (phones), onOpen(), onMessage(m), onRefused(code) -> true to keep retrying, onClose()
  function open(opts) {
    if (games) return games.attach({ onReady: function () { opts.onOpen && opts.onOpen(); }, onMessage: function (m) { opts.onMessage && opts.onMessage(m); },
      onClose: function () { opts.onClose && opts.onClose(); }, onMusic: function (playing, on) { opts.onMusic && opts.onMusic(playing, on); } });
    let ws = null, stopped = false, delay = 500, timer = 0, ka = 0;
    function connect() {
      if (stopped) return;
      const s = ws = new WebSocket(URL_BASE + opts.code + '?role=' + opts.role + (opts.role === 'phone' ? '&id=' + opts.id : ''));
      let refused = false, ready = false;
      const isReady = function () { if (ready || refused || s !== ws) return; ready = true; delay = 500; opts.onOpen && opts.onOpen(); };
      s.onopen = function () { if (opts.role === 'phone') setTimeout(function () { if (s.readyState === 1) isReady(); }, 250); };
      s.onmessage = function (e) {
        if (s !== ws) return;
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (m.type === 'refused') { refused = true; if (!(opts.onRefused ? opts.onRefused(m.code) : true)) stopped = true; return; }
        if (m.type === 'ready') return isReady();
        opts.onMessage && opts.onMessage(m);
      };
      s.onclose = function (e) {
        if (s !== ws) return;
        ws = null;
        if (!refused && (e.code === 4004 || e.code === 4010) && !(opts.onRefused ? opts.onRefused(e.code) : true)) stopped = true;
        if (ready && opts.onClose) opts.onClose();
        if (!stopped) { clearTimeout(timer); timer = setTimeout(connect, delay); delay = Math.min(delay * 1.6, 5000); }
      };
      s.onerror = function () {};
    }
    // Keep a quiet room alive: Cloudflare closes sockets that carry nothing for too long.
    ka = setInterval(function () { send(opts.role === 'tv' ? { to: '*', data: { t: 'ka' } } : { data: { t: 'ka' } }); }, 30000);
    function send(o) { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify(o)); return true; }
    connect();
    return {
      send: send,
      isOpen: function () { return !!ws && ws.readyState === 1; },
      buffered: function () { return ws ? ws.bufferedAmount : 0; },
      wake: function () { if (stopped || (ws && ws.readyState < 2)) return; clearTimeout(timer); delay = 500; connect(); },
      close: function () { stopped = true; clearTimeout(timer); clearInterval(ka); if (ws) try { ws.close(); } catch (e) { /* gone */ } ws = null; }
    };
  }

  window.Relay = { open: open, randomCode: randomCode, cleanCode: cleanCode, ICE: ICE, games: games };
})();
