// The phone controller. Every touch goes out at once, as one tiny packet holding the whole controller.
(function () {
  'use strict';
  const $ = function (id) { return document.getElementById(id); }, G = window.Game;
  const games = window.Relay.games; // set inside the Games app: already connected, with a name
  const store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { if (games && (k === 'name' || k === 'code')) return; try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  let pid = store.get('pid');
  if (games) pid = games.me.id;
  if (!pid) { pid = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('pid', pid); }
  $('name').value = games ? games.me.name : store.get('name') || '';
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
    else if (d.t === 'again') { if (joined && !moved) hello(); }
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

  // ---------- button layout: positions saved per phone, separately for portrait and landscape ----------
  // x, y: centre as a share of the screen; s: diameter as a share of the screen's short side.
  const DEFAULT = {
    landscape: { stick: { x: 0.2, y: 0.6 }, punch: { x: 0.8, y: 0.65, s: 0.5 }, run: { x: 0.59, y: 0.3, s: 0.3 }, look: { x: 0.86, y: 0.23, s: 0.3 } },
    portrait: { stick: { x: 0.3, y: 0.76 }, punch: { x: 0.74, y: 0.8, s: 0.44 }, run: { x: 0.8, y: 0.57, s: 0.28 }, look: { x: 0.42, y: 0.55, s: 0.28 } }
  };
  const PARTS = ['punch', 'run', 'look'];
  let saved = {}; try { saved = JSON.parse(store.get('layout') || '{}') || {}; } catch (e) { saved = {}; }
  function orient() { return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait'; }
  function layout() { const o = orient(), d = DEFAULT[o], m = saved[o] || {}, out = {}; ['stick'].concat(PARTS).forEach(function (k) { out[k] = Object.assign({}, d[k], m[k]); }); return out; }
  function place() {
    const W = window.innerWidth, H = window.innerHeight, v = Math.min(W, H), l = layout();
    PARTS.forEach(function (k) {
      const el = $(k), d = Math.round(l[k].s * v);
      el.style.width = el.style.height = d + 'px'; el.style.left = (l[k].x * W - d / 2) + 'px'; el.style.top = (l[k].y * H - d / 2) + 'px';
      el.style.setProperty('--fs', Math.max(15, Math.round(d * (k === 'punch' ? 0.17 : 0.15))) + 'px');
    });
    $('home').style.left = l.stick.x * W + 'px'; $('home').style.top = l.stick.y * H + 'px';
    if (sid === null) { ring.style.left = l.stick.x * W + 'px'; ring.style.top = l.stick.y * H + 'px'; }
  }
  function keep(k, part) { const o = orient(); saved[o] = saved[o] || {}; saved[o][k] = Object.assign({}, layout()[k], part); store.set('layout', JSON.stringify(saved)); place(); }
  window.addEventListener('resize', place);
  window.addEventListener('orientationchange', function () { setTimeout(place, 200); });

  // ---------- touch controls ----------
  const R = 62, DEAD = 11, L = $('L'), ring = $('ring'), nub = $('nub');
  let sid = null, ox = 0, oy = 0, editing = false, sel = null;
  function stick(px, py) {
    let dx = px - ox, dy = py - oy; const d = Math.sqrt(dx * dx + dy * dy);
    // The ring follows the thumb, so turning back is instant and never needs a long drag.
    if (d > R) { ox += dx * (1 - R / d); oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; ring.style.left = ox + 'px'; ring.style.top = oy + 'px'; }
    nub.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    nub.style.setProperty('--ex', (dx / R * 5).toFixed(1) + 'px'); nub.style.setProperty('--ey', (dy / R * 5).toFixed(1) + 'px');
    const nx = d < DEAD ? 0 : Math.round(dx / Math.min(d, R) * 100), ny = d < DEAD ? 0 : Math.round(dy / Math.min(d, R) * 100);
    if (nx !== x || ny !== y) { x = nx; y = ny; send(); }
  }
  function unstick() { sid = null; L.classList.remove('on'); nub.style.transform = ''; nub.style.removeProperty('--ex'); nub.style.removeProperty('--ey'); place(); if (x || y) { x = y = 0; send(); } }
  function hold(el, id) { try { el.setPointerCapture(id); } catch (e) { /* pointer already gone */ } }
  L.addEventListener('pointerdown', function (e) {
    e.preventDefault(); if (editing || sid !== null) return;
    sid = e.pointerId; hold(L, sid); ox = e.clientX; oy = e.clientY;
    ring.style.left = ox + 'px'; ring.style.top = oy + 'px'; L.classList.add('on');
  });
  L.addEventListener('pointermove', function (e) { if (e.pointerId === sid) stick(e.clientX, e.clientY); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (k) { L.addEventListener(k, function (e) { if (e.pointerId === sid) unstick(); }); });

  // ---------- arranging the buttons ----------
  function select(k) { sel = k; ['home'].concat(PARTS).forEach(function (q) { $(q).classList.toggle('sel', q === (k === 'stick' ? 'home' : k)); }); $('esm').disabled = $('ebg').disabled = !k || k === 'stick'; }
  function draggable(el, k) {
    let id = null, sx = 0, sy = 0, bx = 0, by = 0;
    el.addEventListener('pointerdown', function (e) {
      if (!editing) return; e.preventDefault(); e.stopPropagation();
      id = e.pointerId; hold(el, id); sx = e.clientX; sy = e.clientY; const l = layout()[k]; bx = l.x; by = l.y; select(k);
    });
    el.addEventListener('pointermove', function (e) {
      if (e.pointerId !== id) return;
      const W = window.innerWidth, H = window.innerHeight;
      keep(k, { x: Math.max(0.05, Math.min(0.95, bx + (e.clientX - sx) / W)), y: Math.max(0.08, Math.min(0.95, by + (e.clientY - sy) / H)) });
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { el.addEventListener(t, function (e) { if (e.pointerId === id) id = null; }); });
  }
  draggable($('home'), 'stick'); PARTS.forEach(function (k) { draggable($(k), k); });
  function resizeSel(f) { if (!sel || sel === 'stick') return; keep(sel, { s: Math.max(0.18, Math.min(0.62, layout()[sel].s * f)) }); }
  $('esm').onclick = function () { resizeSel(1 / 1.12); };
  $('ebg').onclick = function () { resizeSel(1.12); };
  $('erst').onclick = function () { delete saved[orient()]; store.set('layout', JSON.stringify(saved)); select(null); place(); };
  function arrange(on) {
    editing = on; letGo(); $('sheet').classList.remove('on'); $('pad').classList.toggle('editing', on); document.body.classList.toggle('arranging', on); select(null);
    if (on) { $('msg').classList.remove('on'); screen('pad'); place(); } else show();
  }
  $('arr').onclick = $('arr2').onclick = function () { arrange(true); };
  $('edone').onclick = function () { arrange(false); };

  function key(el, down, up) {
    const ids = {};
    el.addEventListener('pointerdown', function (e) { e.preventDefault(); if (editing) return; ids[e.pointerId] = 1; hold(el, e.pointerId); el.classList.add('on'); down(); });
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

  // Distractions left, drawn as pairs of eyes like on the TV.
  function eyes(n) {
    const box = $('eyes'); box.textContent = ''; $('look').classList.toggle('empty', !n); $('look').setAttribute('aria-label', 'Distract, ' + n + ' left');
    for (let i = 0; i < n; i++) { const b = document.createElement('b'); b.appendChild(document.createElement('i')); b.appendChild(document.createElement('i')); box.appendChild(b); }
  }
  // ---------- screens ----------
  function screen(id) { ['join', 'wait', 'menu', 'pad'].forEach(function (k) { $(k).classList.toggle('on', k === id); }); if (id !== 'pad') { letGo(); $('sheet').classList.remove('on'); } }
  function wait(t, p) { $('wt').textContent = t; $('wp').textContent = p; screen('wait'); }
  // Inside the Games app one phone is the host: only it picks the arena, changes settings, starts and stops rounds.
  function hostCheck() { const h = games && games.host, guest = !!(h && !h.me); document.body.classList.toggle('guest', guest); if (guest) $('hostline').textContent = (h.name || 'The host') + ' picks the arena and starts the round.'; }
  if (games) games.onHost = hostCheck;
  function show() {
    hostCheck();
    if (editing) return screen('pad');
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
      $('pad').classList.toggle('nolook', !can); eyes(st.eyes);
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
    st.roster.forEach(function (p, i) { if (!p) return; const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); d.style.borderColor = G.COLORS[i]; a.textContent = p.name + (p.bot ? ' (computer)' : ''); b.textContent = p.score; d.appendChild(a); d.appendChild(b); res.appendChild(d); });
    [].forEach.call($('arenas').children, function (b) { b.setAttribute('aria-pressed', String(b.value === st.set.arena)); });
    if (!dirty) $('tv').textContent = st.set.target;
    $('exp').setAttribute('aria-pressed', String(st.set.expert)); $('exp').textContent = st.set.expert ? 'On' : 'Off';
    $('same').setAttribute('aria-pressed', String(!!st.set.same)); $('same').textContent = st.set.same ? 'On' : 'Off';
    $('sameh').textContent = st.set.same ? 'On: one colour for the whole crowd' : 'Off: costumes come in 6 colours';
    if (!botsDirty) botsN = st.set.bots || 0;
    const nb = botsN, hard = st.set.botLevel === 'hard';
    $('bn').textContent = nb; $('blrow').style.display = nb ? '' : 'none';
    $('blv').textContent = hard ? 'Hard' : 'Easy'; $('blv').setAttribute('aria-pressed', String(hard));
    $('blh').textContent = hard ? 'Sharp-eyed and quick' : 'Slow to notice, often wrong';
    $('start').textContent = st.phase === 'champion' ? 'Play again' : st.phase === 'scores' ? 'Next round' : st.roster.filter(Boolean).length > 1 ? 'Start' : 'Practise alone';
    $('newm').style.display = st.phase === 'lobby' ? 'none' : '';
    screen('menu');
  }

  [{ id: 'random', name: 'Surprise me', twist: 'A random arena every round' }].concat(G.ARENAS).forEach(function (a) {
    const b = document.createElement('button'), s = document.createElement('small'); const im = new Image(), nm = document.createElement('span'); im.alt = ''; im.src = 'art/t-' + a.id + '.webp?v=1'; nm.textContent = a.name; b.value = a.id; s.textContent = a.twist; b.appendChild(im); b.appendChild(nm); b.appendChild(s);
    b.onclick = function () { tell({ t: 'set', arena: a.id }); }; $('arenas').appendChild(b);
  });
  let dirty = 0;
  function bump(d) { const v = Math.max(1, Math.min(99, +$('tv').textContent + d)); $('tv').textContent = v; clearTimeout(dirty); dirty = setTimeout(function () { dirty = 0; }, 400); tell({ t: 'set', target: v }); }
  function repeat(el, d) { let h = 0, r = 0; const end = function () { clearTimeout(h); clearInterval(r); }; el.onpointerdown = function () { end(); bump(d); h = setTimeout(function () { r = setInterval(function () { bump(d); }, 70); }, 400); }; el.onpointerup = el.onpointercancel = el.onpointerleave = end; el.onclick = function (e) { if (e.detail === 0) bump(d); }; }
  repeat($('tm'), -1); repeat($('tp'), 1);
  $('exp').onclick = function () { tell({ t: 'set', expert: !st.set.expert }); };
  $('same').onclick = function () { tell({ t: 'set', same: !st.set.same }); };
  // Counted here, so quick taps add up before the TV answers.
  let botsN = 0, botsDirty = 0;
  function bots(d) {
    const free = 10 - st.roster.filter(function (p) { return p && !p.bot; }).length;
    botsN = Math.max(0, Math.min(free, botsN + d)); $('bn').textContent = botsN; $('blrow').style.display = botsN ? '' : 'none';
    clearTimeout(botsDirty); botsDirty = setTimeout(function () { botsDirty = 0; }, 600); tell({ t: 'set', bots: botsN });
  }
  $('bm').onclick = function () { bots(-1); };
  $('bp').onclick = function () { bots(1); };
  $('blv').onclick = function () { tell({ t: 'set', botLevel: st.set.botLevel === 'hard' ? 'easy' : 'hard' }); };
  $('start').onclick = function () { tell({ t: 'start' }); };
  $('newm').onclick = function () { tell({ t: 'lobby' }); };
  $('opt').onclick = function () { letGo(); $('sheet').classList.add('on'); };
  place();
  $('cont').onclick = function () { $('sheet').classList.remove('on'); };
  $('stop').onclick = function () { tell({ t: 'end' }); $('sheet').classList.remove('on'); };
  function leave() { tell({ t: 'leave' }); joined = false; st = null; show(); }
  $('leave').onclick = $('leave2').onclick = leave;

  let awake = null;
  function join() {
    if (games) { joined = true; if (link) hello(); else connect(); show(); return; }
    $('code').value = window.Relay.cleanCode($('code').value) || $('code').value.trim().toUpperCase();
    if (!window.Relay.cleanCode($('code').value)) { $('code').style.display = ''; $('err').textContent = 'Type the 4 letters shown on the TV.'; $('code').focus(); return; }
    joined = true; store.set('name', $('name').value); $('name').blur();
    try { awake = awake || new window.NoSleep(); const r = awake.enable(); if (r && r.catch) r.catch(function () {}); } catch (e) { /* screen may dim, game still works */ }
    const el = document.documentElement;
    // Full screen on Android; the phone may be held either way, so the orientation is not locked.
    if (/Android/.test(navigator.userAgent) && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(function () {});
    if (link && link.isOpen()) hello(); else connect(); show();
  }
  $('go').onclick = join;
  if (games) { $('name').style.display = $('code').style.display = 'none'; $('go').textContent = 'Play'; join(); }
  $('name').onkeydown = $('code').onkeydown = function (e) { if (e.key === 'Enter') join(); };
})();
