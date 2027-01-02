// Game rules and the 12 arenas. No drawing and no network, so it also runs in Node for the tests.
// Written for old TV browsers: plain script, no recent syntax.
(function (root) {
  'use strict';
  const W = 1600, H = 810;
  const WALK = 112, RUN = 215, REACH = 60, CONE = Math.cos(0.95);
  const SWING = 0.34, HIT_AT = 0.09, FREEZE = 1.3, COOLDOWN = 1.6, DISTRACT = 2.3;

  // Costume colours. Unless the room picks one look for everyone, each robot and player gets one of these
  // at random, so a player who has found themselves is not lost again the moment they look away.
  const SUITS = ['#2F8F96', '#8A5BB5', '#EE7F22', '#D2423A', '#2F74BE', '#5F9A32'];
  const COLORS = ['#E5383B', '#2F5FE0', '#2FA84F', '#F7B92B', '#8E44C9', '#F2761A', '#F56FB3', '#25B8D9', '#F4F4F4', '#8A5A3C'];
  // Colours that need dark text on top.
  const LIGHT = [false, false, false, true, false, false, true, true, true, false];
  const COLOR_NAMES = ['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Orange', 'Pink', 'Cyan', 'White', 'Brown'];

  function rect(x, y, w, h, extra) { return Object.assign({ x: x, y: y, w: w, h: h }, extra); }

  // ---------- arenas ----------
  const GROCERIES = ['broccoli', 'croissant', 'baguette', 'banana', 'apple', 'carrot', 'cheese', 'milk', 'egg', 'fish', 'grapes', 'pepper'];
  const DISHES = ['salmon', 'maki', 'shrimp', 'tamago', 'roe', 'onigiri', 'tuna', 'edamame'];

  const marketShelves = [];
  for (let i = 0; i < 4; i++) marketShelves.push(rect(60 + i * 382, 40, 334, 90));
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) marketShelves.push(rect(130 + i * 370, 265 + r * 190, 210, 74));

  const BELT_SPEED = 46;   // was 62; slower, as the dishes now come in order
  const BELT = [[205, 830], [205, 215], [870, 215], [870, 465], [1420, 465], [1420, 830]];

  const ARENAS = [
    {
      id: 'market', name: 'Supermarket', twist: 'Collect 4 groceries, then leave', robots: 42, s: 0.82, distract: true,
      bounds: rect(40, 130, 1520, 650), shelves: marketShelves, colors: ['#D98A1F', '#3E8E7E', '#B0476B'],
      obst: marketShelves.concat([rect(80, 655, 250, 46), rect(440, 655, 250, 46), rect(800, 655, 250, 46)]),
      exit: rect(1180, 690, 330, 90)
    },
    {
      id: 'sushi', name: 'Sushi bar', twist: 'Collect 4 dishes in order, then leave', robots: 27, s: 1, distract: true,
      bounds: rect(255, 265, 1115, 515), colors: ['#2C7F86', '#7A4FA3', '#C9772B'], belt: BELT,
      obst: [rect(820, 150, 780, 365)], exit: rect(690, 705, 220, 75)
    },
    {
      id: 'school', name: 'Schoolyard', twist: 'Meet 4 cool kids, then leave. They come and go', robots: 32, s: 0.9, distract: true,
      bounds: rect(190, 125, 1220, 565), colors: ['#C4472F', '#3B6FB5', '#4C8B4A'],
      obst: [rect(240, 125, 210, 95), rect(560, 125, 460, 50), rect(520, 290, 28, 200), rect(1050, 290, 28, 200), rect(660, 560, 280, 26)],
      kidSpots: [[290, 330], [270, 600], [780, 290], [1200, 205], [1330, 420], [1180, 620], [470, 560], [800, 470]],
      exit: rect(680, 630, 240, 62)
    },
    {
      id: 'gym', name: 'Gym', twist: 'Every robot punches on GO', robots: 36, s: 1,
      bounds: rect(40, 230, 1520, 550), obst: [], colors: ['#3557C0', '#C73E57', '#2E9160']
    },
    {
      id: 'arena', name: 'The Arena', twist: 'Everyone brawls', robots: 40, s: 1,
      bounds: rect(170, 150, 1260, 560), obst: [], colors: ['#C9A21F', '#6A4BB0', '#2F8F9B']
    },
    {
      id: 'factory', name: 'Factory', twist: 'Presses flatten a quarter of the floor', robots: 60, s: 0.62, bare: true,
      bounds: rect(170, 100, 1260, 670), colors: ['#8892A0'],
      obst: [{ ex: 1180, ey: 235, rx: 85, ry: 40 }, rect(395, 170, 130, 56), rect(400, 545, 120, 70)],
      conveyors: [rect(600, 260, 400, 56, { v: 55 }), rect(900, 560, 330, 56, { v: -55 })]
    },
    {
      id: 'bomb', name: 'Bomb stage', twist: 'Bombs land on the shadows', robots: 50, s: 0.8,
      bounds: rect(110, 80, 1380, 690), obst: [], colors: ['#E07A22', '#4F9D69', '#4C7BD9']
    },
    {
      id: 'prison', name: 'Prison yard', twist: 'Light turns robots to metal', robots: 38, s: 0.95, battery: true,
      bounds: rect(50, 240, 1500, 535), obst: [], colors: ['#E0651B', '#5B8DB8', '#A9A13B'],
      pads: [[430, 345], [1170, 345], [800, 690]]
    },
    {
      id: 'theatre', name: 'Theatre', twist: 'Scenery hides you', robots: 34, s: 0.95, battery: true,
      bounds: rect(110, 330, 1380, 420), colors: ['#30343F', '#7D2E68', '#2B6E5E'],
      obst: [rect(352, 548, 56, 22), rect(1012, 498, 56, 22)],
      trees: [[380, 570], [1040, 520]], bushes: [[720, 690], [1290, 640], [180, 745], [690, 480]]
    },
    {
      id: 'club', name: 'Nightclub', twist: 'Follow the moves on screen', robots: 40, s: 0.95,
      bounds: rect(60, 235, 1480, 545), obst: [], colors: ['#A32A4E', '#6C4BD8', '#C9772B']
    },
    {
      id: 'meadow', name: 'Meadow', twist: 'No twist, just blend in', robots: 42, s: 0.95, battery: true,
      bounds: rect(110, 190, 1380, 580), obst: [], colors: ['#D1332E', '#2F5FA8', '#D98A1F']
    },
    {
      id: 'space', name: 'Spaceship', twist: 'Pads teleport you', robots: 34, s: 0.92, distract: true, battery: true,
      ellipse: { ex: 800, ey: 415, rx: 660, ry: 335 }, bounds: rect(140, 80, 1320, 670),
      obst: [{ ex: 800, ey: 400, rx: 165, ry: 82 }], colors: ['#D9562B', '#53A548', '#8A5BD1'],
      pads: [[390, 265], [1210, 265], [390, 575], [1210, 575], [800, 660]]
    }
  ];
  // The floor is 50% bigger than the 1600 x 810 drawings: people, their speed and reach shrink by a third instead.
  const ZOOM = 1 / 1.5;
  const BY_ID = {};
  ARENAS.forEach(function (a) { a.s *= ZOOM; BY_ID[a.id] = a; });

  // ---------- helpers ----------
  function shuffle(list, rnd) {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = list[i]; list[i] = list[j]; list[j] = t; }
    return list;
  }
  function range(n) { const out = []; for (let i = 0; i < n; i++) out.push(i); return out; }
  function rectDist(r, x, y) {
    const dx = Math.max(r.x - x, 0, x - r.x - r.w), dy = Math.max(r.y - y, 0, y - r.y - r.h);
    return Math.sqrt(dx * dx + dy * dy);
  }
  function inRect(r, x, y) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
  function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function pointOnPath(path, d) {
    for (let i = 0; i < path.length - 1; i++) {
      const l = dist(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]);
      if (d <= l) { const k = d / l; return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k]; }
      d -= l;
    }
    return path[path.length - 1];
  }
  function pathLength(path) { let t = 0; for (let i = 0; i < path.length - 1; i++) t += dist(path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]); return t; }

  // ---------- one round ----------
  // opts: arena id, players (list of slot numbers), expert, battery (force on/off), rnd
  function Sim(opts) {
    const a = this.a = BY_ID[opts.arena];
    const rnd = this.rnd = opts.rnd || Math.random;
    this.t = 0;
    this.expert = !!opts.expert;
    this.slots = opts.players.slice();
    this.solo = this.slots.length === 1;
    this.events = [];           // drained by the screen for effects and sound
    this.delta = {};            // points won or lost this round, by slot
    this.inputs = {};
    this.got = {};
    this.eyes = {};
    this.dwell = {};
    this.ending = -1;           // counts down once the round is decided
    this.over = false;
    this.winner = null;         // slot that won, or null for nobody
    this.how = '';
    this.distractT = 0;
    this.distractN = 0;
    this.obst = a.obst.slice();
    this.battery = opts.battery === undefined ? (!!a.battery && rnd() < 0.25) : opts.battery;
    this.batteryT = 30;
    this.color = a.colors[Math.floor(rnd() * a.colors.length)];
    this.hat = Math.floor(rnd() * 4);
    this.same = !!opts.same;
    this.pois = [];
    const self = this;
    this.slots.forEach(function (p) {
      self.delta[p] = 0;
      self.got[p] = [false, false, false, false];
      self.dwell[p] = 0;
      // Two each, as in the guide. One each in big groups, or the camera would be away most of the round.
      self.eyes[p] = a.distract ? (self.slots.length > 5 ? 1 : 2) : 0;
      self.inputs[p] = { x: 0, y: 0, run: false, punch: false, distract: false };
    });
    if (TWIST[a.id] && TWIST[a.id].init) TWIST[a.id].init(this);
    this.spawn();
  }

  Sim.prototype.spawn = function () {
    // Bigger groups get a slightly bigger crowd to hide in.
    const n = this.a.robots + this.slots.length + Math.max(0, this.slots.length - 4), rnd = this.rnd, b = this.a.bounds;
    // Players take random places in the list, so neither list order nor position gives them away.
    const order = shuffle(range(n), rnd);
    const who = {};
    this.slots.forEach(function (p, i) { who[order[i]] = p; });
    const humansAt = [], apart = this.slots.length > 4 ? 150 : 260;
    this.ents = [];
    const grid = this.a.id === 'club' ? this.clubGrid(n) : null;
    for (let i = 0; i < n; i++) {
      const slot = who[i] === undefined ? -1 : who[i];
      let x = 0, y = 0;
      if (grid) { x = grid[i][0]; y = grid[i][1]; } else {
        for (let tries = 0; tries < 80; tries++) {
          x = b.x + 20 + rnd() * (b.w - 40); y = b.y + 12 + rnd() * (b.h - 24);
          const p = this.confine(x, y);
          if (dist(p[0], p[1], x, y) > 1) continue;
          if (this.a.pads && this.a.pads.some(function (q) { return dist(q[0], q[1], x, y) < 60; })) continue;
          const gap = tries < 40 ? 55 * this.a.s : 25 * this.a.s;
          if (this.ents.some(function (e) { return dist(e.x, e.y, x, y) < gap; })) continue;
          if (slot >= 0 && tries < 60 && humansAt.some(function (h) { return dist(h[0], h[1], x, y) < apart; })) continue;
          break;
        }
        const q = this.confine(x, y); x = q[0]; y = q[1];
      }
      if (slot >= 0) humansAt.push([x, y]);
      const col = this.same ? this.color : SUITS[Math.floor(rnd() * SUITS.length)];
      this.ents.push({
        id: i, slot: slot, col: col, x: x, y: y, dir: rnd() * Math.PI * 2, moving: false, running: false, walked: rnd() * 50,
        dead: false, deadT: 0, kx: 0, ky: 0, how: '', swing: 0, hit: true, sx: 0, sy: 0, freeze: 0, cool: 0,
        blocked: false, off: false, onPad: false,
        // Robots start with a pause of up to 3 seconds, so a player who has not moved yet looks normal.
        ai: { mode: 'idle', t: rnd() * 3, tx: null, ty: 0, dir: 0, curve: 0, run: false, stuck: 0, patience: 0.4, spin: 0, p: 2 + rnd() * 20 }
      });
    }
  };

  Sim.prototype.clubGrid = function (n) {
    const cols = 11, rows = Math.ceil(n / cols), out = [], rnd = this.rnd;
    for (let i = 0; i < cols * rows; i++) {
      out.push([385 + (i % cols) * 83 + (rnd() - 0.5) * 34, 415 + Math.floor(i / cols) * (190 / Math.max(1, rows - 1)) + (rnd() - 0.5) * 22]);
    }
    return shuffle(out, rnd);
  };

  // Keep a point inside the floor and outside the furniture.
  Sim.prototype.confine = function (x, y) {
    const s = this.a.s, mx = 15 * s, my = 7 * s;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.obst.length; i++) {
        const o = this.obst[i];
        if (o.rx) {
          const dx = (x - o.ex) / (o.rx + mx), dy = (y - o.ey) / (o.ry + my), d = Math.sqrt(dx * dx + dy * dy);
          if (d < 1) { const k = d < 0.001 ? 0 : 1 / d; x = k ? o.ex + (x - o.ex) * k : o.ex + o.rx + mx; y = k ? o.ey + (y - o.ey) * k : y; }
        } else {
          const l = x - (o.x - mx), r = o.x + o.w + mx - x, t = y - (o.y - my), b = o.y + o.h + my - y;
          if (l > 0 && r > 0 && t > 0 && b > 0) {
            const m = Math.min(l, r, t, b);
            if (m === l) x -= l; else if (m === r) x += r; else if (m === t) y -= t; else y += b;
          }
        }
      }
      const B = this.a.bounds, E = this.a.ellipse;
      if (E) {
        const dx = (x - E.ex) / (E.rx - mx), dy = (y - E.ey) / (E.ry - my), d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1) { x = E.ex + (x - E.ex) / d; y = E.ey + (y - E.ey) / d; }
      } else {
        x = Math.max(B.x + mx, Math.min(B.x + B.w - mx, x));
        y = Math.max(B.y + my, Math.min(B.y + B.h - my, y));
      }
    }
    return [x, y];
  };

  Sim.prototype.emit = function (t, o) { this.events.push(Object.assign({ t: t }, o)); };
  Sim.prototype.human = function (slot) { for (let i = 0; i < this.ents.length; i++) if (this.ents[i].slot === slot) return this.ents[i]; return null; };
  Sim.prototype.aliveHumans = function () { return this.ents.filter(function (e) { return e.slot >= 0 && !e.dead; }); };
  Sim.prototype.aliveRobots = function () { return this.ents.filter(function (e) { return e.slot < 0 && !e.dead; }); };

  // ---------- robots ----------
  Sim.prototype.nextPlan = function (e) {
    const ai = e.ai, r = this.rnd, id = this.a.id, wasMoving = ai.mode === 'walk';
    ai.tx = null; ai.run = false; ai.spin = 0; ai.stuck = 0; ai.curve = 0;
    ai.patience = 0.15 + r() * 0.7;
    if (id === 'factory') {
      // Faulty machines: they spin, sprint and walk into walls.
      ai.patience = r() * 3;
      if (r() < 0.22) { ai.mode = 'idle'; ai.spin = (r() < 0.5 ? -1 : 1) * (4 + r() * 6); ai.t = 0.4 + r() * 1.6; return; }
      if (r() < 0.25) { ai.mode = 'idle'; ai.t = 0.2 + r() * 1.8; return; }
      ai.mode = 'walk'; ai.run = r() < 0.35; ai.t = 0.2 + r() * 2.6; ai.dir = r() * 6.283; ai.curve = (r() - 0.5) * (r() < 0.3 ? 6 : 0.8);
      return;
    }
    if (wasMoving && r() < 0.62) { ai.mode = 'idle'; ai.t = 0.25 + r() * r() * 3.6; return; }
    ai.mode = 'walk';
    const pick = r();
    if (this.pois.length && pick < 0.42) {
      const p = this.pois[Math.floor(r() * this.pois.length)];
      ai.tx = p[0] + (r() - 0.5) * 60; ai.ty = p[1] + (r() - 0.5) * 36; ai.t = 2 + r() * 6;
    } else if (pick < (id === 'arena' ? 0.75 : 0.52)) {
      const o = this.ents[Math.floor(r() * this.ents.length)];   // drift towards somebody
      ai.tx = o.x + (r() - 0.5) * 80; ai.ty = o.y + (r() - 0.5) * 50; ai.t = 1 + r() * 3;
    } else if (pick < 0.64) {
      ai.dir = e.dir + (r() - 0.5) * 3; ai.t = 0.08 + r() * 0.3;  // a small nudge, just like a player finding themselves
    } else {
      ai.dir = r() < 0.5 ? e.dir + (r() - 0.5) * 2.2 : r() * 6.283; ai.t = 0.6 + r() * 2.8; ai.curve = (r() - 0.5) * 0.9;
    }
    ai.run = r() < 0.07;
    if (ai.run) ai.t = Math.min(ai.t, 0.4 + r() * 1.1);
  };

  Sim.prototype.think = function (e, dt, out) {
    const ai = e.ai;
    if (e.off) return;
    if (this.a.id === 'club') {
      const m = this.move;
      if (m.x || m.y) { out.x = m.x; out.y = m.y; out.run = m.run; }
      return;
    }
    if (this.a.id === 'arena' && this.t > 1.5) {
      ai.p -= dt;
      if (ai.p <= 0 && e.cool <= 0) {
        const o = this.nearest(e);
        if (o && dist(o.x, o.y, e.x, e.y) < REACH * this.a.s * 0.95) {
          e.dir = Math.atan2(o.y - e.y, o.x - e.x); out.punch = true; ai.p = 5 + this.rnd() * 19;
        } else if (this.rnd() < 0.12) { out.punch = true; ai.p = 5 + this.rnd() * 19; } else ai.p = 0.6 + this.rnd() * 2;
      }
    }
    ai.t -= dt;
    if (ai.t <= 0) this.nextPlan(e);
    if (ai.mode === 'idle') { if (ai.spin) e.dir += ai.spin * dt; return; }
    if (ai.tx !== null) {
      const dx = ai.tx - e.x, dy = ai.ty - e.y;
      if (dx * dx + dy * dy < 100) { ai.t = 0; return; }
      ai.dir = Math.atan2(dy, dx);
    } else ai.dir += ai.curve * dt;
    if (e.blocked) { ai.stuck += dt; if (ai.stuck > ai.patience) { ai.t = 0; } } else ai.stuck = 0;
    out.x = Math.cos(ai.dir); out.y = Math.sin(ai.dir); out.run = ai.run;
  };

  Sim.prototype.nearest = function (e) {
    let best = null, bd = 1e9;
    for (let i = 0; i < this.ents.length; i++) {
      const o = this.ents[i];
      if (o === e || o.dead) continue;
      const d = dist(o.x, o.y, e.x, e.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  };

  // ---------- punching ----------
  Sim.prototype.swing = function (e) {
    if (e.dead || e.swing > 0 || e.freeze > 0 || e.cool > 0) return;
    e.swing = SWING; e.hit = false; e.sx = e.x; e.sy = e.y; e.cool = COOLDOWN;
    this.emit('swing', { x: e.x, y: e.y });
  };

  Sim.prototype.target = function (e) {
    const cx = Math.cos(e.dir), cy = Math.sin(e.dir), reach = REACH * this.a.s;
    let best = null, bd = reach;
    for (let i = 0; i < this.ents.length; i++) {
      const o = this.ents[i];
      if (o === e || o.dead) continue;
      const dx = o.x - e.sx, dy = o.y - e.sy, d = Math.sqrt(dx * dx + dy * dy);
      if (d > bd) continue;
      if (d > 14 * this.a.s && (dx * cx + dy * cy) / d < CONE) continue;
      bd = d; best = o;
    }
    return best;
  };

  Sim.prototype.knock = function (o, how, dir, by) {
    if (o.dead) return;
    o.dead = true; o.deadT = 0; o.how = how; o.moving = false;
    const push = how === 'press' ? 0 : how === 'bomb' ? 120 : 85;
    o.kx = Math.cos(dir) * push * this.a.s; o.ky = Math.sin(dir) * push * this.a.s;
    if (o.slot >= 0 && (how !== 'punch' || by.slot < 0)) this.delta[o.slot] -= 1;
    this.emit('ko', { x: o.x, y: o.y, slot: o.slot, how: how, by: by ? by.slot : -1 });
  };

  // Every punch that lands in this step is worked out before any is applied, so two players can trade.
  Sim.prototype.resolvePunches = function () {
    const hits = [];
    for (let i = 0; i < this.ents.length; i++) {
      const e = this.ents[i];
      if (e.swing <= 0 || e.hit || e.swing > SWING - HIT_AT) continue;
      e.hit = true;
      hits.push([e, this.target(e)]);
    }
    for (let i = 0; i < hits.length; i++) {
      const e = hits[i][0], o = hits[i][1];
      if (o) {
        this.emit('hit', { x: (o.x + e.sx) / 2, y: (o.y + e.sy) / 2 });
        if (o.slot >= 0 && e.slot >= 0 && !o.dead) this.delta[e.slot] += 1;
        this.knock(o, 'punch', e.dir, e);
      }
      if (!o || o.slot < 0 || e.slot < 0) e.freeze = FREEZE;
    }
  };

  // ---------- step ----------
  Sim.prototype.step = function (dt) {
    if (this.over) return;
    this.t += dt;
    const a = this.a, self = this, tw = TWIST[a.id];
    if (this.distractT > 0) this.distractT = Math.max(0, this.distractT - dt);
    if (tw && tw.update) tw.update(this, dt);
    if (this.battery) this.drain(dt);

    for (let i = 0; i < this.ents.length; i++) {
      const e = this.ents[i];
      e.moving = false; e.running = false;
      if (e.swing > 0) e.swing = Math.max(0, e.swing - dt);
      if (e.dead) { e.deadT += dt; continue; }
      if (e.cool > 0) e.cool -= dt;
      const want = { x: 0, y: 0, run: false, punch: false };
      if (e.slot >= 0) {
        const inp = this.inputs[e.slot];
        // Direction is analogue but speed is not, so players walk exactly as fast as robots.
        const m = Math.sqrt(inp.x * inp.x + inp.y * inp.y);
        if (m > 0.28) { want.x = inp.x / m; want.y = inp.y / m; want.run = inp.run; }
        if (inp.punch) { inp.punch = false; want.punch = this.ending < 0; }
        if (inp.distract) { inp.distract = false; this.distract(e.slot); }
      } else if (e.freeze <= 0 && e.swing <= 0) this.think(e, dt, want);
      if (e.freeze > 0) { e.freeze -= dt; continue; }
      if (e.swing > 0) continue;
      let vx = 0, vy = 0;
      if (want.x || want.y) {
        const v = (want.run ? RUN : WALK) * a.s;
        vx = want.x * v * dt; vy = want.y * v * dt;
        e.dir = Math.atan2(want.y, want.x); e.moving = true; e.running = want.run;
        e.walked += v * dt / a.s;
      }
      if (a.conveyors) for (let c = 0; c < a.conveyors.length; c++) if (inRect(a.conveyors[c], e.x, e.y)) vx += a.conveyors[c].v * dt;
      if (vx || vy) {
        const p = this.confine(e.x + vx, e.y + vy);
        e.blocked = e.moving && dist(p[0], p[1], e.x, e.y) < 0.4 * Math.sqrt(vx * vx + vy * vy);
        e.x = p[0]; e.y = p[1];
      }
      if (want.punch) this.swing(e);
    }
    if (a.id !== 'club') this.separate(dt);
    this.resolvePunches();
    if (tw && tw.after) tw.after(this, dt);

    if (this.ending < 0) {
      const alive = this.aliveHumans();
      if (alive.length === 0 || (alive.length === 1 && !this.solo)) {
        this.ending = 1.9; this.how = 'standing';
      }
    } else {
      this.ending -= dt;
      if (this.ending <= 0) {
        if (this.how === 'standing') { const alive = this.aliveHumans(); this.winner = alive.length === 1 ? alive[0].slot : null; }
        this.over = true;
      }
    }
    void self;
  };

  // A soft shove so characters do not stand inside each other. Same for robots and players.
  Sim.prototype.separate = function (dt) {
    const min = 24 * this.a.s, k = Math.min(1, dt * 5), es = this.ents;
    for (let i = 0; i < es.length; i++) {
      const p = es[i];
      if (p.dead) continue;
      for (let j = i + 1; j < es.length; j++) {
        const q = es[j];
        if (q.dead) continue;
        const dx = q.x - p.x; if (dx > min || dx < -min) continue;
        const dy = (q.y - p.y) * 1.6; if (dy > min || dy < -min) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= min) continue;
        const f = (min - d) * 0.5 * k, ux = d > 0.01 ? dx / d : 1, uy = d > 0.01 ? dy / d : 0;
        const a = this.confine(p.x - ux * f, p.y - uy * f), b = this.confine(q.x + ux * f, q.y + uy * f);
        p.x = a[0]; p.y = a[1]; q.x = b[0]; q.y = b[1];
      }
    }
  };

  Sim.prototype.drain = function (dt) {
    this.batteryT -= dt;
    if (this.batteryT > 0) return;
    this.batteryT = 2.4;
    const on = this.ents.filter(function (e) { return e.slot < 0 && !e.dead && !e.off; });
    if (!on.length) return;
    const e = on[Math.floor(this.rnd() * on.length)];
    e.off = true; this.emit('off', { x: e.x, y: e.y });
  };

  Sim.prototype.distract = function (slot) {
    if (!this.a.distract || this.eyes[slot] <= 0 || this.distractT > 0 || this.ending >= 0) return;
    this.eyes[slot]--; this.distractT = DISTRACT; this.distractN = Math.floor(this.rnd() * 4);
    this.emit('distract', { slot: slot });
  };

  // A player who left the game goes down quietly, with no points either way.
  Sim.prototype.drop = function (slot) {
    const e = this.human(slot);
    if (e && !e.dead) { e.dead = true; e.how = 'left'; e.kx = e.ky = 0; this.emit('left', { slot: slot }); }
  };

  Sim.prototype.collect = function (slot, i) {
    if (this.got[slot][i]) return;
    this.got[slot][i] = true;
    this.emit('collect', { slot: slot, i: i });
  };

  Sim.prototype.checkExit = function () {
    if (this.ending >= 0) return;
    const hs = this.aliveHumans();
    for (let i = 0; i < hs.length; i++) {
      const e = hs[i];
      if (this.got[e.slot].every(Boolean) && inRect(this.a.exit, e.x, e.y)) {
        this.delta[e.slot] += 2; this.winner = e.slot; this.how = 'exit'; this.ending = 1.9;
        this.emit('exit', { slot: e.slot, x: e.x, y: e.y });
        return;
      }
    }
  };

  // Standing beside a target for a moment collects it.
  Sim.prototype.collectNear = function (dt, near) {
    const hs = this.aliveHumans();
    for (let i = 0; i < hs.length; i++) {
      const e = hs[i]; let at = -1;
      for (let k = 0; k < 4; k++) if (!this.got[e.slot][k] && near(e, k)) { at = k; break; }
      if (at < 0) { this.dwell[e.slot] = 0; continue; }
      this.dwell[e.slot] += dt;
      if (this.dwell[e.slot] >= 0.25) { this.dwell[e.slot] = 0; this.collect(e.slot, at); }
    }
    this.checkExit();
  };

  // ---------- arena twists ----------
  const TWIST = {
    market: {
      init: function (S) {
        const items = shuffle(GROCERIES.slice(), S.rnd);
        S.shelfItems = items;
        S.needAt = shuffle(range(12), S.rnd).slice(0, 4);
        S.need = S.needAt.map(function (i) { return items[i]; });
        marketShelves.forEach(function (r) { S.pois.push([r.x + r.w / 2, r.y + r.h + 26]); });
        S.pois.push([1345, 735], [380, 735], [900, 735]);
      },
      after: function (S, dt) {
        S.collectNear(dt, function (e, k) { return rectDist(marketShelves[S.needAt[k]], e.x, e.y) < 32; });
      }
    },
    sushi: {
      init: function (S) {
        S.need = shuffle(DISHES.slice(), S.rnd).slice(0, 4);
        S.beltLen = pathLength(BELT);
        S.plates = [];
        // The kitchen sends out all eight dishes in a random order, then all eight in a new one: never the same lap twice,
        // and every dish is always somewhere on the belt. The same dish never comes twice in a row.
        let bag = [], last = null;
        S.nextDish = function () {
          if (!bag.length) { bag = shuffle(DISHES.slice(), S.rnd); if (bag[bag.length - 1] === last) bag.unshift(bag.pop()); }
          return last = bag.pop();
        };
        const n = 16;
        // The plate furthest along came out first.
        for (let i = n - 1; i >= 0; i--) S.plates[i] = { d: i * S.beltLen / n, item: S.nextDish(), x: 0, y: 0 };
        this.update(S, 0);
        S.pois.push([290, 400], [290, 600], [430, 290], [620, 290], [770, 310], [790, 470], [980, 545], [1180, 545], [1340, 640], [800, 730]);
      },
      update: function (S, dt) {
        for (let i = 0; i < S.plates.length; i++) {
          const p = S.plates[i];
          p.d += BELT_SPEED * dt;
          if (p.d >= S.beltLen) { p.d -= S.beltLen; p.item = S.nextDish(); } // both ends of the belt are below the picture
          const q = pointOnPath(BELT, p.d); p.x = q[0]; p.y = q[1];
        }
      },
      after: function (S) {
        const hs = S.aliveHumans();
        // Dishes count only in the order shown: the next one is the first not yet taken.
        for (let i = 0; i < hs.length; i++) {
          const k = S.got[hs[i].slot].indexOf(false);
          if (k < 0) continue;
          for (let j = 0; j < S.plates.length; j++) {
            if (S.plates[j].item === S.need[k] && dist(S.plates[j].x, S.plates[j].y, hs[i].x, hs[i].y) < 84) { S.collect(hs[i].slot, k); break; }
          }
        }
        S.checkExit();
      }
    },
    school: {
      // The four cool kids come and go: each walks in through the school door or a fence gap, strolls
      // about slower than the crowd for a while, then walks out again. Meet a kid only while they are in.
      init: function (S) {
        const sp = S.a.kidSpots, r = S.rnd;
        S.need = ['kid0', 'kid1', 'kid2', 'kid3'];
        S.gates = [[790, 190], [215, 410], [1385, 410]];
        S.kids = shuffle(range(4), r).map(function (slotK, n) {
          const p = sp[Math.floor(r() * sp.length)], ob = { ex: -9999, ey: -9999, rx: 6, ry: 5 };
          S.obst.push(ob);
          const k = { i: slotK, col: S.same ? S.color : SUITS[Math.floor(r() * SUITS.length)], x: p[0], y: p[1], dir: Math.PI / 2, moving: false, walked: 0, swing: 0, ob: ob,
            state: 'away', fade: 0, t: 0, tx: p[0], ty: p[1], pause: 0 };
          // Two are in the yard at the start, the other two turn up a few seconds in.
          if (n < 2) { k.state = 'in'; k.fade = 1; k.t = 14 + r() * 8; k.pause = r() * 2; }
          else k.t = n === 2 ? 3 + r() * 3 : 9 + r() * 4;
          return k;
        }).sort(function (a, b) { return a.i - b.i; });
        sp.forEach(function (p) { S.pois.push([p[0], p[1] + 32]); });
        S.pois.push([800, 645], [430, 420], [980, 420]);
      },
      update: function (S, dt) {
        const r = S.rnd, v = WALK * S.a.s * 0.5, sp = S.a.kidSpots;
        for (let n = 0; n < S.kids.length; n++) {
          const k = S.kids[n];
          k.moving = false;
          if (k.state === 'away') {
            k.t -= dt; k.ob.ex = k.ob.ey = -9999;
            if (k.t > 0 || S.ending >= 0) continue;
            const g = S.gates[Math.floor(r() * S.gates.length)];
            k.x = g[0]; k.y = g[1]; k.state = 'in'; k.fade = 0; k.t = 14 + r() * 8; k.pause = 0;
            const q = sp[Math.floor(r() * sp.length)]; k.tx = q[0]; k.ty = q[1];
            S.emit('kid', { i: k.i, on: true });
          }
          if (k.state === 'in') {
            k.fade = Math.min(1, k.fade + dt * 2); k.t -= dt;
            if (k.t <= 0) {
              let best = S.gates[0];
              S.gates.forEach(function (g) { if (dist(g[0], g[1], k.x, k.y) < dist(best[0], best[1], k.x, k.y)) best = g; });
              k.state = 'leave'; k.tx = best[0]; k.ty = best[1]; k.pause = 0;
            }
          }
          const d = dist(k.tx, k.ty, k.x, k.y);
          if (k.state === 'leave' && d < 6) {
            k.fade -= dt * 2;
            if (k.fade <= 0) { k.state = 'away'; k.fade = 0; k.t = 6 + r() * 6; S.emit('kid', { i: k.i, on: false }); }
          } else if (k.pause > 0) k.pause -= dt;
          else if (d < 6) {
            // Reached a spot: hang about, then stroll to another, a little off the marked spots.
            k.pause = 1.5 + r() * 3;
            const q = sp[Math.floor(r() * sp.length)]; k.tx = q[0] + (r() - 0.5) * 120; k.ty = q[1] + (r() - 0.5) * 70;
          } else {
            const step = Math.min(d, v * dt);
            let nx = k.x + (k.tx - k.x) / d * step, ny = k.y + (k.ty - k.y) / d * step;
            // Walls and furniture stop a kid like anyone else, but a kid on the way out may walk through the gate.
            k.ob.ex = k.ob.ey = -9999;
            if (k.state !== 'leave' || d > 60) { const c = S.confine(nx, ny); nx = c[0]; ny = c[1]; }
            if (dist(nx, ny, k.x, k.y) < step * 0.2) k.pause = 0.5, k.tx = k.x + (r() - 0.5) * 200, k.ty = k.y + (r() - 0.5) * 120;
            k.dir = Math.atan2(ny - k.y, nx - k.x); k.walked += dist(nx, ny, k.x, k.y) / S.a.s;
            k.moving = true; k.x = nx; k.y = ny;
          }
          k.ob.ex = k.x; k.ob.ey = k.y;
        }
      },
      after: function (S, dt) {
        S.collectNear(dt, function (e, k) { const kid = S.kids[k]; return kid.state !== 'away' && kid.fade > 0.5 && dist(kid.x, kid.y, e.x, e.y) < 50; });
      }
    },
    gym: {
      init: function (S) { S.countT = 10; S.count = null; },
      update: function (S, dt) {
        if (S.ending >= 0) { S.count = null; return; }
        const before = Math.ceil(S.countT);
        S.countT -= dt;
        const now = Math.ceil(S.countT);
        if (now !== before && now >= 1 && now <= 3) { S.count = String(now); S.emit('count', { n: now }); }
        if (S.countT <= 0 && S.count !== 'GO') {
          S.count = 'GO'; S.emit('count', { n: 0 });
          for (let i = 0; i < S.ents.length; i++) if (S.ents[i].slot < 0) { S.ents[i].cool = 0; S.swing(S.ents[i]); }
        }
        if (S.countT < -1) { S.count = null; S.countT = 9 + S.rnd() * 4; }
      }
    },
    factory: {
      init: function (S) { S.press = { q: -1, t: 6, phase: 'rest' }; S.split = [800, 435]; },
      update: function (S, dt) {
        const p = S.press; p.t -= dt;
        if (p.t > 0) return;
        if (p.phase === 'rest') {
          let q; do { q = Math.floor(S.rnd() * 4); } while (q === p.q);
          p.q = q; p.phase = 'warn'; p.t = p.dur = 3; S.emit('warn', {});
        } else if (p.phase === 'warn') {
          p.phase = 'down'; p.t = p.dur = 0.8; S.emit('slam', {});
          if (S.ending < 0) for (let i = 0; i < S.ents.length; i++) {
            const e = S.ents[i];
            if (!e.dead && (e.x > S.split[0] ? 1 : 0) + (e.y > S.split[1] ? 2 : 0) === p.q) S.knock(e, 'press', 0, null);
          }
        } else { p.phase = 'rest'; p.t = p.dur = 2.5 + S.rnd() * 3; }
      }
    },
    bomb: {
      init: function (S) {
        S.bombs = []; S.nextBomb = 5; S.walls = [];
        const b = S.a.bounds, cw = b.w / 3, ch = b.h / 3, th = 16;
        for (let c = 1; c < 3; c++) for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) {
          S.walls.push(rect(b.x + c * cw - th / 2, b.y + r * ch + (k ? ch * 0.68 : 0), th, ch * 0.32));
        }
        for (let r = 1; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 2; k++) {
          S.walls.push(rect(b.x + c * cw + (k ? cw * 0.64 : 0), b.y + r * ch - th / 2, cw * 0.36, th));
        }
        S.obst = S.walls;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S.pois.push([b.x + (c + 0.5) * cw, b.y + (r + 0.5) * ch]);
      },
      update: function (S, dt) {
        S.nextBomb -= dt;
        if (S.nextBomb <= 0 && S.ending < 0) {
          const b = S.a.bounds, live = S.ents.filter(function (e) { return !e.dead; });
          let x = b.x + S.rnd() * b.w, y = b.y + S.rnd() * b.h;
          if (live.length && S.rnd() < 0.45) { const e = live[Math.floor(S.rnd() * live.length)]; x = e.x + (S.rnd() - 0.5) * 120; y = e.y + (S.rnd() - 0.5) * 80; }
          S.bombs.push({ x: x, y: y, r: 105 + S.rnd() * 45, t: 2.4, dur: 2.4 });
          S.nextBomb = Math.max(1.3, 4 - S.t * 0.025); S.emit('warn', {});
        }
        for (let i = S.bombs.length - 1; i >= 0; i--) {
          const m = S.bombs[i]; m.t -= dt;
          if (m.t > 0) continue;
          S.bombs.splice(i, 1);
          S.emit('boom', { x: m.x, y: m.y, r: m.r });
          if (S.ending < 0) for (let j = 0; j < S.ents.length; j++) {
            const e = S.ents[j], dx = e.x - m.x, dy = (e.y - m.y) / 0.62;
            if (!e.dead && dx * dx + dy * dy < m.r * m.r) S.knock(e, 'bomb', Math.atan2(dy, dx), null);
          }
          S.walls = S.walls.filter(function (w) { return rectDist(w, m.x, m.y) > m.r * 0.85; });
          S.obst = S.walls;
        }
      }
    },
    prison: {
      init: function (S) {
        S.dark = 0; S.padCool = 0;
        S.beams = [{ x: 0, y: 0, a: S.rnd() * 6, b: S.rnd() * 6 }, { x: 0, y: 0, a: S.rnd() * 6, b: S.rnd() * 6 }];
        this.update(S, 0);
      },
      update: function (S, dt) {
        S.padCool = Math.max(0, S.padCool - dt);
        if (S.dark > 0) { S.dark -= dt; if (S.dark <= 0) { S.dark = 0; S.padCool = 6; S.emit('lights', { on: true }); } }
        for (let i = 0; i < 2; i++) {
          const m = S.beams[i];
          m.a += dt * (0.31 + i * 0.07); m.b += dt * (0.43 - i * 0.09);
          m.x = 800 + Math.sin(m.a) * 640; m.y = 520 + Math.sin(m.b) * 215;
        }
      },
      after: function (S) {
        if (S.dark > 0 || S.padCool > 0) return;
        const hs = S.aliveHumans();
        for (let i = 0; i < hs.length; i++) for (let k = 0; k < S.a.pads.length; k++) {
          const p = S.a.pads[k];
          if (Math.abs(hs[i].x - p[0]) < 52 && Math.abs(hs[i].y - p[1]) < 24) { S.dark = 7; S.emit('lights', { on: false }); return; }
        }
      }
    },
    theatre: {
      init: function (S) {
        S.a.trees.forEach(function (p) { S.pois.push([p[0], p[1] - 52], [p[0] + 90, p[1] - 40]); });
        S.a.bushes.forEach(function (p) { S.pois.push([p[0], p[1] - 14], [p[0] - 60, p[1] - 12]); });
      }
    },
    club: {
      init: function (S) {
        S.beat = 1.45; S.moves = []; S.ox = 0; S.oy = 0; S.last = '';
        const pause = { k: 'S', x: 0, y: 0, run: false };
        S.moves.push(pause, pause);
        S.movesFrom = 0;           // time at which moves[0] starts
        this.fill(S); S.move = S.moves[0];
      },
      fill: function (S) {
        const D = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] };
        while (S.moves.length < 8) {
          const r = S.rnd();
          let m = { k: 'S', x: 0, y: 0, run: false };
          if (r > 0.24) {
            const k = 'RLUD'[Math.floor(S.rnd() * 4)], run = (k === 'R' || k === 'L') && S.rnd() < 0.45;
            const len = (run ? RUN : WALK) * S.a.s * S.beat;
            const nx = S.ox + D[k][0] * len, ny = S.oy + D[k][1] * len;
            if (Math.abs(nx) > 285 || Math.abs(ny) > 155) continue;   // keep the troupe on the floor
            m = { k: k, x: D[k][0], y: D[k][1], run: run };
          }
          const tag = m.k + m.run;
          if (tag === S.last) continue;
          S.last = tag;
          S.ox += m.x * (m.run ? RUN : WALK) * S.a.s * S.beat; S.oy += m.y * (m.run ? RUN : WALK) * S.a.s * S.beat;
          S.moves.push(m);
        }
      },
      update: function (S) {
        while (S.t >= S.movesFrom + S.beat) { S.moves.shift(); S.movesFrom += S.beat; this.fill(S); S.emit('beat', {}); }
        S.move = S.moves[0];
      }
    },
    space: {
      init: function (S) { S.a.pads.forEach(function (p) { S.pois.push(p); }); S.flash = S.a.pads.map(function () { return 0; }); },
      after: function (S, dt) {
        const pads = S.a.pads;
        for (let k = 0; k < pads.length; k++) S.flash[k] = Math.max(0, S.flash[k] - dt);
        for (let i = 0; i < S.ents.length; i++) {
          const e = S.ents[i];
          if (e.dead || e.swing > 0) continue;
          let on = -1;
          for (let k = 0; k < pads.length; k++) if (Math.abs(e.x - pads[k][0]) < 34 && Math.abs(e.y - pads[k][1]) < 17) on = k;
          if (on < 0) { e.onPad = false; continue; }
          if (e.onPad) continue;
          let to = Math.floor(S.rnd() * (pads.length - 1)); if (to >= on) to++;
          S.flash[on] = S.flash[to] = 0.6;
          e.x = pads[to][0]; e.y = pads[to][1]; e.onPad = true;   // step off before it works again
          if (e.slot < 0) { e.ai.mode = 'idle'; e.ai.t = this.rest(S); }
          S.emit('beam', {});
        }
      },
      rest: function (S) { return 0.1 + S.rnd() * 0.8; }
    }
  };

  // Is this character standing in a searchlight?
  Sim.prototype.lit = function (e) {
    if (!this.beams || this.dark > 0) return false;
    for (let i = 0; i < this.beams.length; i++) {
      const dx = (e.x - this.beams[i].x) / 165, dy = (e.y - this.beams[i].y) / 78;
      if (dx * dx + dy * dy < 1) return true;
    }
    return false;
  };

  const api = { Sim: Sim, ARENAS: ARENAS, BY_ID: BY_ID, W: W, H: H, COLORS: COLORS, SUITS: SUITS, COLOR_NAMES: COLOR_NAMES, LIGHT: LIGHT, SWING: SWING, DISTRACT: DISTRACT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Game = api;
})(this);
