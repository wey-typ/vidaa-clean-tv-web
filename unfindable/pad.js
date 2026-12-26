// The phone controller. Every touch goes out at once, as one tiny packet holding the whole controller.
(function () {
  'use strict';
  const $ = function (id) { return document.getElementById(id); }, G = window.Game;
  const store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  let pid = store.get('pid');
  if (!pid) { pid = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('pid', pid); }
  $('name').value = store.get('name') || '';
  // The QR code carries the room code, so people who scan it never have to type it.
  const scanned = window.Relay.cleanCode((/[?&]c=([A-Za-z]{4})/.exec(location.search) || [])[1]);
  $('code').value = scanned || window.Relay.cleanCode(store.get('code'));
  // The relay knows this phone by a short id that stays the same, so it gets its own seat back after a drop.
  const rid = (pid.replace(/[^a-z0-9]/g, '') + 'xxxxxx').slice(0, 16);
  if (scanned) $('code').style.display = 'none';

  let link = null, everIn = false, dc = null, pc = null, joined = false, tvOn = false, st = null, full = false, moved = false, retry = 250;

  // ---------- sending ----------
  const pkt = new Uint8Array(7);
  let seq = 0, x = 0, y = 0, running = false, punches = 0, looks = 0, lastSent = 0;
  function send() {
    seq = (seq + 1) & 0xffff;
    pkt[0] = seq >> 8; pkt[1] = seq & 255; pkt[2] = x & 255; pkt[3] = y & 255; pkt[4] = running ? 1 : 0; pkt[5] = punches; pkt[6] = looks;
    // Both routes carry the same packet and the TV uses whichever arrives first.
    const now = performance.now();
    if (dc && dc.readyState === 'open') dc.send(pkt);
    // The relay is the backup route: every change goes through it unless the direct channel is open,
    // then only a slow refresh. At most 25 a second, so a busy thumb cannot flood it.
    else if (link && link.isOpen()) relaySoon();
    if (dc && dc.readyState === 'open' && now - relayAt > 500) relaySoon();
    lastSent = now;
  }
  let relayAt = 0, relayTimer = 0;
  function relaySoon() {
    if (relayTimer) return;
    const wait = Math.max(0, 40 - (performance.now() - relayAt));
    relayTimer = setTimeout(function () {
      relayTimer = 0; relayAt = performance.now();
      if (link && link.buffered() < 400) link.send({ data: { t: 'in', b: Array.prototype.slice.call(pkt) } });
    }, wait);
  }
  function tell(o) { if (link) link.send({ data: o }); }
  // A steady trickle keeps the phone's Wi-Fi radio awake (a sleeping radio adds delay) and repairs lost packets.
  setInterval(function () {
    if (!st || st.phase !== 'play' || document.hidden || performance.now() - lastSent < 30) return;
    if (!(dc && dc.readyState === 'open') && performance.now() - lastSent < 200) return;
    send();
  }, 33);

  // ---------- delay check ----------
  let rtt = 0, best = 0, pings = {}, pingN = 0;
  function pong(n) { const t = pings[n]; if (!t) return; delete pings[n]; const d = performance.now() - t; best = best ? Math.min(best, d) : d; }
  setInterval(function () {
    if (!joined || document.hidden) return;
    if (best) rtt = rtt ? rtt * 0.6 + best * 0.4 : best;
    best = 0; pings = {}; pingN++; pings[pingN] = performance.now();
    tell({ t: 'ping', n: pingN, rtt: rtt });
    if (dc && dc.readyState === 'open') dc.send(String(pingN));
    $('ping').textContent = rtt ? 'delay ' + Math.max(1, Math.round(rtt / 2)) + ' ms' : '';
  }, 1000);

  // ---------- connection ----------
  function direct() {
    if (!window.RTCPeerConnection) return;
    if (pc) pc.close();
    dc = null;
    const me = pc = new RTCPeerConnection({ iceServers: window.Relay.ICE }); me.wait = [];
    const ch = me.createDataChannel('pad', { ordered: false, maxRetransmits: 0 }); ch.binaryType = 'arraybuffer';
    ch.onopen = function () { if (pc === me) dc = ch; };
    ch.onclose = function () { if (dc === ch) dc = null; };
    ch.onmessage = function (m) { pong(+m.data); };
    me.onicecandidate = function (e) { if (e.candidate) tell({ t: 'rtc', ice: e.candidate }); };
    me.createOffer().then(function (o) { return me.setLocalDescription(o); }).then(function () { tell({ t: 'rtc', offer: me.localDescription }); }).catch(function () {});
  }
  function signal(d) {
    const me = pc; if (!me) return;
    if (d.answer) me.setRemoteDescription(d.answer).then(function () { me.wait.forEach(function (i) { me.addIceCandidate(i).catch(function () {}); }); me.wait = null; }).catch(function () {});
    else if (d.ice) { if (me.wait) me.wait.push(d.ice); else me.addIceCandidate(d.ice).catch(function () {}); }
  }
  function hello() { full = false; seq = 0; tell({ t: 'hello', pid: pid, name: $('name').value });}
  function handle(d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'state') { if (!st) { direct(); store.set('code', $('code').value); $('err').textContent = ''; } everIn = true; st = d; show(); }
    else if (d.t === 'pong') pong(d.n);
    else if (d.t === 'rtc') signal(d);
    else if (d.t === 'buzz') { if (navigator.vibrate) navigator.vibrate(d.ms); }
    else if (d.t === 'full') { full = true; show(); }
    else if (d.t === 'moved') { moved = true; joined = false; if (link) link.close(); link = null; show(); }
    else if (d.t === 'music') music(d.st);
  }
  // YouTube Music on the TV: the music button appears once the TV says it can play music.
  let ytm = null, ytmLoading = null, ytmLast = null;
  function music(state) {
    ytmLast = state;
    if (ytm) { ytm.onState(state); return; }
    if (ytmLoading) return;
    ytmLoading = import('../ytmusic/phone.js?v=1').then(function (mod) { ytm = mod.createPhoneMusic({ send: tell }); ytm.onState(ytmLast); })
      .catch(function (e) { ytmLoading = null; console.error('ytmusic', e); });
  }
  function badCode() {
    joined = false; store.set('code', ''); $('code').style.display = ''; $('code').value = '';
    $('err').textContent = 'No game with that code. Check the 4 letters on the TV.'; show();
  }
  // Connect once the code is known. The relay only lets phones into a room the TV has opened.
  function connect() {
    if (link || !joined) return;
    link = window.Relay.open({
      role: 'phone', code: $('code').value, id: rid,
      onOpen: function () { tvOn = true; st = null; hello(); show(); },
      onMessage: function (m) { if (m.type === 'msg') handle(m.data); },
      onRefused: function (c) {
        if (c === 4004 && !everIn) { link.close(); link = null; badCode(); return false; }
        if (c === 4008) { full = true; show(); return true; }
        if (c === 4010) { moved = true; joined = false; link.close(); link = null; show(); return false; }
        tvOn = false; st = null; show(); return true;   // the TV is off or reloading: keep trying
      },
      onClose: function () { tvOn = false; st = null; dc = null; show(); }
    });
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) letGo(); else if (!moved && link) link.wake(); });
  window.addEventListener('blur', letGo);

  // ---------- touch controls ----------
  const R = 62, DEAD = 11, L = $('L'), ring = $('ring'), nub = $('nub');
  let sid = null, ox = 0, oy = 0;
  function stick(px, py) {
    let dx = px - ox, dy = py - oy; const d = Math.sqrt(dx * dx + dy * dy);
    // The ring follows the thumb, so turning back is instant and never needs a long drag.
    if (d > R) { ox += dx * (1 - R / d); oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; ring.style.left = ox + 'px'; ring.style.top = oy + 'px'; }
    nub.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    const nx = d < DEAD ? 0 : Math.round(dx / Math.min(d, R) * 100), ny = d < DEAD ? 0 : Math.round(dy / Math.min(d, R) * 100);
    if (nx !== x || ny !== y) { x = nx; y = ny; send(); }
  }
  function unstick() { sid = null; L.classList.remove('on'); nub.style.transform = ''; ring.style.left = ring.style.top = ''; if (x || y) { x = y = 0; send(); } }
  function hold(el, id) { try { el.setPointerCapture(id); } catch (e) { /* pointer already gone */ } }
  L.addEventListener('pointerdown', function (e) {
    e.preventDefault(); if (sid !== null) return;
    sid = e.pointerId; hold(L, sid); const b = L.getBoundingClientRect(); ox = e.clientX - b.left; oy = e.clientY - b.top;
    ring.style.left = ox + 'px'; ring.style.top = oy + 'px'; L.classList.add('on');
  });
  L.addEventListener('pointermove', function (e) { if (e.pointerId === sid) stick(e.clientX, e.clientY); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (k) { L.addEventListener(k, function (e) { if (e.pointerId === sid) unstick(); }); });

  function key(el, down, up) {
    const ids = {};
    el.addEventListener('pointerdown', function (e) { e.preventDefault(); ids[e.pointerId] = 1; hold(el, e.pointerId); el.classList.add('on'); down(); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (k) {
      el.addEventListener(k, function (e) { if (!ids[e.pointerId]) return; delete ids[e.pointerId]; if (!Object.keys(ids).length) { el.classList.remove('on'); if (up) up(); } });
    });
  }
  key($('punch'), function () { punches = (punches + 1) & 255; send(); });
  key($('look'), function () { looks = (looks + 1) & 255; send(); });
  key($('run'), function () { running = true; send(); }, function () { running = false; send(); });
  function letGo() { if (sid !== null) unstick(); if (running) { running = false; $('run').classList.remove('on'); send(); } }
  // Stops iPhones from zooming, scrolling or showing the magnifier during play.
  $('pad').addEventListener('touchstart', function (e) { if (e.target.tagName !== 'BUTTON') e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', function (e) { if (!$('menu').contains(e.target)) e.preventDefault(); }, { passive: false });
  ['gesturestart', 'contextmenu', 'dblclick'].forEach(function (k) { document.addEventListener(k, function (e) { e.preventDefault(); }); });

  // ---------- screens ----------
  function screen(id) { ['join', 'wait', 'menu', 'pad'].forEach(function (k) { $(k).classList.toggle('on', k === id); }); if (id !== 'pad') { letGo(); $('sheet').classList.remove('on'); } }
  function wait(t, p) { $('wt').textContent = t; $('wp').textContent = p; screen('wait'); }
  function show() {
    if (moved) return wait('Opened in another tab', 'Close this one, or reload to play here.');
    if (!joined) return screen('join');
    if (!link || (!tvOn && !everIn)) return wait('Connecting…', 'Looking for the game on the TV.');
    if (!tvOn) return wait('Waiting for the TV', 'The game on the TV was closed or is reloading. Open Unfindable on the TV again.');
    if (full) return wait('The game is full', 'Ten players are already in. You can join when someone leaves.');
    if (!st) return wait('Joining…', '');
    const c = G.COLORS[st.slot], me = st.roster[st.slot];
    document.documentElement.style.setProperty('--me', c);
    if (st.phase === 'play' || st.phase === 'intro') {
      const can = !!(G.BY_ID[st.arena] && G.BY_ID[st.arena].distract);
      $('pad').classList.toggle('nolook', !can); $('eyes').textContent = st.eyes + ' left'; $('look').style.opacity = st.eyes ? 1 : 0.35;
      $('tn').textContent = me.name;
      let t = '', p = '';
      if (!st.inRound) { t = 'You are in next round'; p = 'Watch the TV and look for the humans.'; }
      else if (st.phase === 'intro') { t = 'Eyes on the TV'; p = G.BY_ID[st.arena].name + ': ' + G.BY_ID[st.arena].twist; }
      else if (!st.alive) { t = 'You are out!'; p = 'Back in next round.'; }
      $('mt').textContent = t; $('mp').textContent = p; $('msg').classList.toggle('on', !!t);
      // A thumb resting on the stick during the intro must work the moment play starts.
      if (st.phase === 'play') { if (t) letGo(); else send(); }
      return screen('pad');
    }
    $('yn').textContent = me.name; $('you').classList.toggle('dark', G.LIGHT[st.slot]);
    const res = $('res'); res.textContent = '';
    st.roster.forEach(function (p, i) { if (!p) return; const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); d.style.borderColor = G.COLORS[i]; a.textContent = p.name; b.textContent = p.score; d.appendChild(a); d.appendChild(b); res.appendChild(d); });
    [].forEach.call($('arenas').children, function (b) { b.setAttribute('aria-pressed', String(b.value === st.set.arena)); });
    if (!dirty) $('tv').textContent = st.set.target;
    $('exp').setAttribute('aria-pressed', String(st.set.expert)); $('exp').textContent = st.set.expert ? 'On' : 'Off';
    $('start').textContent = st.phase === 'champion' ? 'Play again' : st.phase === 'scores' ? 'Next round' : st.roster.filter(Boolean).length > 1 ? 'Start' : 'Practise alone';
    $('newm').style.display = st.phase === 'lobby' ? 'none' : '';
    screen('menu');
  }

  [{ id: 'random', name: 'Surprise me', twist: 'A random arena every round' }].concat(G.ARENAS).forEach(function (a) {
    const b = document.createElement('button'), s = document.createElement('small'); b.value = a.id; b.textContent = a.name; s.textContent = a.twist; b.appendChild(s);
    b.onclick = function () { tell({ t: 'set', arena: a.id }); }; $('arenas').appendChild(b);
  });
  let dirty = 0;
  function bump(d) { const v = Math.max(1, Math.min(99, +$('tv').textContent + d)); $('tv').textContent = v; clearTimeout(dirty); dirty = setTimeout(function () { dirty = 0; }, 400); tell({ t: 'set', target: v }); }
  function repeat(el, d) { let h = 0, r = 0; const end = function () { clearTimeout(h); clearInterval(r); }; el.onpointerdown = function () { end(); bump(d); h = setTimeout(function () { r = setInterval(function () { bump(d); }, 70); }, 400); }; el.onpointerup = el.onpointercancel = el.onpointerleave = end; el.onclick = function (e) { if (e.detail === 0) bump(d); }; }
  repeat($('tm'), -1); repeat($('tp'), 1);
  $('exp').onclick = function () { tell({ t: 'set', expert: !st.set.expert }); };
  $('start').onclick = function () { tell({ t: 'start' }); };
  $('newm').onclick = function () { tell({ t: 'lobby' }); };
  $('opt').onclick = function () { letGo(); $('sheet').classList.add('on'); };
  $('cont').onclick = function () { $('sheet').classList.remove('on'); };
  $('stop').onclick = function () { tell({ t: 'end' }); $('sheet').classList.remove('on'); };
  function leave() { tell({ t: 'leave' }); joined = false; st = null; show(); }
  $('leave').onclick = $('leave2').onclick = leave;

  let awake = null;
  function join() {
    $('code').value = window.Relay.cleanCode($('code').value) || $('code').value.trim().toUpperCase();
    if (!window.Relay.cleanCode($('code').value)) { $('code').style.display = ''; $('err').textContent = 'Type the 4 letters shown on the TV.'; $('code').focus(); return; }
    joined = true; store.set('name', $('name').value); $('name').blur();
    try { awake = awake || new window.NoSleep(); const r = awake.enable(); if (r && r.catch) r.catch(function () {}); } catch (e) { /* screen may dim, game still works */ }
    const el = document.documentElement;
    if (/Android/.test(navigator.userAgent) && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(function () { return screen_lock(); }).catch(function () {});
    if (link && link.isOpen()) hello(); else connect(); show();
  }
  function screen_lock() { return window.screen.orientation && window.screen.orientation.lock ? window.screen.orientation.lock('landscape') : null; }
  $('go').onclick = join;
  $('name').onkeydown = $('code').onkeydown = function (e) { if (e.key === 'Enter') join(); };
})();
