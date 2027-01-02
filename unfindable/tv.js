// The big screen: runs the match, reads the phones and draws everything.
(function () {
  'use strict';
  const G = window.Game, A = window.Art, INK = A.INK, W = 1600, H = 900, TAU = Math.PI * 2;
  const box = A.box, slab = A.slab, ell = A.ell, line = A.line, text = A.text, CREAM = '#FBF1DC', WOOD = '#5A3A20', SOFT = '#7A5F40';
  const BODY = 'Fredoka,Verdana,sans-serif';
  const cv = document.getElementById('c');
  let c = cv.getContext('2d', { alpha: false });
  const games = window.Relay.games, MATCH = games ? 'match.hub' : 'match'; // games: set when we run inside the Games app
  const debug = /[?&]debug/.test(location.search);

  // ---------- canvas size. Drops resolution by itself if the TV cannot keep up ----------
  const TIERS = [1920, 1600, 1280, 960];
  let tier = 0, R = 1, bg = null, bgFor = null;
  // While YouTube Music plays, its 200 × 200 player needs a free column on the right (YouTube forbids covering it).
  const MUSIC_ROOM = 256;
  function resize() {
    const room = document.body.classList.contains('ytm-on') ? MUSIC_ROOM : 0;
    const iw = window.innerWidth - room, ih = window.innerHeight, w = Math.min(iw, ih * 16 / 9), h = w * 9 / 16;
    cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.style.left = (iw - w) / 2 + 'px'; cv.style.top = (ih - h) / 2 + 'px';
    const px = Math.max(640, Math.min(TIERS[tier], Math.round(w * (window.devicePixelRatio || 1))));
    if (cv.width !== px) { cv.width = px; cv.height = Math.round(px * 9 / 16); }
    R = cv.width / W; bgFor = null;
  }
  window.addEventListener('resize', resize); resize();

  // Pictures arrive one by one: whatever was drawn into a cache without them is drawn again.
  A.ready = function () { bgFor = null; lobbyFor = ''; hudFor = ''; Object.keys(stamps).forEach(function (q) { delete stamps[q]; }); stampN = 0; };
  A.preload();

  // ---------- match state ----------
  const players = G.COLORS.map(function () { return null; });
  const onWhite = function (i) { return G.LIGHT[i] ? INK : G.COLORS[i]; };
  const set = { arena: 'random', target: 10, expert: false, same: false, bots: 0, botLevel: 'easy' };
  let bots = [], aloneT = 0, phase = 'lobby', phaseT = 0, sim = null, champion = -1, lastDelta = {}, lastArena = '', lastHow = null, joinUrl = '', code = '', online = false, replaced = false, fx = [], shake = 0;

  function list() { return players.filter(Boolean); }
  function people() { return players.filter(function (p) { return p && !p.bot; }); }
  // Computer players take free seats, as many as the phones asked for. A phone that needs a seat takes one back.
  function seatBots() {
    if (phase === 'play' || phase === 'intro') return;
    const want = Math.max(0, Math.min(9, set.bots | 0));
    let have = players.filter(function (p) { return p && p.bot; }).length;
    for (let i = players.length - 1; i >= 0 && have > want; i--) if (players[i] && players[i].bot) { players[i] = null; have--; }
    for (let i = 0; i < players.length && have < want; i++) if (!players[i]) { players[i] = { slot: i, pid: 'bot' + i, name: window.Bots.NAMES[i], score: 0, rtt: 0, conn: 0, gone: 0, bot: true }; have++; }
  }
  function send(to, d) { const id = idOf[to]; if (link && id) link.send({ to: id, data: d }); }
  function push() {
    if (games) games.setPlaying(phase === 'play' || phase === 'intro' || phase === 'scores');
    seatBots(); save();
    const roster = players.map(function (p) { return p && { name: p.name, score: p.score, on: !!(p.conn || p.bot), bot: !!p.bot }; });
    list().forEach(function (p) {
      if (!p.conn) return;
      const e = sim && phase === 'play' ? sim.human(p.slot) : null;
      send(p.conn, {
        t: 'state', phase: phase, slot: p.slot, roster: roster, set: set, champion: champion, delta: lastDelta,
        arena: sim ? sim.a.id : '', inRound: !!sim && sim.slots.indexOf(p.slot) >= 0, alive: !!e && !e.dead,
        eyes: sim && sim.eyes[p.slot] !== undefined ? sim.eyes[p.slot] : 0
      });
    });
  }
  // Remember who is who, so reloading the TV keeps colours and scores.
  function save() { try { sessionStorage.setItem(MATCH, JSON.stringify({ set: set, p: players.map(function (p) { return p && { pid: p.pid, name: p.name, score: p.score, bot: !!p.bot }; }) })); } catch (e) { /* storage off */ } }
  try {
    const old = JSON.parse(sessionStorage.getItem(MATCH));
    if (old) { Object.assign(set, old.set); old.p.forEach(function (p, i) { if (p) players[i] = { slot: i, pid: p.pid, name: p.name, score: p.score, rtt: 0, conn: 0, gone: p.bot ? 0 : performance.now() + 1, bot: !!p.bot }; }); if (players.some(function (p) { return p && p.score; })) phase = 'scores'; }
  } catch (e) { /* nothing saved */ }
  function go(ph) { phase = ph; phaseT = 0; seatBots(); list().forEach(function (p) { p.gaps = []; p.lastAt = 0; }); push(); }

  function startRound() {
    const ready = list().filter(function (p) { return p.conn || p.bot; });
    if (!ready.some(function (p) { return p.conn; })) return;
    if (phase === 'champion' || phase === 'lobby') list().forEach(function (p) { p.score = 0; });
    let id = set.arena;
    if (id === 'random') { do { id = G.ARENAS[Math.floor(Math.random() * G.ARENAS.length)].id; } while (id === lastArena); }
    lastArena = id;
    sim = new G.Sim({ arena: id, players: ready.map(function (p) { return p.slot; }), expert: set.expert, same: set.same });
    bots = ready.filter(function (p) { return p.bot; }).map(function (p) { return new window.Bots.Bot(sim, p.slot, set.botLevel); });
    aloneT = 0;
    fx = []; champion = -1; lastDelta = {}; bgFor = null; shake = 0;
    sfx('start'); go('intro');
  }
  function endRound(aborted) {
    lastDelta = sim.delta; lastHow = { how: aborted ? 'stopped' : sim.how, winner: sim.winner };
    list().forEach(function (p) { p.score += sim.delta[p.slot] || 0; });
    const best = list().slice().sort(function (a, b) { return b.score - a.score; });
    const won = best.length && best[0].score >= set.target && (best.length === 1 || best[1].score < best[0].score);
    if (won) { champion = best[0].slot; sfx('champion'); go('champion'); } else { sfx('score'); go('scores'); }
  }

  // ---------- phones ----------
  let link = null;
  const byConn = {}, peers = {}, idOf = {}, connOf = {}, askedAt = {};
  let nextConn = 1;
  // The relay names phones by a stable id; the game expects small connection numbers.
  function connFor(id) { if (!connOf[id]) { while (idOf[nextConn]) nextConn = nextConn % 255 + 1; connOf[id] = nextConn; idOf[nextConn] = id; } return connOf[id]; }

  function hello(conn, d) {
    const pid = String(d.pid || '').slice(0, 40), name = String(d.name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 10);
    let p = list().filter(function (q) { return q.pid === pid; })[0];
    if (!p) {
      let slot = players.indexOf(null);
      if (slot < 0 && phase !== 'play' && phase !== 'intro') slot = players.findIndex(function (q) { return q.bot; });
      if (slot < 0 && phase !== 'play' && phase !== 'intro') slot = players.findIndex(function (q) { return !q.conn; });
      if (slot < 0) return send(conn, { t: 'full' });
      p = players[slot] = { slot: slot, pid: pid, score: 0, name: '', rtt: 0 };
      sfx('join');
    } else if (p.conn && p.conn !== conn) { send(p.conn, { t: 'moved' }); delete byConn[p.conn]; }
    p.name = name || G.COLOR_NAMES[p.slot];
    p.conn = conn; p.seq = -1; p.gone = 0; p.gaps = []; p.lastAt = 0; p.direct = 0;
    byConn[conn] = p; push();
  }
  function release(p) { if (sim && sim.inputs[p.slot]) { sim.inputs[p.slot].x = sim.inputs[p.slot].y = 0; sim.inputs[p.slot].run = false; } }
  function leave(conn, forGood) {
    const p = byConn[conn]; delete byConn[conn];
    if (peers[conn]) { peers[conn].close(); delete peers[conn]; }
    if (!p) return;
    p.conn = 0; p.gone = performance.now(); release(p);
    if (forGood) { if (sim && phase === 'play') sim.drop(p.slot); players[p.slot] = null; }
    push();
  }

  // One packet holds the whole controller, so a lost or late one never matters.
  // Bytes: sequence (2), stick x, stick y, flags, punch counter, distract counter
  function input(conn, b, o, direct) {
    const p = byConn[conn];
    if (!p || b.length < o + 7) return;
    const seq = b[o] << 8 | b[o + 1];
    if (direct) p.direct = performance.now();
    if (p.seq >= 0) { const ahead = (seq - p.seq) & 0xffff; if (ahead === 0 || ahead > 0x7fff) return; }
    const first = p.seq < 0, now = performance.now();
    p.seq = seq;
    if (debug) { if (p.lastAt) { p.gaps.push(now - p.lastAt); if (p.gaps.length > 120) p.gaps.shift(); } p.lastAt = now; }
    const punched = !first && b[o + 5] !== p.punches, looked = !first && b[o + 6] !== p.looks;
    p.punches = b[o + 5]; p.looks = b[o + 6];
    if (phase !== 'play' || !sim || !sim.inputs[p.slot]) return;
    const q = sim.inputs[p.slot];
    q.x = (b[o + 2] << 24 >> 24) / 100; q.y = (b[o + 3] << 24 >> 24) / 100; q.run = !!(b[o + 4] & 1);
    if (punched) q.punch = true;
    if (looked) q.distract = true;
  }

  function message(conn, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'hello') return hello(conn, d);
    if (d.t === 'bye') return leave(conn, false);
    const p = byConn[conn];
    if (!p) return;
    if (d.t === 'ping') { p.rtt = +d.rtt || 0; send(conn, { t: 'pong', n: d.n }); }
    else if (d.t === 'rtc') rtc(conn, d);
    else if (d.t === 'leave') leave(conn, true);
    else if (d.t === 'end') { if (phase === 'play' || phase === 'intro') endRound(true); }
    else if (phase === 'play' || phase === 'intro') return;
    else if (d.t === 'set') {
      if (d.arena === 'random' || G.BY_ID[d.arena]) set.arena = d.arena;
      if (d.target) set.target = Math.max(1, Math.min(99, Math.round(+d.target) || 10));
      if (typeof d.expert === 'boolean') set.expert = d.expert;
      if (typeof d.same === 'boolean') set.same = d.same;
      if (d.bots !== undefined) set.bots = Math.max(0, Math.min(9, Math.round(+d.bots) || 0));
      if (d.botLevel === 'easy' || d.botLevel === 'hard') set.botLevel = d.botLevel;
      seatBots(); push();
    } else if (d.t === 'start') startRound();
    else if (d.t === 'lobby') { list().forEach(function (q) { q.score = 0; }); sim = null; go('lobby'); }
  }

  // Direct phone-to-TV channel. It skips the computer, and one lost packet never holds up the next.
  // The same packets also go through the server, so the game works even if this cannot open.
  function rtc(conn, d) {
    if (!window.RTCPeerConnection) return;
    if (d.offer) {
      if (peers[conn]) peers[conn].close();
      const pc = peers[conn] = new RTCPeerConnection({ iceServers: window.Relay.ICE });
      pc.wait = [];
      pc.onicecandidate = function (e) { if (e.candidate) send(conn, { t: 'rtc', ice: e.candidate }); };
      pc.ondatachannel = function (e) {
        const ch = e.channel; ch.binaryType = 'arraybuffer';
        ch.onmessage = function (m) {
          if (typeof m.data === 'string') { ch.send(m.data); return; }   // delay check
          if (peers[conn] === pc) input(conn, new Uint8Array(m.data), 0, true);
        };
      };
      pc.setRemoteDescription(d.offer).then(function () { pc.wait.forEach(function (i) { pc.addIceCandidate(i).catch(function () {}); }); pc.wait = null; return pc.createAnswer(); })
        .then(function (a) { return pc.setLocalDescription(a); })
        .then(function () { send(conn, { t: 'rtc', answer: pc.localDescription }); }).catch(function () {});
    } else if (d.ice && peers[conn]) {
      const pc = peers[conn];
      if (pc.wait) pc.wait.push(d.ice); else pc.addIceCandidate(d.ice).catch(function () {});
    }
  }

  // The room code stays the same if the TV page reloads, so phones find it again by themselves.
  function newCode() { code = window.Relay.randomCode(); try { sessionStorage.setItem('room', code); } catch (e) { /* storage off */ } }
  try { code = window.Relay.cleanCode(sessionStorage.getItem('room')); } catch (e) { code = ''; }
  // Test hook, only for scripts: ?test turns it on, ?room=ABCD fixes the code so a script knows where to find the TV.
  const testMode = /[?&]test(&|=|$)/.test(location.search);
  const fixedRoom = testMode && window.Relay.cleanCode((location.search.match(/[?&]room=([^&]*)/) || [])[1]);
  if (fixedRoom) code = fixedRoom;
  if (games) code = games.room.code;
  if (!code) newCode();
  let inUse = 0;
  function connect() {
    if (link) link.close();
    link = window.Relay.open({
      role: 'tv', code: code,
      onOpen: function () { online = true; inUse = 0; info(); },
      onMessage: function (m) {
        if (m.type === 'join') { if (ytm) ytm.resend(); return; }   // the phone says hello itself
        if (m.type === 'leave') { if (connOf[m.from]) message(connOf[m.from], { t: 'bye' }); return; }
        if (m.type !== 'msg' || !m.data) return;
        const conn = connFor(m.from), d = m.data;
        // A phone we have no player for is still talking: it missed its seat (say, a late "leave" from its old
        // connection arrived after it came back). Ask it to say hello again, at most every 2 seconds.
        if (!byConn[conn] && d.t !== 'hello' && d.t !== 'probe' && performance.now() - (askedAt[conn] || 0) > 2000) { askedAt[conn] = performance.now(); send(conn, { t: 'again' }); }
        if (d.t === 'in') { if (Array.isArray(d.b)) input(conn, Uint8Array.from(d.b), 0, false); return; }
        if (d.t === 'ka') return;
        if (d.t === 'probe') { if (testMode) probe(m.from, d); return; }
        if (d.t === 'music') { if (ytm) ytm.handle(d); return; }
        message(conn, d);
      },
      // Another screen holds this code (or an old copy of this page has not let go yet): wait a little, then take a new one.
      onRefused: function (c) {
        if (c === 4009 && ++inUse > 3 && !fixedRoom) { newCode(); setTimeout(connect, 0); return false; }
        return true;
      },
      onMusic: function (playing, on) { ytPlaying = playing; document.body.classList.toggle('ytm-on', on); if (on !== ytOn) { ytOn = on; resize(); } },
      onClose: function () { online = false; Object.keys(byConn).forEach(function (k) { leave(+k, false); }); }
    });
  }
  // Answers a test script: frame rate, or a JPEG of the canvas sent in pieces under the relay's 16 KB limit.
  let snapping = false;
  function probe(to, d) {
    const reply = function (o) { o.t = 'probe'; o.k = d.k; o.id = d.id; return link && link.send({ to: to, data: o }); };
    if (d.k === 'stats') {
      const avg = frames.length ? frames.reduce(function (a, b) { return a + b; }, 0) / frames.length : 0;
      const sorted = frames.slice().sort(function (a, b) { return a - b; });
      return reply({ fps: avg ? +(1000 / avg).toFixed(1) : 0, worst: +(sorted[sorted.length - 1] || 0).toFixed(1), drawMs: +drawMs.toFixed(2),
        tier: tier, px: cv.width, view: [window.innerWidth, window.innerHeight, window.devicePixelRatio || 1], phase: phase,
        players: list().map(function (p) { return { name: p.name, on: !!p.conn, direct: performance.now() - (p.direct || 0) < 1000, rtt: p.rtt }; }),
        sound: ac ? ac.state : 'none', ua: navigator.userAgent });
    }
    // Test only: players in the current round cannot be knocked out, so a timing run lasts in Factory and Bomb stage.
    if (d.k === 'immortal' && sim) { const k0 = sim.knock; sim.knock = function (o) { if (o.slot >= 0) return; return k0.apply(this, arguments); }; return reply({ ok: true }); }
    if (d.k === 'skip') { skip = d.v || {}; frames.length = 0; return reply({ skip: skip }); }
    if (d.k === 'tier') { tier = Math.max(0, Math.min(TIERS.length - 1, +d.v || 0)); fixed = true; slow = 0; resize(); frames.length = 0; return reply({ tier: tier, px: cv.width }); }
    if (d.k === 'snap' && !snapping) {
      snapping = true;
      let url = '';
      try { url = cv.toDataURL('image/jpeg', Math.min(0.9, Math.max(0.3, +d.q || 0.6))); } catch (e) { snapping = false; return reply({ error: String(e) }); }
      const size = 12000, n = Math.ceil(url.length / size);
      let i = 0;
      (function next() {
        if (!link) { snapping = false; return; }
        if (link.buffered() > 64000) return setTimeout(next, 40);
        reply({ i: i, n: n, d: url.slice(i * size, (i + 1) * size) });
        if (++i < n) setTimeout(next, 15); else snapping = false;
      })();
    }
  }
  let qr = null, onNetwork = true;
  function info() {
    joinUrl = games ? games.room.url.split('?')[0] : new URL('pad.html', location.href.split(/[?#]/)[0]).href;
    qr = window.qrcode(0, 'M'); qr.addData(joinUrl + '?c=' + code); qr.make(); qrFor = '';
  }
  connect();

  // ---------- sound ----------
  let ac = null, noise = null;
  function audio() {
    try {
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  ['keydown', 'pointerdown', 'click'].forEach(function (k) { document.addEventListener(k, audio); });

  // ---------- YouTube Music, chosen from the phones (shared player in ../ytmusic/) ----------
  // Our own beat (Nightclub, Gym) stops while YouTube plays; the game's sound effects stay on.
  let ytm = null, ytPlaying = false, ytOn = false;
  if (!games) import('../ytmusic/tv.js?v=1').then(function (mod) {
    ytm = mod.createTvMusic({
      send: function (data) { if (link) link.send({ to: '*', data: data }); },
      onPlaying: function (v) {
        ytPlaying = v;
        const on = document.body.classList.contains('ytm-on');
        if (on !== ytOn) { ytOn = on; resize(); }
      }
    });
    ytm.resend();
  }).catch(function (e) { console.error('ytmusic', e); });
  document.addEventListener('keydown', function (e) {
    if (ytm) ytm.unlock();
    if (games && !e.repeat && [8, 27, 461, 10009].indexOf(e.keyCode) >= 0) { e.preventDefault(); games.back(); }
  });
  audio();
  function tone(f, f2, len, vol, type, at) {
    if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime + (at || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + len);
  }
  function hiss(len, vol, freq, at) {
    if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime + (at || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'lowpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t, Math.random() * 0.5, len);
  }
  const SFX = {
    swing: function () { hiss(0.12, 0.12, 1800); }, hit: function () { hiss(0.14, 0.5, 900); tone(170, 55, 0.16, 0.4, 'triangle'); },
    ko: function () { tone(520, 90, 0.4, 0.14, 'sawtooth'); }, robot: function () { [900, 640, 760, 400].forEach(function (f, i) { tone(f, f * 0.7, 0.07, 0.08, 'square', i * 0.05); }); },
    collect: function () { tone(660, 660, 0.09, 0.12); tone(990, 990, 0.16, 0.12, 'square', 0.09); }, exit: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, f, 0.18, 0.14, 'square', i * 0.1); }); },
    count: function () { tone(440, 440, 0.15, 0.2); }, go: function () { tone(880, 880, 0.45, 0.22); }, warn: function () { tone(300, 240, 0.25, 0.1, 'sawtooth'); tone(300, 240, 0.25, 0.1, 'sawtooth', 0.32); },
    boom: function () { hiss(0.7, 0.9, 420); tone(110, 28, 0.6, 0.6, 'sine'); }, slam: function () { hiss(0.35, 0.8, 600); tone(90, 30, 0.35, 0.6, 'sine'); },
    lights: function () { tone(160, 60, 0.3, 0.2, 'sawtooth'); }, beam: function () { tone(500, 1500, 0.16, 0.05, 'sine'); }, off: function () { tone(500, 70, 0.7, 0.08, 'sawtooth'); },
    distract: function () { tone(400, 1300, 0.22, 0.2, 'triangle'); tone(1300, 500, 0.4, 0.2, 'triangle', 0.24); }, kick: function () { tone(140, 40, 0.16, 0.35, 'sine'); }, hat: function () { hiss(0.04, 0.07, 9000); },
    join: function () { tone(523, 523, 0.1, 0.13); tone(784, 784, 0.16, 0.13, 'square', 0.1); }, start: function () { [392, 523, 659].forEach(function (f, i) { tone(f, f, 0.14, 0.13, 'square', i * 0.11); }); },
    score: function () { tone(440, 440, 0.12, 0.12); tone(587, 587, 0.2, 0.12, 'square', 0.12); }, champion: function () { [523, 523, 523, 698, 880, 784, 880].forEach(function (f, i) { tone(f, f, 0.2, 0.15, 'square', i * 0.14); }); }
  };
  function sfx(k) { if (SFX[k]) SFX[k](); }
  let beatN = 0;
  function music() {
    if (ytPlaying || !sim || (sim.a.id !== 'club' && sim.a.id !== 'gym') || sim.ending >= 0 || (sim.a.id === 'gym' && sim.count)) return;
    const n = Math.floor(sim.t / (sim.a.id === 'club' ? sim.beat / 6 : 0.25));
    if (n === beatN) return;
    beatN = n; if (n % 2 === 0) sfx('kick'); else sfx('hat');
    const s = [110, 110, 165, 110, 131, 110, 196, 147][n % 8]; if (n % 2) tone(s, s, 0.12, 0.06, 'sawtooth');
  }

  // ---------- events from the round ----------
  function handle(ev) {
    const p = players[ev.slot];
    if (ev.t === 'swing') { if (sim.a.id !== 'gym' || !sim.count) sfx('swing'); }
    else if (ev.t === 'hit') { sfx('hit'); fx.push({ k: 'pow', x: ev.x, y: ev.y, t: 0, d: 0.28 }); shake = Math.max(shake, 5); }
    else if (ev.t === 'ko') {
      sfx(ev.slot >= 0 && !sim.expert ? 'ko' : 'robot');
      if (ev.slot >= 0) {
        if (!sim.expert) fx.push({ k: 'burst', x: ev.x, y: ev.y, t: 0, d: 0.6, col: G.COLORS[ev.slot] });
        if (p && p.conn) send(p.conn, { t: 'buzz', ms: 350 });
        push();
      }
    }
    else if (ev.t === 'collect') { sfx('collect'); if (p && p.conn) send(p.conn, { t: 'buzz', ms: 60 }); }
    else if (ev.t === 'distract') { sfx('distract'); push(); }
    else if (ev.t === 'boom') { sfx('boom'); shake = 16; fx.push({ k: 'boom', x: ev.x, y: ev.y, r: ev.r, t: 0, d: 0.55 }); }
    else if (ev.t === 'slam') { sfx('slam'); shake = 14; }
    else if (ev.t === 'count') sfx(ev.n ? 'count' : 'go');
    else if (ev.t === 'left') push();
    else sfx(ev.t);
  }

  // ---------- drawing the round ----------
  function background() {
    if (bgFor === sim) return;
    bg = bg || document.createElement('canvas'); bg.width = cv.width; bg.height = Math.round(810 * R);
    const b = bg.getContext('2d'); b.scale(R, R); A.BG[sim.a.id](b, sim); bgFor = sim;
  }
  // Things that never change shape (trees, bushes, plates, icons) are drawn once at screen size and then copied:
  // the TV is slow at filling and stroking many paths every frame, but quick at copying pictures.
  const stamps = {};
  let stampN = 0;
  function stamp(key, x, y, x0, y0, w, h, draw) {
    const k = key + '|' + R;
    let s = stamps[k];
    if (!s) {
      if (stampN++ > 300) { Object.keys(stamps).forEach(function (q) { delete stamps[q]; }); stampN = 1; }
      s = stamps[k] = document.createElement('canvas'); s.width = Math.ceil(w * R); s.height = Math.ceil(h * R);
      const g = s.getContext('2d'); g.scale(R, R); g.translate(-x0, -y0); draw(g);
    }
    c.drawImage(s, x + x0, y + y0, s.width / R, s.height / R);
  }
  function iconAt(name, x, y, size) { const p = size * 0.62; stamp('i' + name + size.toFixed(2), x, y, -p, -p, 2 * p, 2 * p, function (g) { A.icon(g, name, 0, 0, size); }); }
  const byY = function (p, q) { return p.y - q.y || p.id - q.id; };
  function kindOf(e) { return sim.a.bare || (e.slot < 0 && sim.lit(e)) ? (sim.same ? 'bot' : 'tin') : 'suit'; }
  function put(e, kind, col, x, y, rot, sy, alpha, hat) {
    const k = 1.42 * sim.a.s, dir = ((Math.round(e.dir / (Math.PI / 4)) % 8) + 8) % 8;
    const frame = e.moving ? Math.floor(e.walked / 13) % 4 : 0;
    const s = A.sprite(kind, col, hat === undefined ? sim.hat : hat, dir, frame, e.swing > 0 && !e.dead, k * R), w = s.width / R, h = s.height / R;
    if (!rot && !sy && alpha === undefined) { c.drawImage(s, x - 38 * k, y - 72 * k, w, h); return; }
    c.save(); c.globalAlpha = alpha === undefined ? 1 : alpha; c.translate(x, y); if (sy) c.scale(1.15, sy); if (rot) { c.translate(0, -12 * k); c.rotate(rot); c.translate(0, 26 * k); }
    c.drawImage(s, -38 * k, -72 * k, w, h); c.restore();
  }
  function fallen(e) {
    if (e.how === 'left') return;
    const me = e.slot >= 0, u = Math.min(1, e.deadT / 0.35), ease = 1 - (1 - u) * (1 - u), hop = Math.sin(u * Math.PI) * 34;
    const x = e.x + e.kx * ease, y = e.y + e.ky * ease, off = sim.a.id === 'arena' && !(x > 165 && x < 1435 && y > 145 && y < 716);
    if (!me && !sim.expert && e.deadT > 7) return;
    const alpha = off && u === 1 ? Math.max(0, 1 - (e.deadT - 0.35) * 2) : !me && !sim.expert && e.deadT > 6 ? 7 - e.deadT : 1;
    const kind = sim.expert ? (sim.a.bare ? 'bot' : 'suit') : me ? 'me' : 'bot', col = kind === 'me' ? G.COLORS[e.slot] : e.col || sim.color;
    if (e.how === 'press') return put(e, kind, col, x, y, 0, 0.28, alpha);
    put(e, kind, col, x, y - hop + (off && u === 1 ? (e.deadT - 0.35) * 260 : 0), (e.kx >= 0 ? 1 : -1) * 1.5 * ease, 0, alpha);
    if (kind === 'bot' && u < 1) for (let i = 0; i < 4; i++) { const a = e.id + i * 1.7; box(c, x + Math.cos(a) * 60 * u - 5, y - 30 + Math.sin(a) * 34 * u - Math.sin(u * 3.14) * 26, 10, 8, 3, '#AEB7C0'); }
  }

  function under() {
    const id = sim.a.id, S = sim;
    if (id === 'sushi') S.plates.forEach(function (p) {
      stamp('plate' + p.item, p.x, p.y, -42, -34, 86, 68, function (g) { ell(g, 3, 8, 36, 22, 'rgba(0,0,0,.3)'); A.stand(g, 'plate', 0, 26, 78, 52); A.icon(g, p.item, 0, -6, 46); });
    });
    else if (id === 'factory') {
      // The chevrons are one long strip picture per belt, slid along and cut to the belt.
      S.a.conveyors.forEach(function (r, n) {
        const o = ((S.t * r.v) % 50 + 50) % 50, d = r.v > 0 ? 1 : -1;
        const key = 'belt' + n + '|' + R + '|' + r.w + 'x' + r.h + d;
        let s = stamps[key];
        if (!s) {
          s = stamps[key] = document.createElement('canvas'); s.width = Math.ceil((r.w + 100) * R); s.height = Math.ceil(r.h * R);
          const g = s.getContext('2d'); g.scale(R, R);
          for (let x = 0; x < r.w + 100; x += 50) line(g, [x, 14, x + 13 * d, r.h / 2, x, r.h - 14], '#8C96AD', 6);
        }
        // The strip starts at r.x - 50 + o; show only the belt's inside, r.x + 4 to r.x + r.w - 4.
        const sx = (54 - o) * R, sy = 4 * R;
        c.drawImage(s, sx, sy, (r.w - 8) * R, (r.h - 8) * R, r.x + 4, r.y + 4, r.w - 8, r.h - 8);
      });
      if (S.press.phase === 'warn') {
        const q = quarter(S.press.q), u = 1 - S.press.t / S.press.dur;
        c.fillStyle = 'rgba(0,0,0,' + (0.1 + u * 0.4).toFixed(2) + ')'; c.fillRect(q.x, q.y, q.w, q.h);
        c.setLineDash([22, 12]); c.lineCap = 'butt'; c.strokeStyle = Math.floor(S.t * 6) % 2 ? '#E5483B' : CREAM; c.lineWidth = 7; c.strokeRect(q.x + 8, q.y + 8, q.w - 16, q.h - 16); c.setLineDash([]);
      }
    } else if (id === 'bomb') {
      S.bombs.forEach(function (m) { const u = 0.35 + 0.65 * (1 - m.t / m.dur); ell(c, m.x, m.y, m.r * u, m.r * 0.62 * u, 'rgba(0,0,0,.72)'); });
      // Walls come in two sizes, so each size is one cached picture.
      S.walls.forEach(function (w) { stamp('wall' + w.w.toFixed(1) + 'x' + w.h.toFixed(1), w.x, w.y, -2, -12, w.w + 8, w.h + 20, function (g) { slab(g, 0, -10, w.w, w.h + 4, 5, '#EBCB94', 6); }); });
    } else if (id === 'prison') {
      S.a.pads.forEach(function (p) { const off = S.dark > 0 || S.padCool > 0; stamp('lights' + off + (S.dark > 0), p[0], p[1], -62, -32, 128, 72, function (g) { slab(g, -54, -24, 108, 44, 14, off ? '#7D4A4A' : '#E5483B', 7); text(g, S.dark > 0 ? 'OFF' : 'LIGHTS', 0, -1, 24, off ? '#D9B5A8' : '#fff'); }); });
      if (S.dark <= 0) S.beams.forEach(function (m, i) {
        const x = i ? 1590 : 10, y = 190; c.fillStyle = 'rgba(255,221,130,.13)'; c.beginPath(); c.moveTo(x, y); c.lineTo(m.x - 150, m.y - 34); c.lineTo(m.x + 150, m.y + 34); c.closePath(); c.fill();
        ell(c, m.x, m.y, 165, 78, 'rgba(255,214,110,.82)');
      });
    } else if (id === 'space') S.a.pads.forEach(function (p, i) {
      const on = S.flash[i] > 0;
      stamp('pad' + on, p[0], p[1], -52, -34, 104, 72, function (g) { A.stand(g, 'pad', 0, 33, 98, 66); ell(g, 0, -4, 28, 13, on ? '#fff' : 'rgba(255,255,255,.28)'); });
    });
  }
  function quarter(q) { const b = sim.a.bounds, x = sim.split[0], y = sim.split[1]; return { x: q & 1 ? x : b.x, y: q & 2 ? y : b.y, w: q & 1 ? b.x + b.w - x : x - b.x, h: q & 2 ? b.y + b.h - y : y - b.y }; }

  function crowd() {
    const items = sim.ents.filter(function (e) { return !e.dead; }), S = sim;
    if (S.kids) S.kids.forEach(function (k) { items.push({ kid: k, y: k.y, id: -1 }); });
    if (S.a.trees) { S.a.trees.forEach(function (p) { items.push({ tree: p, y: p[1], id: -1 }); }); S.a.bushes.forEach(function (p) { items.push({ bush: p, y: p[1], id: -1 }); }); }
    items.sort(byY);
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (e.tree) { if (!skip.props) stamp('tree', e.tree[0], e.tree[1], -134, -264, 268, 290, function (g) { A.tree(g, 0, 0, 1); }); }
      else if (e.bush) { if (!skip.props) stamp('bush', e.bush[0], e.bush[1], -150, -138, 300, 158, function (g) { A.bush(g, 0, 0); }); }
      else if (e.kid) {
        if (skip.props) continue;
        const k = e.kid, z = 1.42 * S.a.s; if (k.state === 'away') continue; put(k, 'suit', k.col || S.color, k.x, k.y, 0, 0, k.fade < 1 ? k.fade : undefined, -1); if (k.fade < 0.6) continue;
        iconAt('kid' + k.i, k.x, k.y - 42 * z, 46 * z);
        const by = k.y - 78 * z + Math.sin(S.t * 5) * 6; c.beginPath(); c.moveTo(k.x - 14, by - 18); c.lineTo(k.x + 14, by - 18); c.lineTo(k.x, by); c.closePath(); c.fillStyle = '#FFC93C'; c.fill(); c.strokeStyle = WOOD; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
      } else if (!skip.people) put(e, kindOf(e), e.col || S.color, e.x, e.y);
    }
  }

  function over() {
    const S = sim, id = S.a.id;
    if (id === 'factory' && S.press.phase !== 'warn' && S.press.q >= 0) {
      const q = quarter(S.press.q), up = S.press.phase === 'rest' ? (S.press.dur - S.press.t) * 900 : 0;
      if (up < 900) { slab(c, q.x + 4, q.y + 4 - up, q.w - 8, q.h - 26, 18, '#6F7888', 18); slab(c, q.x + 34, q.y + 30 - up, q.w - 68, q.h - 84, 16, '#F0AE2E', 10); text(c, 'CRUNCH', q.x + q.w / 2, q.y + q.h / 2 - up, 92, INK); }
    } else if (id === 'bomb') S.bombs.forEach(function (m) {
      if (m.t > 0.45) return; const y = m.y - m.t * 1900; stamp('bomb', m.x, y, -60, -150, 120, 170, function (g) { A.stand(g, 'bomb-prop', 0, 8, 104, 145); }); A.star(c, m.x + 30, y - 134, 6, 17, 8, '#F7B92B');
    });
    else if (id === 'prison' && S.dark > 0) { c.fillStyle = 'rgba(6,9,24,.6)'; c.fillRect(0, 0, W, 810); }
    else if (id === 'space') S.a.pads.forEach(function (p, i) { if (S.flash[i] > 0) { c.fillStyle = 'rgba(150,232,255,' + (S.flash[i] * 1.1).toFixed(2) + ')'; c.fillRect(p[0] - 36, p[1] - 150, 72, 152); } });
    else if (id === 'club') {
      const fl = ['rgba(255,80,160,.09)', 'rgba(80,220,255,.09)', 'rgba(255,230,80,.08)'][Math.floor(S.t / S.beat) % 3]; c.fillStyle = fl; c.fillRect(45, 222, 1510, 575);
      const mark = 520, gap = 168; stamp('board', 330, 14, -4, -4, 952, 206, function (g) { slab(g, 0, 0, 938, 182, 24, '#3B8C93', 9); });
      c.save(); c.beginPath(); c.rect(340, 20, 920, 178); c.clip();
      for (let i = -1; i < S.moves.length; i++) {
        if (i < 0) continue; const m = S.moves[i], x = mark + ((S.movesFrom + i * S.beat - S.t) / S.beat) * gap;
        if (x > 1270) break;
        stamp('card' + (i === 0) + m.k + m.run, x, 32, 2, -4, gap - 4, 162, function (g) { const keep = c; c = g; try { slab(c, 8, 2, gap - 18, 140, 22, i === 0 ? '#FFD76A' : '#EBD3A4', 8); move(m, gap / 2, 77); } finally { c = keep; } });
      }
      c.restore(); box(c, mark - 6, 6, 12, 206, 6, '#FFC93C', WOOD, 2);
    } else if (id === 'gym' && S.count) {
      const g = S.count === 'GO', u = g ? 0 : 1 - (S.countT - Math.floor(S.countT)), r = 130 + (g ? 40 : 20 * (1 - Math.min(1, u * 4)));
      A.star(c, 800, 135, 10, r, r * 0.66, '#FFD76A', '#B5762A', 8); text(c, S.count, 800, 142, g ? 92 : 120, '#C23B2C');
    }
    fx.forEach(function (f) {
      const u = f.t / f.d;
      if (f.k === 'pow') A.star(c, f.x, f.y - 34 * S.a.s, 8, 34 * (0.6 + u * 0.6), 16 * (0.6 + u * 0.6), '#FFF3CF', '#E5A02E', 3);
      else if (f.k === 'burst') for (let i = 0; i < 12; i++) { const a = i * TAU / 12; ell(c, f.x + Math.cos(a) * 110 * u, f.y - 40 + Math.sin(a) * 90 * u, 10 * (1 - u), 10 * (1 - u), f.col); }
      else if (f.k === 'boom') { c.globalAlpha = 1 - u; ell(c, f.x, f.y, f.r * (0.7 + u * 0.4), f.r * 0.62 * (0.7 + u * 0.4), '#F7B92B'); ell(c, f.x, f.y - 20, f.r * (0.4 + u * 0.4), f.r * 0.4, '#fff'); c.globalAlpha = 1; }
    });
  }
  function move(m, x, y) {
    if (m.k === 'S') { slab(c, x - 34, y - 42, 24, 80, 8, WOOD, 4); slab(c, x + 10, y - 42, 24, 80, 8, WOOD, 4); return; }
    c.save(); c.translate(x, y); c.rotate(Math.atan2(m.y, m.x));
    (m.run ? [-32, 20] : [-6]).forEach(function (o) { const z = m.run ? 0.72 : 1; c.beginPath(); c.moveTo(o - 28 * z, -44 * z); c.lineTo(o + 40 * z, 0); c.lineTo(o - 28 * z, 44 * z); c.closePath(); c.fillStyle = c.strokeStyle = WOOD; c.fill(); c.lineWidth = 12; c.lineJoin = 'round'; c.stroke(); });
    c.restore();
  }

  // The camera swings to an empty corner. No characters are drawn at all, so nobody can peek.
  function distraction() {
    const n = sim.distractN, u = (G.DISTRACT - sim.distractT) / 0.16, slide = u < 1 ? (1 - u) * 260 * (n % 2 ? 1 : -1) : 0;
    c.save(); c.beginPath(); c.rect(0, 0, W, 810); c.clip(); c.translate(slide, 0); c.imageSmoothingEnabled = true;
    const sw = bg.width * 0.34, sh = bg.height * 0.34; c.drawImage(bg, n % 2 ? bg.width - sw : 0, n > 1 ? bg.height - sh : 0, sw, sh, -270, 0, W + 540, 810);
    c.fillStyle = 'rgba(30,36,48,.35)'; c.fillRect(-300, 0, W + 600, 810);
    const t = sim.t * 9, x = 800 + Math.sin(t * 0.5) * 60; A.star(c, 800, 400, 16, 420, 300, 'rgba(255,255,255,.55)');
    c.save(); c.translate(x, 690); c.rotate(Math.sin(t) * 0.18); c.scale(8, 8); A.character(c, n % 2 ? 'bot' : 'me', ['#F0AE2E', '#AEB7C0', '#D96AB8', '#AEB7C0'][n], 0, 2, Math.floor(t) % 4, 0); c.restore();
    text(c, ['LOOK AT ME!', 'BEEP BOOP!', 'TA-DAAA!', 'NOTHING TO SEE HERE'][n], 800, 96, 100, '#fff'); c.restore();
  }

  function pill(need, got, x, y, sz) {
    if (!got) return stamp('pill' + need.join() + sz, x, y, -4, -4, need.length * sz + 28, sz + 28, function (g) { const keep = c; c = g; try { pillDraw(need, null, 0, 0, sz); } finally { c = keep; } });
    pillDraw(need, got, x, y, sz);
  }
  function pillDraw(need, got, x, y, sz) { slab(c, x, y, need.length * sz + 16, sz + 10, (sz + 10) / 2, WOOD, 6); need.forEach(function (it, i) { const cx = x + 8 + (i + 0.5) * sz, cy = y + sz / 2 + 5; ell(c, cx, cy, sz * 0.42, sz * 0.42, !got || got[i] ? CREAM : '#3F2815'); if (!got || got[i]) A.icon(c, it, cx, cy, sz * 0.74); if (sim && sim.a.id === 'sushi') { const bx = cx - sz * 0.34, by = cy - sz * 0.3, br = sz * 0.17; ell(c, bx, by, br, br, INK); text(c, String(i + 1), bx, by + br * 0.08, Math.round(br * 1.5), '#fff'); } }); }

  // The player bar along the bottom. Its circles, icons and text cost the TV about half its frame rate when drawn
  // every frame, so it is drawn into its own canvas and copied, and redrawn only when something on it changes.
  let hudImg = null, hudFor = '';
  function hud() {
    const L = list(), big = L.length < 5, step = big ? 392 : Math.min(300, 1564 / L.length), w = step - (big ? 16 : 8);
    let key = R + '|' + (document.fonts ? document.fonts.status : '') + '|' + (sim && sim.need && !sim.expert ? sim.need.join() : '') + '|' + (sim && sim.a.distract ? 1 : 0);
    L.forEach(function (p) {
      const i = p.slot, inR = sim && sim.slots.indexOf(i) >= 0, e = inR ? sim.human(i) : null;
      key += '|' + i + ':' + p.name + ':' + p.score + ':' + (inR ? 1 : 0) + (e && e.dead && !sim.expert ? 1 : 0) + ':' + (inR ? sim.eyes[i] : 0) + ':' + (inR && sim.got ? sim.got[i].join('') : '');
    });
    if (hudFor !== key || !hudImg) {
      const keep = c, top = Math.floor(810 * R);
      hudImg = hudImg || document.createElement('canvas');
      if (hudImg.width !== cv.width || hudImg.height !== cv.height - top) { hudImg.width = cv.width; hudImg.height = cv.height - top; }
      c = hudImg.getContext('2d', { alpha: false }); c.setTransform(R, 0, 0, R, 0, -top);
      try { hudBar(L, big, step, w); } finally { c = keep; }
      hudFor = key;
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(hudImg, 0, Math.floor(810 * R)); c.restore();
    L.forEach(function (p, at) {
      const x = (big ? 24 : 18) + at * step;
      if (!p.conn && !p.bot) { box(c, x + w / 2 - (big ? 80 : 66), 788, big ? 160 : 132, 26, 13, WOOD); text(c, 'reconnecting…', x + w / 2, 802, big ? 20 : 17, '#fff', 'center', BODY); }
    });
  }
  function hudBar(L, big, step, w) {
    const g = c.createLinearGradient(0, 810, 0, 900); g.addColorStop(0, '#6B4526'); g.addColorStop(0.12, '#553519'); g.addColorStop(1, '#452A13'); c.fillStyle = g; c.fillRect(0, 810, W, 90);
    L.forEach(function (p, at) {
      const i = p.slot, x = (big ? 24 : 18) + at * step, inR = sim && sim.slots.indexOf(i) >= 0, e = inR ? sim.human(i) : null, out = !inR || (e && e.dead && !sim.expert);
      const slots = inR && sim.need && !sim.expert, ey = inR ? sim.eyes[i] : 0, two = slots || (sim && sim.a.distract);
      c.globalAlpha = out ? 0.38 : 1; slab(c, x, 817, w, 70, big ? 35 : 18, CREAM, 6);
      c.save(); if (big) c.translate(x + 38, 855); else { c.translate(x + 23, two ? 838 : 855); c.scale(0.56, 0.56); }
      c.translate(0, -3); A.ball(c, 0, 0, 29, 29, G.COLORS[i]); ell(c, 0, 0, 29, 29, null, 'rgba(58,42,22,.3)', 1.5); ell(c, -9, -4, 8, 8, '#FFFDF6'); ell(c, 9, -4, 8, 8, '#FFFDF6');
      if (out) { line(c, [-12, -9, -4, -1], INK, 4); line(c, [-4, -9, -12, -1], INK, 4); line(c, [5, -9, 13, -1], INK, 4); line(c, [13, -9, 5, -1], INK, 4); } else { ell(c, -8, -3, 4.4, 4.4, '#221A14'); ell(c, 10, -3, 4.4, 4.4, '#221A14'); }
      c.restore();
      if (big) text(c, p.name, x + 76, two ? 836 : 853, fit(p.name, 28, w - 150), INK, 'left');
      else { c.save(); c.beginPath(); c.rect(x + 42, 818, w - 84, 74); c.clip(); text(c, p.name, x + 44, two ? 836 : 853, 21, INK, 'left'); c.restore(); }
      const gap = big ? 36 : 24, r = big ? 15 : 10.5, sx = x + (big ? 90 : 20), sy = big ? 867 : 868;
      if (slots) for (let k = 0; k < 4; k++) { ell(c, sx + k * gap, sy, r, r, sim.got[i][k] ? '#fff' : '#E2CDA4', '#C4A673', 2); if (sim.got[i][k]) A.icon(c, sim.need[k], sx + k * gap, sy, r * 1.67); }
      for (let k = 0; k < ey; k++) A.eyes(c, x + (big ? (slots ? 248 : 98) : (slots ? 124 : 28)) + k * (big ? 42 : 36), sy, big ? 8.5 : 7.5);
      text(c, String(p.score), x + w - (big ? 32 : 22), big ? 854 : two ? 837 : 854, big ? 46 : 32, INK); c.globalAlpha = 1;
    });
  }
  function banner(s, col, sub) { slab(c, 300, 300, 1000, sub ? 210 : 160, 36, CREAM, 12); text(c, s, 800, sub ? 382 : 386, s.length > 24 ? 54 : 76, col); if (sub) text(c, sub, 800, 456, 34, SOFT, 'center', BODY); }

  function round() {
    background();
    let sx = 0, sy = 0; if (shake > 0.5) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; }
    c.fillStyle = INK; c.fillRect(0, 0, W, H);
    if (phase === 'play' && sim.distractT > 0) distraction();
    else {
      c.save(); c.beginPath(); c.rect(0, 0, W, 810); c.clip(); c.translate(sx, sy); if (!skip.bg) c.drawImage(bg, 0, 0, W, 810);
      if (phase === 'play') { if (!skip.under) under(); if (!skip.fallen) for (let i = 0; i < sim.ents.length; i++) if (sim.ents[i].dead) fallen(sim.ents[i]); if (!skip.crowd) crowd(); if (!skip.over) over(); }
      c.restore();
    }
    if (sim.need && !sim.expert && phase === 'play' && !skip.pill) pill(sim.need, null, 1600 - 4 * 66 - 34, 14, 66);
    if (!skip.hud) hud();
    if (phase === 'intro') {
      slab(c, 250, 170, 1100, 470, 44, CREAM, 14); text(c, sim.a.name, 800, 262, 104, INK); text(c, sim.a.twist, 800, 352, 40, SOFT, 'center', BODY);
      if (sim.need) pill(sim.need, null, 800 - 4 * 70 - 8, 400, 140);
      else { for (let i = 0; i < 7; i++) figure(sim.a.bare ? (sim.same ? 'bot' : 'tin') : 'suit', sim.same ? sim.color : G.SUITS[i % G.SUITS.length], 500 + i * 100, 560, undefined, 1.7, Math.floor(phaseT * 6 + i) % 4, sim.hat); }
      if (sim.battery) { slab(c, 520, 600, 560, 60, 30, '#D9483A', 7); text(c, 'Low batteries! The crowd will shrink', 800, 632, 28, '#fff'); }
    } else if (sim.ending >= 0 && sim.ending < 1.4) {
      const alive = sim.aliveHumans(), w = sim.how === 'exit' ? sim.winner : alive.length === 1 ? alive[0].slot : null;
      if (w === null || !players[w]) banner('Nobody is left!', INK); else banner(players[w].name + (sim.how === 'exit' ? ' got away!' : ' is the last one standing'), onWhite(w), sim.how === 'exit' ? 'Task finished: 2 points' : '');
    }
  }

  // ---------- menus ----------
  // Characters at 1.5 size, copied from the sprite cache: drawing them afresh every frame is too slow on a TV.
  function figure(kind, col, x, y, alpha, k, frame, hat) {
    k = k || 1.5;
    const s = A.sprite(kind, col, hat || 0, 2, frame || 0, false, k * R);
    if (alpha !== undefined) c.globalAlpha = alpha;
    c.drawImage(s, x - 38 * k, y - 72 * k, s.width / R, s.height / R); c.globalAlpha = 1;
  }
  // Font size that keeps s within maxW (long names would run into their neighbours).
    function fit(s, size, maxW, font) { c.font = '600 ' + size + 'px ' + (font || A.FONT); const w = c.measureText(s).width; return w > maxW ? Math.floor(size * maxW / w) : size; }
  function crowdRow(y, n, t) { for (let i = 0; i < n; i++) figure(i % 7 === 3 ? 'bot' : 'suit', G.SUITS[i % G.SUITS.length], 60 + i * 1480 / (n - 1), y + Math.max(0, Math.sin(t * 2 + i * 1.9)) * -7, undefined, 1.5, 0, i % 4); }
  // The QR code is hundreds of squares, too slow to draw every frame on a TV, so it is drawn once into its own canvas.
  let qrImg = null, qrFor = '';
  function qrBox(x, y, size) {
    slab(c, x, y, size, size, 22, '#FFFFFF', 7); if (!qr) return;
    const n = qr.getModuleCount(), m = (size - 44) / n, key = code + '|' + R + '|' + size;
    if (qrFor !== key || !qrImg) {
      qrImg = qrImg || document.createElement('canvas'); qrImg.width = qrImg.height = Math.ceil((size - 44) * R);
      const q2 = qrImg.getContext('2d'); q2.setTransform(R, 0, 0, R, 0, 0); q2.fillStyle = '#fff'; q2.fillRect(0, 0, size, size); q2.fillStyle = '#000';
      for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) q2.fillRect(q * m, r * m, m + 0.6, m + 0.6);
      qrFor = key;
    }
    c.drawImage(qrImg, x + 22, y + 22, size - 44, size - 44);
  }
  // The parts of the lobby that never move are drawn once into their own canvas; a TV is too slow to redraw them every frame.
  let lobbyImg = null, lobbyFor = '';
  function backdrop() { const p = A.pic('lobby'); if (p) c.drawImage(p, 0, 0, W, H); else { c.fillStyle = '#E9C98D'; c.fillRect(0, 0, W, H); } }
  function lobbyStill() {
    const key = code + '|' + joinUrl + '|' + R + '|' + !!qr + '|' + (document.fonts ? document.fonts.status : '');
    if (lobbyFor === key && lobbyImg) return lobbyImg;
    const keep = c;
    lobbyImg = lobbyImg || document.createElement('canvas'); lobbyImg.width = cv.width; lobbyImg.height = cv.height;
    c = lobbyImg.getContext('2d', { alpha: false }); c.setTransform(R, 0, 0, R, 0, 0);
    try {
      backdrop(); slab(c, 44, 22, 1052, 698, 44, CREAM, 12); slab(c, 1126, 22, 430, 698, 44, CREAM, 12);
      text(c, 'Unfindable', 80, 112, 138, INK, 'left');
      text(c, 'Find the humans in the crowd. Punch them before they find you.', 86, 212, 33, SOFT, 'left', BODY);
      qrBox(1181, 46, 320); text(c, 'Scan to join', 1341, 400, 46, INK);
      // The address is long, so it goes on two lines: the site, then the page.
      const addr = joinUrl.replace(/^https?:\/\//, '').replace(/\/pad\.html$/, '/pad').replace(/\/p\.html$/, ''), cut = addr.lastIndexOf('/', addr.length - 5);
      text(c, 'or open this on your phone', 1341, 434, 22, INK, 'center', BODY);
      text(c, addr.slice(0, cut + 1), 1341, 462, 20, INK, 'center', BODY);
      text(c, addr.slice(cut + 1), 1341, 488, 24, INK, 'center', BODY);
      for (let i = 0; i < 4; i++) { slab(c, 1189 + i * 78, 508, 68, 80, 16, '#FFD27A', 7); text(c, code.charAt(i), 1223 + i * 78, 550, 60, INK); }
      text(c, 'Wi-Fi or mobile data both work', 1341, 622, 22, SOFT, 'center', BODY);
    } finally { c = keep; }
    lobbyFor = key;
    return lobbyImg;
  }
  function lobby() {
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(lobbyStill(), 0, 0); c.setTransform(R, 0, 0, R, 0, 0);
    for (let i = 0; i < players.length; i++) {
      const x = 80 + (i % 5) * 198, y = 272 + Math.floor(i / 5) * 160, p = players[i]; if (p) slab(c, x, y, 184, 142, 22, '#FFFAEF', 6); else box(c, x, y, 184, 146, 22, '#F1DFBA');
      if (p) {
        figure('me', G.COLORS[i], x + 93, y + 94 + Math.sin(phaseT * 4 + i) * 2, p.conn || p.bot ? 1 : 0.4);
        text(c, p.name, x + 93, y + 113, fit(p.name, 26, 172), INK); text(c, p.bot ? (set.botLevel === 'hard' ? 'Computer, hard' : 'Computer, easy') : p.conn ? (p.rtt ? 'signal ' + Math.max(1, Math.round(p.rtt / 2)) + ' ms' : 'connected') : 'reconnecting…', x + 93, y + 135, 17, SOFT, 'center', BODY);
      } else text(c, 'Join', x + 93, y + 76, 32, '#B39667');
    }
    const n = people().length + (set.bots ? 1 : 0), a = set.arena === 'random' ? 'Random arena' : G.BY_ID[set.arena].name;
    slab(c, 80, 604, 976, 84, 26, WOOD, 8); text(c, 'First to ' + set.target + '   ·   ' + a + (set.expert ? '   ·   Expert' : '') + (set.same ? '   ·   One look' : ''), 570, 647, 40, '#fff');
    text(c, !online ? 'Connecting to the game server…' : n === 0 ? 'Waiting for players' : n === 1 ? 'Start to practise, or wait for a rival' : (games ? 'The host presses Start' : 'Press Start on any phone'), 1341, 676, 28, INK, 'center', BODY);
    crowdRow(850, 15, phaseT);
  }
  function scores(win) {
    backdrop();
    const L = list(), title = win && players[champion] ? players[champion].name + ' wins the match!' : lastHow && lastHow.how === 'stopped' ? 'Round stopped' : lastHow && lastHow.winner !== null && players[lastHow.winner] ? players[lastHow.winner].name + ' wins the round' : 'Nobody survived';
    const two = L.length > 4, bw = two ? 730 : 1080;
    slab(c, 200, 34, 1200, 124, 44, win ? '#FFD76A' : CREAM, 12); text(c, title, 800, 100, fit(title, 82, 1120), INK); if (win) { A.stand(c, 'trophy', 130, 190, 170, 170); A.stand(c, 'trophy', 1470, 190, 170, 170); }
    L.slice().sort(function (p, q) { return q.score - p.score; }).forEach(function (p, i) {
      const x = two ? 60 + Math.floor(i / 5) * 750 : 260, y = two ? 180 + (i % 5) * 112 : 200 + i * 126, h = two ? 98 : 110, m = y + h / 2 + 2, d = lastDelta[p.slot] || 0, u = Math.min(1, phaseT / 0.7);
      slab(c, x, y, bw, h - 8, 30, CREAM, 8); figure('me', G.COLORS[p.slot], x + 66, y + h - 12, undefined, 1.45, win && p.slot === champion ? Math.floor(phaseT * 6) % 4 : 0);
      text(c, p.name, x + 130, m, fit(p.name, 42, (two ? 390 : 400) - 146), INK, 'left');
      const bx = x + (two ? 390 : 400), bl = two ? 130 : 400; box(c, bx, m - 16, bl, 32, 16, '#E9D6AE'); const now = p.score - d * (1 - u), w = bl * Math.max(0, Math.min(1, now / set.target)); if (w > 6) box(c, bx, m - 16, w, 32, 16, G.COLORS[p.slot]);
      text(c, (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d), x + bw - 155, m, 44, d > 0 ? '#2E8B46' : d < 0 ? '#D0392B' : '#A8916B'); text(c, String(p.score), x + bw - 65, m, 60, INK);
    });
    slab(c, 300, 754, 1000, win ? 78 : 118, 34, CREAM, 8);
    text(c, win ? (games ? 'The host can start a new match' : 'Press Play again on any phone') : 'First to ' + set.target + (games ? '. The host picks the next arena' : '. Pick the next arena on any phone'), 800, 792, 36, INK, 'center', BODY);
    if (!win) text(c, 'Next: ' + (set.arena === 'random' ? 'Random arena' : G.BY_ID[set.arena].name) + '     Join code: ' + code, 800, 842, 40, INK);
  }

  // ---------- main loop ----------
  let last = performance.now(), slow = 0, fixed = false, frames = [], drawMs = 0, skip = {};
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = now - last; last = now;
    const dt = Math.max(0, Math.min(0.1, raw / 1000));
    phaseT += dt;
    const t = performance.now();
    list().forEach(function (p) {
      if (p.conn || !p.gone) return;
      const away = t - p.gone;
      if (phase === 'play' && away > 12000 && sim && sim.human(p.slot)) sim.drop(p.slot);
      if ((phase === 'lobby' && away > 12000) || ((phase === 'scores' || phase === 'champion') && away > 60000)) { players[p.slot] = null; push(); }
    });
    if (phase !== 'lobby' && !people().length) { sim = null; go('lobby'); }
    if (phase === 'intro' && phaseT > (sim.need ? 4.6 : 3)) go('play');
    if (phase === 'play') {
      const n = Math.max(1, Math.ceil(dt * 60 - 0.2));
      // Computer players decide once a frame. With no phone player left in the round they finish it off,
      // and after 25 seconds of that the round ends anyway.
      const alone = bots.length && !sim.aliveHumans().some(function (e) { return players[e.slot] && !players[e.slot].bot; });
      aloneT = alone ? aloneT + dt : 0;
      if (aloneT > 25 && sim.ending < 0) { sim.ending = 0.5; sim.how = 'standing'; }
      for (let b = 0; b < bots.length; b++) bots[b].update(dt, alone);
      for (let i = 0; i < n; i++) sim.step(dt / n);
      const ev = sim.events; sim.events = []; ev.forEach(handle); music();
      if (sim.over) endRound(false);
    }
    shake *= Math.pow(0.002, dt); fx = fx.filter(function (f) { f.t += dt; return f.t < f.d; });

    c.setTransform(R, 0, 0, R, 0, 0);
    if (phase === 'lobby') lobby(); else if (phase === 'scores') scores(false); else if (phase === 'champion') scores(true); else round();
    if (!online && phase !== 'lobby') { slab(c, 500, 20, 600, 60, 30, '#D9483A', 7); text(c, 'Connection lost. Reconnecting…', 800, 51, 28, '#fff'); }
    if (replaced) { c.fillStyle = INK; c.fillRect(0, 0, W, H); text(c, 'The game moved to another screen', 800, 420, 60, '#fff'); text(c, 'Reload this page to bring it back here', 800, 490, 32, '#fff', 'center', BODY); }
    if (ac && ac.state !== 'running' && phase === 'lobby') { slab(c, 600, 862, 400, 32, 16, CREAM, 3); text(c, 'Press OK or click once for sound', 800, 879, 21, INK, 'center', BODY); }

    // If drawing itself is too slow for several seconds, use a smaller picture instead of dropping frames.
    drawMs = drawMs * 0.95 + (performance.now() - t) * 0.05;
    if (phase === 'play' && raw < 200) { slow = raw > 24 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 90 && !fixed) {
      // If even the smallest picture is no faster, the screen itself is slow (30 Hz), so go back to full quality.
      slow = 0; if (tier < TIERS.length - 1) tier++; else { tier = 0; fixed = true; } resize();
    } }
    if (raw < 1000) { frames.push(raw); if (frames.length > 120) frames.shift(); }
    if (debug) {
      const avg = frames.reduce(function (a, b) { return a + b; }, 0) / frames.length;
      box(c, 10, 10, 640, 40 + 28 * list().length, 8, 'rgba(0,0,0,.8)'); text(c, Math.round(1000 / avg) + ' fps   draw ' + drawMs.toFixed(1) + ' ms   ' + cv.width + 'px', 24, 32, 20, '#fff', 'left', 'monospace');
      list().forEach(function (p, i) { const g = (p.gaps || []).slice().sort(function (a, b) { return a - b; }); text(c, p.name + '  one-way ~' + (p.rtt / 2).toFixed(1) + ' ms  ' + (t - (p.direct || 0) < 1000 ? 'direct' : 'via server') + '  worst gap ' + (g.length ? g[g.length - 1].toFixed(0) : '-') + ' ms', 24, 60 + i * 28, 20, G.COLORS[p.slot], 'left', 'monospace'); });
    }
  }
  requestAnimationFrame(frame);
  if (debug) window.__tv = { get sim() { return sim; }, set: set, players: players, start: startRound, get phase() { return phase; }, get tier() { return tier; }, get drawMs() { return drawMs; } };
})();
