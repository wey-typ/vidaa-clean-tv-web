// All drawing that does not change during a round: characters, icons and arena backgrounds.
(function (root) {
  'use strict';
  // The toy-diorama look (see art/five-alight/STYLE-GUIDE.md): painted wood, soft light from the upper left, no outlines.
  const INK = '#3A2A16', TAU = Math.PI * 2;

  // Pictures. Until one has arrived a plain colour stands in; `ready` then tells the TV to redraw what it had cached.
  const pics = {}, Art = { ready: null };
  function pic(name) {
    let p = pics[name];
    if (!p) {
      p = pics[name] = new Image();
      p.onload = function () { p.ok = true; if (Art.ready) Art.ready(name); };
      p.onerror = function () { setTimeout(function () { delete pics[name]; if (Art.ready) Art.ready(name); }, 3000); };
      p.src = 'art/' + name + '.webp?v=1';
    }
    return p.ok ? p : null;
  }
  // mix('#rrggbb', 0.3) is lighter, mix('#rrggbb', -0.3) darker and a little warmer.
  const mixed = {};
  function mix(col, u) {
    const k = col + u; if (mixed[k]) return mixed[k];
    const n = parseInt(col.slice(1), 16), to = u > 0 ? [255, 250, 238] : [42, 22, 14], v = Math.abs(u);
    return mixed[k] = 'rgb(' + [n >> 16, n >> 8 & 255, n & 255].map(function (q, i) { return Math.round(q + (to[i] - q) * v); }).join() + ')';
  }

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function box(c, x, y, w, h, r, fill, stroke, lw) { rr(c, x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2; c.stroke(); } }
  // A painted wooden block: a darker lip below (thick), a soft shadow under it and a light top edge.
  function slab(c, x, y, w, h, r, col, thick) {
    thick = thick === undefined ? 7 : thick;
    box(c, x + 3, y + thick + 4, w, h, r, 'rgba(40,20,8,.22)');
    box(c, x, y + thick, w, h, r, mix(col, -0.34));
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, mix(col, 0.16)); g.addColorStop(Math.min(0.5, 14 / h), col); g.addColorStop(1, mix(col, -0.07));
    box(c, x, y, w, h, r, g);
  }
  function ell(c, x, y, rx, ry, fill, stroke, lw) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2; c.stroke(); } }
  // Round painted wood, lit from the upper left.
  function shade(c, x, y, rx, ry, col) {
    const r = Math.max(rx, ry), g = c.createRadialGradient(x - rx * 0.4, y - ry * 0.5, r * 0.08, x - rx * 0.1, y - ry * 0.1, r * 1.3);
    g.addColorStop(0, mix(col, 0.34)); g.addColorStop(0.42, col); g.addColorStop(1, mix(col, -0.42)); return g;
  }
  function ball(c, x, y, rx, ry, col) { ell(c, x, y, rx, ry, shade(c, x, y, rx, ry, col)); }
  function line(c, pts, col, lw) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
  const FONT = 'Fredoka,"Arial Rounded MT Bold",sans-serif';
  function text(c, s, x, y, size, col, align, font) { c.font = (font ? '500 ' : '600 ') + size + 'px ' + (font || FONT); c.textAlign = align || 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); }

  // ---------- characters ----------
  // Little wooden figures, drawn in a 40 x 64 box with the feet at 0,0. dir8: 0 east, 2 south (towards you), 6 north.
  // kind: 'suit' (costume), 'bot' (bare metal robot), 'tin' (robot painted in a costume colour), 'me' (a player without a costume)
  // Everyone of a kind is drawn by the same code, so nothing but how they move can give a player away.
  function character(c, kind, color, hat, dir8, frame, punch) {
    const a = dir8 * Math.PI / 4, fx = Math.cos(a), fy = Math.sin(a), up = fy < -0.3;
    const st = frame === 1 ? 1 : frame === 3 ? -1 : 0, bob = st ? -1.5 : 0;
    const bot = kind === 'bot' || kind === 'tin', me = kind === 'me';
    const skin = kind === 'suit' ? '#F0BC85' : bot ? '#7F8894' : color, body = kind === 'bot' ? '#AEB7C0' : color;
    ell(c, 2, 1, 14, 5, 'rgba(40,20,10,.26)');
    const foot = function (x, s) { ball(c, x + fx * s * 5, -4 - (s * (x < 0 ? 1 : -1) > 0 ? 3 : 0), 5.4, 4.6, bot ? '#6B7480' : mix2(skin)); };
    foot(-5.4, st); foot(5.4, -st);
    c.save(); c.translate(0, bob);
    const hand = function (x, y, r) { ball(c, x, y, r, r, mix2(skin)); };
    const sleeve = function (x0, y0, x1, y1) { line(c, [x0, y0, x1, y1], mix(body, -0.16), 7); };
    const arms = function () {
      if (punch) {
        const px = fx * 28, py = -20 + fy * 20;
        sleeve(-fx * 8 - fy * 5, -21, -fx * 12 - fy * 8, -15); hand(-fx * 12 - fy * 9, -13, 3.8);
        sleeve(fx * 6, -21, px * 0.72, -20 + fy * 14); ball(c, px, py, 7, 7, mix2(skin));
      } else {
        sleeve(-9, -21, -12.5 + fx * st * 3, -15 + st * 2); hand(-13.5 + fx * st * 3, -12 + st * 2, 3.9);
        sleeve(9, -21, 12.5 + fx * st * 3, -15 - st * 2); hand(13.5 + fx * st * 3, -12 - st * 2, 3.9);
      }
    };
    if (up) arms();
    rr(c, -11, -28, 22, 23, 9); c.fillStyle = shade(c, 0, -17, 12, 13, body); c.fill();
    if (!up && !bot && !me) { const bx = fx * 5; ell(c, bx, -19.5, 1.7, 1.7, '#F7DDB0'); ell(c, bx, -13, 1.7, 1.7, '#F7DDB0'); }
    if (bot && !up) ell(c, fx * 5, -16, 2.4, 2.4, '#FFD27A');
    if (!up && !punch) arms();
    const hy = -40;
    if (bot) {
      line(c, [0, -52, 0, -59], '#6B7480', 2.6); ball(c, 0, -60, 3.4, 3.4, '#E5483B');
      rr(c, -17, -53, 34, 26, 8); c.fillStyle = shade(c, 0, hy, 18, 15, kind === 'tin' ? color : '#DCE2E6'); c.fill();
    } else {
      if (!up || fx) { if (fx < 0.5) ball(c, 15.5, hy + 2, 3.6, 4.4, mix2(skin)); if (fx > -0.5) ball(c, -15.5, hy + 2, 3.6, 4.4, mix2(skin)); }
      ball(c, 0, hy, 16.5, me ? 15.5 : 14.5, skin);
    }
    if (dir8 !== 6) {
      c.save(); c.beginPath(); c.ellipse(0, hy, 17, 14.5, 0, 0, TAU); c.clip();
      const ex = fx * (up ? 12 : 7), ey = hy + 1 + (up ? -2 : fy * 1.5), er = 4.7;
      for (let k = -1; k <= 1; k += 2) { ell(c, ex + k * 6.4, ey, er, er, '#FFFDF6'); ell(c, ex + k * 6.4 + fx * 1.6, ey + fy * 1.2, 2.9, 2.9, '#221A14'); ell(c, ex + k * 6.4 + fx * 1.6 - 1, ey + fy * 1.2 - 1, 0.9, 0.9, '#fff'); }
      if (!up && !bot) { c.beginPath(); c.arc(fx * 7, hy + 6, 3.6, 0.35, 2.8); c.strokeStyle = 'rgba(70,32,16,.85)'; c.lineWidth = 1.5; c.lineCap = 'round'; c.stroke(); }
      c.restore();
    }
    if (kind === 'suit' && hat >= 0) {
      const dome = function (top, w) { c.beginPath(); c.moveTo(-w, -45); c.bezierCurveTo(-w, top - 2, w, top - 2, w, -45); c.closePath(); c.fillStyle = shade(c, 0, -50, w, 11, color); c.fill(); };
      const brim = function (w, h) { rr(c, -w, -48, w * 2, h, h / 2); c.fillStyle = mix(color, -0.14); c.fill(); };
      if (hat === 1) { rr(c, -11, -65, 22, 20, 4); c.fillStyle = shade(c, 0, -55, 13, 12, color); c.fill(); brim(18, 5.5); }          // top hat
      else if (hat === 2) { dome(-62, 16.5); brim(17, 5.5); ball(c, 0, -61, 4.6, 4.6, mix2(color)); }                                // bobble hat
      else if (hat === 3) { c.beginPath(); c.moveTo(-11, -46); c.quadraticCurveTo(-2, -58, 0, -69); c.quadraticCurveTo(2, -58, 11, -46); c.closePath(); c.fillStyle = shade(c, 0, -54, 11, 13, color); c.fill(); brim(16.5, 5.5); } // party hat
      else { dome(-60, 16.5); rr(c, -17 + fx * 5, -48, 34, 4.5, 2.2); c.fillStyle = mix(color, -0.2); c.fill(); }                     // cap
    }
    if (!up && punch) arms();
    c.restore();
  }
  // A plain hex a shade lighter, for the small parts (shade() needs a hex colour).
  const hexes = {};
  function mix2(col) { return hexes[col] = hexes[col] || '#' + mix(col, 0.08).match(/\d+/g).map(function (q) { return (+q + 256).toString(16).slice(1); }).join(''); }

  const cache = {};
  let cacheN = 0;
  // Characters are drawn once per pose and then copied, which keeps slow TV processors happy.
  function sprite(kind, color, hat, dir8, frame, punch, k) {
    const key = kind + color + hat + dir8 + frame + (punch ? 'p' : '') + k.toFixed(3);
    let s = cache[key];
    if (!s) {
      if (cacheN++ > 1200) { Object.keys(cache).forEach(function (q) { delete cache[q]; }); cacheN = 1; }
      s = cache[key] = document.createElement('canvas');
      s.width = Math.ceil(76 * k); s.height = Math.ceil(84 * k);
      const c = s.getContext('2d'); c.scale(k, k); c.translate(38, 72);
      character(c, kind, color, hat, dir8, frame, punch);
    }
    return s;
  }

  // ---------- items, in a square of the given size around x,y ----------
  const ITEMS = ['broccoli', 'croissant', 'baguette', 'banana', 'apple', 'carrot', 'cheese', 'milk', 'egg', 'fish', 'grapes', 'pepper', 'salmon', 'maki', 'shrimp', 'tamago', 'roe', 'onigiri', 'tuna', 'edamame', 'kid0', 'kid1', 'kid2', 'kid3'];
  function icon(c, name, x, y, size) {
    const p = pic('items'), i = ITEMS.indexOf(name); if (!p || i < 0) return;
    const s = size * (i > 19 ? 1.12 : 1); c.imageSmoothingQuality = 'high'; c.drawImage(p, i % 6 * 160, Math.floor(i / 6) * 160, 160, 160, x - s / 2, y - s / 2, s, s);
  }
  function eyes(c, x, y, r, col) { for (let k = -1; k <= 1; k += 2) { ell(c, x + k * r, y, r, r, '#fff', col || '#C9B48C', r * 0.12); ell(c, x + k * r + r * 0.25, y - r * 0.2, r * 0.42, r * 0.42, '#221A14'); } }
  function star(c, x, y, n, r1, r2, fill, stroke, lw) {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, a = i * Math.PI / n - Math.PI / 2; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    c.closePath(); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.lineJoin = 'round'; c.stroke(); }
  }

  // ---------- arena backgrounds, 1600 x 810 ----------
  // Each is a painted picture made to fit the arena's walls and exits in sim.js. If those move, the picture must be made again.
  const PLAIN = { market: '#EBCF97', sushi: '#DD4F3C', school: '#B5A793', gym: '#BF7B3A', arena: '#EC9482', factory: '#98989A', bomb: '#3A3436', prison: '#3F5078', theatre: '#B8713A', club: '#2C5E5E', meadow: '#9DAE3A', space: '#6A6E86' };
  const EXTRA = {
    market: function (c, S) {
      S.a.shelves.forEach(function (r, i) { const back = i < 4, n = back ? 7 : 4, sz = back ? 46 : 44; for (let k = 0; k < n; k++) icon(c, S.shelfItems[i], r.x + 14 + (k + 0.5) * (r.w - 28) / n, r.y + r.h / 2 - 2, sz); });
      text(c, 'EXIT', 1336, 744, 58, '#fff');
    },
    sushi: function (c, S) {
      const path = function (col, w, dy) { c.beginPath(); S.a.belt.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1] + dy); else c.moveTo(p[0], p[1] + dy); }); c.lineJoin = 'round'; c.lineCap = 'butt'; c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
      path('rgba(60,10,8,.28)', 98, 10); path('#7E5526', 94, 5); path('#D9A24C', 94, 0); path('#33363C', 80, 0); path('#3F434A', 62, 0);
      slab(c, 928, 150, 700, 240, 12, '#EACB98', 22); for (let i = 0; i < 5; i++) { line(c, [940, 196 + i * 40, 1600, 196 + i * 40], 'rgba(150,100,45,.16)', 2); }
      text(c, 'KITCHEN', 1264, 274, 54, '#8A6432');
      const e = S.a.exit; slab(c, e.x, e.y, e.w, e.h, 12, '#3E8E4C', 6); text(c, 'EXIT', e.x + e.w / 2, e.y + e.h / 2 + 2, 46, '#fff');
    },
    school: function (c) { text(c, 'EXIT', 800, 664, 40, '#2F6B3C'); }
  };
  const BG = {};
  Object.keys(PLAIN).forEach(function (id) {
    BG[id] = function (c, S) { const p = pic(id); if (p) c.drawImage(p, 0, 0, 1600, 810); else { c.fillStyle = PLAIN[id]; c.fillRect(0, 0, 1600, 810); } if (EXTRA[id]) EXTRA[id](c, S); };
  });
  // A picture standing on x,y (its bottom centre).
  function stand(c, name, x, y, w, h) { const p = pic(name); if (p) { c.imageSmoothingQuality = 'high'; c.drawImage(p, x - w / 2, y - h, w, h); } }
  function tree(c, x, y) { ell(c, x + 6, y, 70, 12, 'rgba(40,20,8,.3)'); stand(c, 'tree', x, y + 8, 256, 268); }
  function bush(c, x, y) { ell(c, x + 6, y, 128, 10, 'rgba(40,20,8,.3)'); stand(c, 'bush', x, y + 8, 266, 142); }
  function preload() { ['lobby', 'items', 'tree', 'bush', 'bomb-prop', 'plate', 'pad', 'trophy'].concat(Object.keys(PLAIN)).forEach(pic); }

  Object.assign(Art, { INK: INK, FONT: FONT, pic: pic, mix: mix, rr: rr, box: box, slab: slab, ell: ell, ball: ball, line: line, text: text, character: character, sprite: sprite, icon: icon, eyes: eyes, star: star, stand: stand, BG: BG, tree: tree, bush: bush, preload: preload });
  root.Art = Art;
})(this);
