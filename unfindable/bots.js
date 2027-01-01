// Computer players. A computer player sits in a seat like a phone and only ever sets the same four controls:
// stick, run, punch and distract. It hides by moving with the robots' own rules, and it hunts only from what
// a person could see on the TV: it never reads who is a player.
// Written for old TV browsers: plain script, no recent syntax. Also runs in Node for the tests.
(function (root) {
  'use strict';
  const G = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.Game;
  const REACH = 60;          // same as the game's punch reach
  const LOOK = 0.1;          // how often the bot looks at the screen, in seconds
  const NAMES = ['Bolt', 'Pixel', 'Nova', 'Ziggy', 'Tink', 'Mochi', 'Gizmo', 'Sprout', 'Pip', 'Juno'];

  // see: share of the crowd watched at each look. react: seconds before reacting to danger.
  // need: evidence needed before going for someone. slip: chance a second of doing something un-robot-like.
  // hurry: how soon it goes for items. miss: chance of not noticing a danger at all.
  const LEVELS = {
    easy: { see: 0.35, react: 0.55, need: 4, slip: 0.035, hurry: 0.5, miss: 0.3, lag: 0.28, noise: 1.2 },
    hard: { see: 0.9, react: 0.15, need: 2.4, slip: 0.008, hurry: 1, miss: 0.05, lag: 0.09, noise: 0.3 }
  };

  function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function inRect(r, x, y) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
  function angleDiff(a, b) { let d = (a - b) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return Math.abs(d); }

  function Bot(sim, slot, level) {
    this.S = sim; this.slot = slot; this.L = LEVELS[level] || LEVELS.easy;
    this.e = sim.human(slot);
    this.sus = {}; this.seen = {};
    this.lookT = Math.random() * LOOK;
    this.prey = null; this.chaseT = 0;
    this.goalT = (6 + Math.random() * 10) / this.L.hurry; this.going = false; this.leg = 0; this.rest = 0;
    this.detour = 0; this.detourDir = 0; this.blockT = 0;
    this.slipT = 0; this.danger = 0; this.dangerFor = null; this.ignore = false;
    this.goAt = -1; this.swingAt = -1; this.prevCount = null;
    this.gotSeen = {};
    for (const s in sim.got) this.gotSeen[s] = sim.got[s].filter(Boolean).length;
    this.clubMove = null;
  }

  // ---------- looking at the screen ----------
  // Evidence comes from the robots' own rules: anything a robot would never do points at a person.
  Bot.prototype.look = function (dt) {
    const S = this.S, a = S.a.id, me = this.e, L = this.L;
    if (S.distractT > 0) return;                                  // the camera is away: nothing to see
    const ents = S.ents;
    // A collect sound: someone standing at a wanted item just took it.
    for (const s in S.got) {
      const n = S.got[s].filter(Boolean).length;
      if (n > this.gotSeen[s]) {
        this.gotSeen[s] = n;
        if (+s === this.slot) continue;
        const near = ents.filter(function (o) { return !o.dead && o !== me && this.atItem(o); }, this);
        near.forEach(function (o) { this.add(o, 1.6 / near.length); }, this);
      }
    }
    // Gym: everyone punches on GO. Whoever did not, is no robot.
    const goCheck = this.checkGo && S.t - this.goAt > 0.45;
    if (goCheck) this.checkGo = false;
    for (let i = 0; i < ents.length; i++) {
      const o = ents[i];
      if (o === me || o.dead) continue;
      const r = this.seen[o.id] || (this.seen[o.id] = { swingAt: -99, still: 0, run: 0, wall: 0, swung: false, lastSwing: -99, club: 0, quad: -1, inBomb: false });
      const watched = Math.random() < L.see;
      // Swings: robots only punch in The Arena and on GO in the Gym.
      if (o.swing > 0 && !r.swung) {
        r.swung = true;
        if (a === 'arena') { if (S.t - r.lastSwing < 5) this.add(o, 4); else this.add(o, 0.15); }
        else if (a === 'gym') { if (this.goAt < 0 || S.t - this.goAt > 0.3) this.add(o, 5); }
        else this.add(o, 6);
        r.lastSwing = S.t; r.swingAt = S.t;
      } else if (o.swing <= 0) r.swung = false;
      if (goCheck && !(r.swingAt >= this.goAt - 0.05) && o.freeze <= 0) this.add(o, 4);
      if (!watched) continue;
      // Standing still too long. Robots never stop for more than about 4 seconds.
      if (!o.moving && !o.off && o.freeze <= 0 && o.swing <= 0 && a !== 'club') { r.still += LOOK; if (r.still > 6) this.add(o, 0.12); } else r.still = 0;
      // Running too long, or walking into a wall. The factory's faulty robots do both, a little.
      if (o.running) { r.run += LOOK; if (r.run > (a === 'factory' ? 5.5 : 2.2)) this.add(o, 0.25); } else r.run = 0;
      if (o.moving && o.blocked) { r.wall += LOOK; if (r.wall > (a === 'factory' ? 3.5 : 1.8)) this.add(o, 0.2); } else r.wall = 0;
      // Nightclub: robots copy the move on screen at once.
      if (a === 'club' && S.t - S.movesFrom > 0.3 && o.freeze <= 0 && o.swing <= 0) {
        const m = S.move, want = !!(m.x || m.y);
        const wrong = want !== o.moving || (want && (angleDiff(o.dir, Math.atan2(m.y, m.x)) > 0.5 || o.running !== m.run));
        if (wrong) { r.club += LOOK; if (r.club > 0.3) this.add(o, 0.8); } else r.club = Math.max(0, r.club - LOOK);
      }
      // Prison: the light turns robots to metal, so a costume in the light is a person.
      if (a === 'prison' && o.slot >= 0 && S.lit(o)) this.add(o, 5);
      // Factory: robots do not dodge the press.
      if (a === 'factory') {
        const q = (o.x > S.split[0] ? 1 : 0) + (o.y > S.split[1] ? 2 : 0);
        if (S.press.phase === 'warn' && r.quad === S.press.q && q !== S.press.q) this.add(o, 0.5);
        r.quad = q;
      }
      // Bombs: robots do not step out of the shadows.
      if (a === 'bomb') {
        const inB = this.inBomb(o.x, o.y, 0);
        if (r.inBomb && !inB) this.add(o, 0.4);
        r.inBomb = inB;
      }
    }
    // Old evidence fades, so one odd moment is forgotten after a while.
    for (const k in this.sus) this.sus[k] *= Math.pow(0.5, dt / 20);
  };
  Bot.prototype.add = function (o, n) { this.sus[o.id] = (this.sus[o.id] || 0) + n * (0.75 + Math.random() * 0.5); };

  // ---------- what this arena asks for ----------
  Bot.prototype.spots = function () {
    const S = this.S, a = S.a.id, out = [];
    if (a === 'market') S.needAt.forEach(function (i) { out.push(S.pois[i]); });
    else if (a === 'school') S.kids.forEach(function (k) { out.push(k.state === 'away' ? [-9999, -9999] : [k.x, k.y + 32 * S.a.s]); });
    else if (a === 'sushi') S.need.forEach(function (item) {
      let best = null, bd = 1e9;
      for (let j = 0; j < S.plates.length; j++) if (S.plates[j].item === item) { const p = S.plates[j], d = dist(p.x, p.y, 800, 500); if (!best || d < bd) { best = p; bd = d; } }
      out.push(best ? [best.x, best.y] : [800, 500]);
    });
    return out;
  };
  Bot.prototype.atItem = function (o) {
    const sp = this.spots(), lim = this.S.a.id === 'sushi' ? 84 : 42;
    for (let k = 0; k < sp.length; k++) if (dist(sp[k][0], sp[k][1], o.x, o.y) < lim) return true;
    return false;
  };
  // Where to walk next for items, or the exit once all four are in.
  Bot.prototype.goal = function () {
    const S = this.S, me = this.e, got = S.got[this.slot];
    if (!S.need) return null;
    if (got.every(Boolean)) { const x = S.a.exit; return [x.x + x.w / 2, x.y + x.h / 2]; }
    const a = S.a.id;
    let best = null, bd = 1e9;
    for (let k = 0; k < 4; k++) {
      if (got[k]) continue;
      if (a === 'sushi' && k > got.indexOf(false)) break;   // dishes go in order
      let p;
      if (a === 'sushi') {
        // Wait beside the belt where the right dish is heading.
        let pl = null, pd = 1e9;
        for (let j = 0; j < S.plates.length; j++) if (S.plates[j].item === S.need[k]) { const q = S.plates[j], d = dist(q.x, q.y, me.x, me.y); if (d < pd) { pd = d; pl = q; } }
        if (!pl) continue;
        p = S.confine(pl.x, pl.y);
      } else p = this.spots()[k];
      if (p[0] < -999) continue;   // that cool kid is out of the yard for now
      const d = dist(p[0], p[1], me.x, me.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  };
  Bot.prototype.inBomb = function (x, y, pad) {
    const S = this.S;
    if (!S.bombs) return false;
    for (let i = 0; i < S.bombs.length; i++) {
      const m = S.bombs[i], dx = x - m.x, dy = (y - m.y) / 0.62;
      if (dx * dx + dy * dy < (m.r + pad) * (m.r + pad)) return m;
    }
    return false;
  };
  // A place to be instead of here when something is about to land. Null when it is safe.
  Bot.prototype.escape = function () {
    const S = this.S, me = this.e, a = S.a.id;
    if (a === 'factory' && S.press.phase === 'warn' && S.press.dur - S.press.t > this.L.react) {
      const q = (me.x > S.split[0] ? 1 : 0) + (me.y > S.split[1] ? 2 : 0);
      if (q !== S.press.q) return null;
      // Step over whichever line is nearer.
      const dx = S.split[0] - me.x, dy = S.split[1] - me.y;
      return Math.abs(dx) < Math.abs(dy) * 1.9 ? [S.split[0] + (dx > 0 ? 45 : -45), me.y] : [me.x, S.split[1] + (dy > 0 ? 35 : -35)];
    }
    if (a === 'bomb') {
      const m = this.inBomb(me.x, me.y, 25);
      if (m && m.dur - m.t > this.L.react) { const ang = Math.atan2((me.y - m.y) / 0.62, me.x - m.x); return [m.x + Math.cos(ang) * (m.r + 60), m.y + Math.sin(ang) * (m.r + 60) * 0.62]; }
    }
    if (a === 'prison' && S.dark <= 0) {
      for (let i = 0; i < S.beams.length; i++) {
        const b = S.beams[i], dx = (me.x - b.x) / 165, dy = (me.y - b.y) / 78;
        if (dx * dx + dy * dy < 2.6) { const ang = Math.atan2(dy * 78, dx * 165); return [me.x + Math.cos(ang) * 200, me.y + Math.sin(ang) * 120]; }
      }
    }
    return null;
  };

  // ---------- each frame ----------
  // alone: no phone player is left in the round, so the computer players finish it off quickly.
  Bot.prototype.update = function (dt, alone) {
    const S = this.S, me = this.e, inp = S.inputs[this.slot], L = this.L, a = S.a.id;
    if (!me || !inp || me.dead || S.over) return;
    this.dt = dt;
    inp.x = 0; inp.y = 0; inp.run = false;
    if (a === 'gym') {
      if (S.count === 'GO' && this.prevCount !== 'GO') { this.goAt = S.t; this.checkGo = true; this.swingAt = S.t + L.react * (0.2 + Math.random() * 0.5); }
      this.prevCount = S.count;
    }
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookT += LOOK; this.look(LOOK); }
    if (S.ending >= 0) return;
    if (me.freeze > 0 || me.swing > 0) return;

    // Gym: everyone punches on GO, so a computer player does too, a little late like a person.
    if (a === 'gym') {
      if (this.swingAt >= 0 && S.t >= this.swingAt) { this.swingAt = -1; inp.punch = true; return; }
    }

    // Danger first: a person runs from a press or a bomb even if it gives them away.
    const away = this.escape();
    if (away) {
      if (this.dangerFor === null) { this.dangerFor = true; this.ignore = Math.random() < L.miss; }
      if (!this.ignore) { this.steer(away[0], away[1], true); return; }
    } else this.dangerFor = null;

    // Hunting.
    const need = L.need * (alone ? 0.25 : Math.max(0.45, 1 - S.t / 150));
    if (!this.prey) {
      let best = null, bs = need;
      for (let i = 0; i < S.ents.length; i++) {
        const o = S.ents[i];
        if (o === me || o.dead) continue;
        const s = (this.sus[o.id] || 0) + (Math.random() - 0.5) * L.noise * 0.2;
        if (s > bs) { bs = s; best = o; }
      }
      // With nobody else to fool, anyone close is worth a punch.
      if (!best && alone && Math.random() < dt * 0.4) best = S.nearest(me);
      if (best) { this.prey = best; this.chaseT = 9; }
    }
    if (this.prey) {
      const o = this.prey;
      this.chaseT -= dt;
      if (o.dead || this.chaseT <= 0) { if (!o.dead) this.sus[o.id] = (this.sus[o.id] || 0) * 0.4; this.prey = null; }
      else {
        const d = dist(o.x, o.y, me.x, me.y);
        const close = REACH * S.a.s * 0.8;
        if (d < close && me.cool <= 0) {
          inp.x = (o.x - me.x) / d; inp.y = (o.y - me.y) / d; inp.punch = true;
          this.sus[o.id] = 0; this.prey = null; me.ai.t = 0;
          return;
        }
        this.steer(o.x, o.y, d < 140 && L === LEVELS.hard); return;
      }
    }

    // A person's habit now and then: stopping to think.
    if (this.slipT > 0) { this.slipT -= dt; return; }
    if (Math.random() < L.slip * dt) { this.slipT = 2.5 + Math.random() * 3; return; }

    // Items and the exit.
    if (S.need) {
      this.goalT -= dt;
      if (this.goalT <= 0) this.going = true;
      if (this.going) {
        const g = this.goal();
        if (g) {
          // Someone's distraction hides the floor: the moment to hurry. Use our own when the walk is long.
          if (S.distractT > 0) { this.steer(g[0], g[1], true); return; }
          if (S.a.distract && S.eyes[this.slot] > 0 && dist(g[0], g[1], me.x, me.y) > 320 && Math.random() < dt * 0.08) { inp.distract = true; }
          // Walk in legs with pauses, like the crowd does.
          if (this.rest > 0) { this.rest -= dt; return; }
          this.leg -= dt;
          if (this.leg <= 0) { this.leg = 0.8 + Math.random() * 2.4; if (Math.random() < 0.45) { this.rest = 0.3 + Math.random() * 1.6; return; } }
          if (dist(g[0], g[1], me.x, me.y) < 9) { this.rest = 0.35; return; }
          this.steer(g[0], g[1], false);
          return;
        }
      }
    }

    // Otherwise blend in: move exactly as a robot would. In the Nightclub, copy each move a beat late, like a person.
    if (a === 'club') {
      if (S.t - S.movesFrom >= L.lag) this.clubMove = S.move;
      const m = this.clubMove;
      if (m && (m.x || m.y)) { inp.x = m.x; inp.y = m.y; inp.run = m.run; }
      return;
    }
    const out = { x: 0, y: 0, run: false, punch: false };
    S.think(me, dt, out);
    inp.x = out.x; inp.y = out.y; inp.run = out.run;
    if (out.punch) inp.punch = true;
  };

  // Walk towards a point, stepping sideways for a moment when furniture is in the way.
  Bot.prototype.steer = function (x, y, run) {
    const me = this.e, inp = this.S.inputs[this.slot];
    let ang = Math.atan2(y - me.y, x - me.x);
    const dt = this.dt || 1 / 60;
    if (me.blocked) this.blockT += dt; else this.blockT = Math.max(0, this.blockT - dt);
    if (this.detour > 0) { this.detour -= dt; ang = this.detourDir; }
    else if (this.blockT > 0.25) { this.blockT = 0; this.detour = 0.5 + Math.random() * 0.9; this.detourDir = ang + (Math.random() < 0.5 ? 1.6 : -1.6); ang = this.detourDir; }
    inp.x = Math.cos(ang); inp.y = Math.sin(ang); inp.run = !!run;
  };

  const api = { Bot: Bot, NAMES: NAMES, LEVELS: LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Bots = api;
})(this);
