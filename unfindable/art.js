// All drawing that does not change during a round: characters, icons and arena backgrounds.
(function (root) {
  'use strict';
  const INK = '#1E2430', TAU = Math.PI * 2;

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function box(c, x, y, w, h, r, fill, stroke, lw) { rr(c, x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2; c.stroke(); } }
  function ell(c, x, y, rx, ry, fill, stroke, lw) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 2; c.stroke(); } }
  function line(c, pts, col, lw) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
  function text(c, s, x, y, size, col, align, font) { c.font = size + 'px ' + (font || '"Lilita One","Arial Rounded MT Bold",sans-serif'); c.textAlign = align || 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); }

  // ---------- characters ----------
  // Drawn in a 40 x 58 box with the feet at 0,0. dir8: 0 east, 2 south (towards you), 6 north.
  // kind: 'suit' (costume), 'bot' (bare robot), 'me' (a player without a costume)
  function character(c, kind, color, hat, dir8, frame, punch) {
    const a = dir8 * Math.PI / 4, fx = Math.cos(a), fy = Math.sin(a), up = fy < -0.3;
    const st = frame === 1 ? 1 : frame === 3 ? -1 : 0, bob = st ? -1.5 : 0;
    // 'tin' is a robot painted in a costume colour; 'bot' is bare grey metal.
    const tin = kind === 'tin'; if (tin) kind = 'bot';
    const skin = kind === 'suit' ? '#E8A87C' : kind === 'bot' ? '#59616E' : color;
    const legs = kind === 'suit' ? '#2B3242' : skin, body = tin ? color : kind === 'bot' ? '#C3CAD1' : color;
    ell(c, 0, 0, 13, 4.5, 'rgba(0,0,0,.2)');
    line(c, [-5, -14, -5 + fx * st * 5, -3 - (st > 0 ? 3 : 0)], legs, 5.5);
    line(c, [5, -14, 5 - fx * st * 5, -3 - (st < 0 ? 3 : 0)], legs, 5.5);
    c.save(); c.translate(0, bob);
    const arms = function () {
      if (punch) {
        const px = fx * 27, py = -22 + fy * 20;
        line(c, [fx * 6, -22, px, py], INK, 8); line(c, [fx * 6, -22, px, py], skin, 5);
        ell(c, px, py, 5.5, 5.5, skin, INK, 1.6);
        line(c, [-fx * 8 - fy * 4, -22, -fx * 13 - fy * 6, -14], skin, 4.5);
      } else {
        line(c, [-9, -22, -14 + fx * st * 3, -13 + st * 2], skin, 4.5);
        line(c, [9, -22, 14 + fx * st * 3, -13 - st * 2], skin, 4.5);
      }
    };
    if (up) arms();
    box(c, -10, -27, 20, 17, 5, body, INK, 2);
    if (!up) { if (!punch) arms(); }
    if (kind === 'bot') {
      line(c, [0, -49, 0, -54], INK, 2.5); ell(c, 0, -55, 2, 2, '#E5383B');
      box(c, -16, -50, 32, 23, 5, '#E9EDF0', INK, 2);
    } else ell(c, 0, -38, kind === 'me' ? 15 : 17, kind === 'me' ? 15 : 13, kind === 'me' ? color : '#F0B88F', INK, 2);
    if (dir8 !== 6) {
      c.save(); c.beginPath(); c.ellipse(0, -38, 17, 13, 0, 0, TAU); c.clip();
      const ex = fx * (up ? 11 : 6), ey = -38 + (up ? -3 : fy * 1.5), er = kind === 'me' ? 4.6 : 5.6;
      for (let k = -1; k <= 1; k += 2) { ell(c, ex + k * 7, ey, er, er, '#fff', INK, 1.6); ell(c, ex + k * 7 + fx * 2.2, ey + fy * 2, 2.4, 2.4, '#000'); }
      if (kind === 'me' && !up) { c.beginPath(); c.arc(fx * 5, -34, 5, 0.3, 2.8); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke(); }
      c.restore();
    }
    if (kind === 'suit') {
      c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath();
      if (hat === 1) { c.rect(-10, -61, 20, 14); c.fill(); c.stroke(); box(c, -16, -49, 32, 4.5, 2, color, INK, 2); }
      else if (hat === 2) { c.moveTo(-15, -45); c.quadraticCurveTo(-14, -60, 0, -60); c.quadraticCurveTo(14, -60, 15, -45); c.closePath(); c.fill(); c.stroke(); ell(c, 0, -61, 4.5, 4.5, '#fff', INK, 1.8); }
      else if (hat === 3) { c.moveTo(-8, -48); c.lineTo(0, -66); c.lineTo(8, -48); c.closePath(); c.fill(); c.stroke(); box(c, -15, -50, 30, 5, 2.5, color, INK, 2); }
      else { c.moveTo(-14, -45); c.quadraticCurveTo(0, -62, 14, -45); c.closePath(); c.fill(); c.stroke(); }
    }
    if (!up && punch) arms();
    c.restore();
  }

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

  // ---------- items, drawn around 0,0 in a circle of radius 20 ----------
  const ICON = {
    broccoli: function (c) { line(c, [0, 14, 0, 2], '#9CCB6B', 8); ell(c, -8, -2, 8, 8, '#3F8F3A'); ell(c, 8, -2, 8, 8, '#3F8F3A'); ell(c, 0, -9, 10, 9, '#4FA648'); },
    croissant: function (c) { c.beginPath(); c.arc(0, 8, 13, Math.PI * 1.05, Math.PI * 1.95); c.strokeStyle = '#B86F25'; c.lineWidth = 12; c.lineCap = 'round'; c.stroke(); c.strokeStyle = '#E3A04F'; c.lineWidth = 8; c.stroke(); line(c, [-3, -10, -2, -2], '#B86F25', 2); line(c, [5, -9, 3, -1], '#B86F25', 2); },
    baguette: function (c) { line(c, [-12, 12, 12, -12], '#B7742C', 12); line(c, [-12, 12, 12, -12], '#E7AE5F', 8); line(c, [-8, 3, -3, 8], '#B7742C', 2); line(c, [-1, -4, 4, 1], '#B7742C', 2); line(c, [6, -11, 11, -6], '#B7742C', 2); },
    banana: function (c) { c.beginPath(); c.moveTo(-14, -8); c.quadraticCurveTo(-8, 16, 15, 7); c.quadraticCurveTo(-1, 6, -8, -11); c.closePath(); c.fillStyle = '#FFD53D'; c.fill(); c.strokeStyle = '#8A6A00'; c.lineWidth = 1.6; c.stroke(); },
    apple: function (c) { ell(c, -4, 2, 9, 11, '#D92F35'); ell(c, 4, 2, 9, 11, '#D92F35'); line(c, [0, -8, 3, -15], '#5B3A1E', 2.5); ell(c, 8, -12, 5, 2.6, '#4FA648'); },
    carrot: function (c) { c.beginPath(); c.moveTo(-6, -7); c.lineTo(8, -7); c.lineTo(1, 17); c.closePath(); c.fillStyle = '#F2802B'; c.fill(); line(c, [1, -8, -5, -16], '#4FA648', 3); line(c, [1, -8, 1, -17], '#4FA648', 3); line(c, [1, -8, 7, -16], '#4FA648', 3); },
    cheese: function (c) { c.beginPath(); c.moveTo(-15, 3); c.lineTo(12, -11); c.lineTo(15, 3); c.closePath(); c.fillStyle = '#FFDD70'; c.fill(); c.fillStyle = '#F2B62E'; c.fillRect(-15, 3, 30, 10); ell(c, -6, 8, 3, 3, '#C98B12'); ell(c, 6, 7, 2.5, 2.5, '#C98B12'); },
    milk: function (c) { c.beginPath(); c.moveTo(-8, -6); c.lineTo(0, -16); c.lineTo(8, -6); c.closePath(); c.fillStyle = '#BFD9F2'; c.fill(); box(c, -9, -6, 18, 22, 2, '#fff', '#6A86A8', 1.6); c.fillStyle = '#3F7FD0'; c.fillRect(-8, 2, 16, 7); },
    egg: function (c) { ell(c, 0, 1, 10, 13, '#FFF6E6', '#B89A6B', 1.6); ell(c, -3, -4, 2.5, 4, '#fff'); },
    fish: function (c) { ell(c, -2, 0, 13, 8, '#6FA8D6'); c.beginPath(); c.moveTo(8, 0); c.lineTo(17, -8); c.lineTo(17, 8); c.closePath(); c.fillStyle = '#4C86B8'; c.fill(); ell(c, -9, -2, 2, 2, '#111'); },
    grapes: function (c) { [[-8, -5], [0, -6], [8, -5], [-4, 2], [4, 2], [0, 9]].forEach(function (p) { ell(c, p[0], p[1], 5.4, 5.4, '#8347B5', '#5E2C88', 1); }); line(c, [0, -10, 2, -17], '#4F8A32', 3); },
    pepper: function (c) { ell(c, -5, 2, 7, 11, '#E8452E'); ell(c, 5, 2, 7, 11, '#E8452E'); ell(c, 0, 3, 6, 11, '#F26A4B'); line(c, [0, -8, 0, -15], '#3F8F3A', 4); },
    salmon: function (c) { box(c, -14, 0, 28, 11, 5, '#fff'); box(c, -15, -8, 30, 11, 5, '#FF8A50'); line(c, [-7, -7, -4, 1], '#FFD3BC', 2); line(c, [2, -7, 5, 1], '#FFD3BC', 2); },
    maki: function (c) { ell(c, 0, 0, 14, 14, '#17332B'); ell(c, 0, 0, 10.5, 10.5, '#fff'); ell(c, 0, 0, 5, 5, '#6FBF4B'); },
    shrimp: function (c) { c.beginPath(); c.arc(0, 0, 9, 0.6, 5.2); c.strokeStyle = '#F4735C'; c.lineWidth = 9; c.lineCap = 'round'; c.stroke(); line(c, [-9, -3, -9, 3], '#FFD0C4', 2); line(c, [-2, 9, -1, 6], '#FFD0C4', 2); line(c, [9, 6, 15, 12], '#C94430', 4); },
    tamago: function (c) { box(c, -14, 0, 28, 11, 5, '#fff'); box(c, -14, -9, 28, 11, 3, '#FFD12E'); c.fillStyle = '#17332B'; c.fillRect(-3, -9, 6, 20); },
    roe: function (c) { box(c, -13, -3, 26, 15, 5, '#17332B'); [[-8, -6], [0, -8], [8, -6], [-4, -3], [4, -3]].forEach(function (p) { ell(c, p[0], p[1], 4.6, 4.6, '#FF4B2B', '#C22A10', 1); }); },
    onigiri: function (c) { c.beginPath(); c.moveTo(0, -14); c.lineTo(15, 12); c.lineTo(-15, 12); c.closePath(); c.fillStyle = '#fff'; c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); c.fill(); c.fillStyle = '#17332B'; c.fillRect(-6, 2, 12, 12); },
    tuna: function (c) { box(c, -14, 0, 28, 11, 5, '#fff'); box(c, -15, -8, 30, 11, 5, '#B3123A'); line(c, [-6, -6, 6, -1], '#E56B88', 2); },
    edamame: function (c) { line(c, [-11, 8, 11, -8], '#4C8F2F', 13); ell(c, -8, 6, 4.5, 4.5, '#9ADB5F'); ell(c, 0, 0, 4.5, 4.5, '#9ADB5F'); ell(c, 8, -6, 4.5, 4.5, '#9ADB5F'); }
  };
  const KID = [['#1E2430', '#F0B88F'], ['#E5383B', '#C98A5E'], ['#7A4FD0', '#F0B88F'], ['#F7B92B', '#8A5A3C']];
  function icon(c, name, x, y, size) {
    c.save(); c.translate(x, y); c.scale(size / 40, size / 40);
    if (name.indexOf('kid') === 0) {
      const k = KID[+name.charAt(3)];
      ell(c, 0, 3, 15, 13, k[1], INK, 2);
      c.beginPath(); c.moveTo(-16, -2); c.quadraticCurveTo(0, -26, 16, -2); c.closePath(); c.fillStyle = k[0]; c.fill(); c.strokeStyle = INK; c.stroke();
      box(c, -13, 0, 11, 7, 3, '#111'); box(c, 2, 0, 11, 7, 3, '#111'); line(c, [-3, 2, 3, 2], '#111', 2);
      c.beginPath(); c.arc(0, 8, 4, 0.2, 2.9); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
    } else ICON[name](c);
    c.restore();
  }
  function eyes(c, x, y, r, col) { for (let k = -1; k <= 1; k += 2) { ell(c, x + k * r, y, r, r, '#fff', col || INK, r * 0.18); ell(c, x + k * r + r * 0.25, y - r * 0.2, r * 0.42, r * 0.42, '#000'); } }
  function star(c, x, y, n, r1, r2, fill, stroke, lw) {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, a = i * Math.PI / n - Math.PI / 2; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    c.closePath(); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.lineJoin = 'round'; c.stroke(); }
  }

  // ---------- arena backgrounds, 1600 x 810 ----------
  function planks(c, x, y, w, h, base, dark, step) { c.fillStyle = base; c.fillRect(x, y, w, h); c.strokeStyle = dark; c.lineWidth = 2; for (let i = y + step; i < y + h; i += step) { c.beginPath(); c.moveTo(x, i); c.lineTo(x + w, i); c.stroke(); } }
  function dots(c, col, n, x, y, w, h, r) { let s = 7; const f = function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < n; i++) ell(c, x + f() * w, y + f() * h, r, r, col); }

  const BG = {
    market: function (c, S) {
      c.fillStyle = '#F3E9CF'; c.fillRect(0, 0, 1600, 810);
      c.strokeStyle = '#E9DCBB'; c.lineWidth = 2;
      for (let x = 0; x < 1600; x += 100) { c.beginPath(); c.moveTo(x, 130); c.lineTo(x, 810); c.stroke(); }
      for (let y = 130; y < 810; y += 85) { c.beginPath(); c.moveTo(0, y); c.lineTo(1600, y); c.stroke(); }
      c.fillStyle = '#ECCB85'; c.fillRect(0, 0, 1600, 130);
      S.a.shelves.forEach(function (r, i) {
        const it = S.shelfItems[i], back = i < 4;
        c.fillStyle = 'rgba(0,0,0,.13)'; c.fillRect(r.x + 6, r.y + r.h, r.w, 9);
        box(c, r.x, r.y, r.w, r.h, 8, '#8A5535', INK, 2.5);
        box(c, r.x + 8, r.y + 7, r.w - 16, r.h - 22, 5, '#5E3822');
        const n = back ? 7 : 4, sz = back ? 46 : 44;
        for (let k = 0; k < n; k++) icon(c, it, r.x + (k + 0.5) * r.w / n, r.y + (r.h - 14) / 2 + 3, sz);
      });
      S.a.obst.slice(12).forEach(function (r) { box(c, r.x, r.y, r.w, r.h, 6, '#59616E', INK, 2.5); c.fillStyle = '#2B3242'; c.fillRect(r.x + 14, r.y + 10, r.w - 80, 18); box(c, r.x + r.w - 54, r.y - 20, 40, 34, 5, INK); });
      door(c, S.a.exit, 'EXIT');
    },
    sushi: function (c) {
      c.fillStyle = '#D95767'; c.fillRect(0, 0, 1600, 810);
      for (let x = 0; x < 1600; x += 100) { c.fillStyle = '#7F4D9E'; c.fillRect(x, 0, 50, 150); c.fillStyle = '#5C3778'; c.fillRect(x + 50, 0, 50, 150); }
      c.strokeStyle = '#CB4A5B'; c.lineWidth = 3;
      for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(700 + (i % 3) * 170, 390 + Math.floor(i / 3) * 130, 44, 0, TAU); c.stroke(); }
      c.beginPath(); root.Game.BY_ID.sushi.belt.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
      c.lineJoin = 'miter'; c.lineCap = 'butt'; c.strokeStyle = '#0F131B'; c.lineWidth = 92; c.stroke(); c.strokeStyle = '#2B3242'; c.lineWidth = 74; c.stroke();
      box(c, 918, 150, 700, 268, 6, '#DDE4EA', INK, 3); text(c, 'KITCHEN', 1260, 285, 54, '#59616E');
      const e = root.Game.BY_ID.sushi.exit;
      c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(e.x, e.y, e.w, e.h);
      box(c, 690, 742, 220, 90, 40, '#6B1F2A', INK, 5); line(c, [800, 744, 800, 810], INK, 5); ell(c, 782, 785, 6, 6, '#F7B92B'); ell(c, 818, 785, 6, 6, '#F7B92B');
      text(c, 'EXIT', 800, 723, 26, '#fff');
    },
    school: function (c, S) {
      c.fillStyle = '#5C6374'; c.fillRect(0, 0, 1600, 810);
      c.fillStyle = '#858EA0'; c.fillRect(190, 95, 1220, 595);
      c.fillStyle = '#5FAE46'; c.fillRect(610, 330, 390, 150); dots(c, '#4C9A36', 40, 616, 336, 378, 138, 3);
      c.strokeStyle = '#F7B92B'; c.lineWidth = 6; c.strokeRect(610, 195, 330, 118); line(c, [775, 195, 775, 313], '#F7B92B', 6);
      line(c, [1130, 520, 1350, 520], '#fff', 4); for (let i = 0; i < 6; i++) { c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(1130 + i * 37, 470 + (i % 2) * 0, 37, 50); }
      for (let y = 100; y < 690; y += 18) { c.fillStyle = '#2F5F9E'; c.fillRect(180, y, 14, 10); c.fillRect(1406, y, 14, 10); }
      c.fillStyle = '#5C6374'; c.fillRect(190, 60, 1220, 40);
      box(c, 240, 50, 210, 170, 6, '#737C8F', INK, 3); box(c, 560, 30, 460, 145, 6, '#7D4B3A', INK, 3);
      for (let i = 0; i < 6; i++) box(c, 585 + i * 72, 60, 48, 60, 4, '#CFE6F5', INK, 2);
      S.a.obst.slice(2).forEach(function (r) { c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(r.x + 5, r.y + 7, r.w, r.h); box(c, r.x, r.y - 8, r.w, r.h + 8, 5, '#4B5263', INK, 2.5); });
      for (let x = 20; x < 1600; x += 100) { c.fillStyle = '#fff'; c.fillRect(x, 735, 50, 75); }
      c.fillStyle = '#858EA0'; c.fillRect(680, 688, 240, 40); box(c, 664, 640, 18, 90, 4, '#2F5F9E', INK, 2); box(c, 918, 640, 18, 90, 4, '#2F5F9E', INK, 2);
      c.fillStyle = 'rgba(47,168,79,.35)'; c.fillRect(682, 632, 236, 60); text(c, 'EXIT', 800, 706, 28, '#fff');
    },
    gym: function (c) {
      planks(c, 0, 200, 1600, 610, '#A8754A', '#8F5F39', 58);
      c.fillStyle = '#A5533F'; c.fillRect(0, 0, 1600, 200); c.fillStyle = '#8C4333'; c.fillRect(0, 186, 1600, 14);
      [60, 1240].forEach(function (x) { box(c, x, 20, 300, 140, 8, INK); box(c, x + 16, 34, 268, 112, 4, '#3FC1B0'); line(c, [x + 40, 110, x + 100, 70, x + 160, 105, x + 240, 60], '#fff', 6); });
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 6; c.strokeRect(70, 250, 1460, 510); c.beginPath(); c.arc(800, 505, 110, 0, TAU); c.stroke(); line(c, [800, 250, 800, 760], 'rgba(255,255,255,.35)', 6);
      character(tr(c, 200, 196, 1.8), 'me', '#F7B92B', 0, 2, 0); c.restore();
      character(tr(c, 1400, 196, 1.8), 'me', '#F7B92B', 0, 2, 0); c.restore();
    },
    arena: function (c, S) {
      const b = S.a.bounds;
      c.fillStyle = '#6B3226'; c.fillRect(0, 0, 1600, 810); c.fillStyle = '#481A18'; c.fillRect(0, 0, 1600, 105); c.fillStyle = '#2F6B4C'; c.fillRect(0, 95, 1600, 14);
      dots(c, '#5C291F', 80, 0, 110, 1600, 700, 9);
      for (let i = 0; i < 2; i++) { const x = 60 + i * 1410; box(c, x, 60, 70, 700, 8, '#8E3B31', INK, 3); box(c, x - 12, 40, 94, 40, 6, '#C9922B', INK, 3); }
      box(c, 740, 14, 120, 84, 18, '#C9922B', INK, 4); ell(c, 800, 56, 24, 24, '#EAB94A', INK, 3);
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(b.x - 6, b.y + 20, b.w + 40, b.h + 56);
      box(c, b.x - 16, b.y - 14, b.w + 32, b.h + 72, 6, '#A93434', INK, 3);
      box(c, b.x - 16, b.y - 14, b.w + 32, b.h + 28, 6, '#F1A596', INK, 3);
      c.strokeStyle = '#DE8778'; c.lineWidth = 3;
      for (let x = b.x + 142; x < b.x + b.w; x += 142) { c.beginPath(); c.moveTo(x, b.y - 12); c.lineTo(x, b.y + b.h + 12); c.stroke(); }
      for (let y = b.y + 100; y < b.y + b.h; y += 116) { c.beginPath(); c.moveTo(b.x - 14, y); c.lineTo(b.x + b.w + 14, y); c.stroke(); }
    },
    factory: function (c, S) {
      const b = S.a.bounds;
      c.fillStyle = '#7D858B'; c.fillRect(0, 0, 1600, 810); c.fillStyle = '#A2A8AC'; c.fillRect(b.x, b.y, b.w, b.h);
      dots(c, '#989EA3', 120, b.x + 6, b.y + 6, b.w - 12, b.h - 12, 4);
      S.a.conveyors.forEach(function (r) { box(c, r.x, r.y, r.w, r.h, 8, '#2B3242', INK, 3); });
      const p = S.a.obst[0]; ell(c, p.ex, p.ey, p.rx + 9, p.ry + 7, '#DDE1E4', INK, 3); ell(c, p.ex, p.ey, p.rx, p.ry, '#262C38');
      c.setLineDash([26, 16]); line(c, [800, b.y, 800, b.y + b.h], '#F7B92B', 6); line(c, [b.x, 435, b.x + b.w, 435], '#F7B92B', 6); c.setLineDash([]);
      [[395, 170, 130, 56, '#E4E8EA'], [400, 545, 120, 70, '#2B3242']].forEach(function (t) {
        c.beginPath(); c.moveTo(t[0] + 22, t[1] + t[3]); c.lineTo(t[0] + 22, t[1] + 10); c.arc(t[0] + t[2] / 2, t[1] + 10, t[2] / 2 - 22, Math.PI, 0); c.lineTo(t[0] + t[2] - 22, t[1] + t[3]);
        c.lineCap = 'butt'; c.strokeStyle = INK; c.lineWidth = 48; c.stroke(); c.strokeStyle = t[4]; c.lineWidth = 41; c.stroke();
      });
      [[20, 200], [20, 560], [1450, 200], [1450, 560]].forEach(function (q) { box(c, q[0], q[1], 130, 150, 10, '#F7B92B', INK, 4); ell(c, q[0] + 65, q[1] + 75, 38, 38, '#DDE1E4', INK, 4); });
    },
    bomb: function (c, S) {
      const b = S.a.bounds;
      c.fillStyle = '#191617'; c.fillRect(0, 0, 1600, 810); c.fillStyle = '#3B3536'; c.fillRect(b.x, b.y, b.w, b.h); dots(c, '#443D3E', 90, b.x, b.y, b.w, b.h, 6);
      c.setLineDash([54, 34]); c.lineCap = 'butt'; c.strokeStyle = '#F7C52B'; c.lineWidth = 14; c.strokeRect(b.x - 8, b.y - 8, b.w + 16, b.h + 16); c.setLineDash([]);
    },
    prison: function (c) {
      c.fillStyle = '#4D5670'; c.fillRect(0, 0, 1600, 810); c.fillStyle = '#333B4E'; c.fillRect(0, 0, 1600, 215); c.fillStyle = '#262D3D'; c.fillRect(0, 203, 1600, 14);
      dots(c, '#465069', 110, 0, 225, 1600, 585, 6);
      for (let i = 0; i < 8; i++) { if (i === 3 || i === 4) continue; box(c, 70 + i * 200, 60, 60, 84, 6, '#59627C', INK, 3); }
      box(c, 690, 24, 220, 192, 100, '#F2C766', INK, 4); c.fillStyle = '#F2C766'; c.fillRect(692, 120, 216, 94); for (let x = 715; x < 900; x += 34) line(c, [x, 60, x, 212], INK, 9);
    },
    theatre: function (c) {
      c.fillStyle = '#5C0C16'; c.fillRect(0, 0, 1600, 810);
      for (let x = 0; x < 1600; x += 64) { c.fillStyle = '#A81F29'; c.fillRect(x, 0, 64, 330); c.fillStyle = '#861620'; c.beginPath(); c.moveTo(x + 40, 0); c.quadraticCurveTo(x + 58, 160, x + 40, 330); c.lineTo(x + 54, 330); c.quadraticCurveTo(x + 72, 160, x + 54, 0); c.fill(); }
      planks(c, 90, 320, 1420, 440, '#92633F', '#7B4F30', 48); c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(90, 320, 1420, 440);
      c.fillStyle = '#3F0810'; c.fillRect(0, 762, 1600, 48); for (let i = 0; i < 9; i++) ell(c, 120 + i * 170, 790, 26, 14, '#F2C766', INK, 3);
    },
    club: function (c) {
      c.fillStyle = '#0E1A1D'; c.fillRect(0, 0, 1600, 810); c.fillStyle = '#17484B'; c.fillRect(45, 222, 1510, 575);
      c.strokeStyle = '#1F5C5F'; c.lineWidth = 3; for (let x = 45; x < 1560; x += 108) { c.beginPath(); c.moveTo(x, 222); c.lineTo(x, 797); c.stroke(); } for (let y = 222; y < 800; y += 82) { c.beginPath(); c.moveTo(45, y); c.lineTo(1555, y); c.stroke(); }
      dots(c, 'rgba(160,230,230,.3)', 60, 50, 226, 1500, 560, 4);
    },
    meadow: function (c) {
      c.fillStyle = '#68A94C'; c.fillRect(0, 0, 1600, 810); c.fillStyle = '#7FC35A'; c.fillRect(0, 165, 1600, 645);
      for (let i = 0; i < 16; i += 2) { c.fillStyle = '#7ABD56'; c.fillRect(i * 100, 165, 100, 645); }
      dots(c, '#F7DD4B', 34, 110, 200, 1380, 570, 5); dots(c, '#fff', 20, 130, 220, 1340, 540, 4);
      [[420, 66], [1180, 80]].forEach(function (p) { ell(c, p[0], p[1], 66, 34, '#fff', INK, 3); ell(c, p[0] - 20, p[1] - 6, 16, 11, INK); ell(c, p[0] + 16, p[1] + 9, 13, 9, INK); ell(c, p[0] + 66, p[1] - 22, 21, 19, '#fff', INK, 3); ell(c, p[0] + 72, p[1] - 24, 3, 3, INK); ell(c, p[0] + 78, p[1] - 12, 9, 6, '#F0A8A8'); });
      box(c, 720, 50, 150, 74, 4, '#fff', INK, 2); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) { c.fillStyle = '#E5383B'; c.fillRect(722 + i * 29, 52 + j * 23.5, 29, 23.5); }
      ell(c, 770, 84, 20, 12, '#C98B4A', INK, 2); ell(c, 822, 90, 12, 12, '#D92F35', INK, 2);
      character(tr(c, 668, 128, 1.3), 'me', '#A87850', 0, 1, 0); c.restore(); character(tr(c, 922, 128, 1.3), 'me', '#8FA8C8', 0, 3, 0); c.restore();
      line(c, [0, 142, 1600, 142], '#EFE3CB', 7); line(c, [0, 168, 1600, 168], '#EFE3CB', 7); for (let x = 40; x < 1600; x += 190) box(c, x, 122, 20, 64, 4, '#6E4527', INK, 2);
      for (let i = 0; i < 5; i++) { ell(c, 22, 260 + i * 130, 72, 62, '#3E7A32', INK, 3); ell(c, 1578, 260 + i * 130, 72, 62, '#3E7A32', INK, 3); }
    },
    space: function (c, S) {
      const e = S.a.ellipse, k = S.a.obst[0];
      c.fillStyle = '#12133B'; c.fillRect(0, 0, 1600, 810); dots(c, '#fff', 90, 0, 0, 1600, 810, 2);
      ell(c, e.ex, e.ey + 14, e.rx + 78, e.ry + 58, '#7E1D28'); ell(c, e.ex, e.ey, e.rx + 78, e.ry + 54, '#BE2D3C', INK, 4); ell(c, e.ex, e.ey, e.rx + 34, e.ry + 22, '#23264A', INK, 3); ell(c, e.ex, e.ey, e.rx + 6, e.ry + 4, '#6B7082');
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + 0.26; line(c, [e.ex + Math.cos(a) * 190, e.ey + Math.sin(a) * 100, e.ex + Math.cos(a) * e.rx, e.ey + Math.sin(a) * e.ry], '#5B6072', 4); }
      for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + 0.3; ell(c, e.ex + Math.cos(a) * (e.rx + 56), e.ey + Math.sin(a) * (e.ry + 38), 11, 9, '#FFE9B0', INK, 2); }
      ell(c, k.ex, k.ey + 10, k.rx + 4, k.ry + 2, '#23283A'); ell(c, k.ex, k.ey - 12, k.rx, k.ry, '#3B4157', INK, 3); ell(c, k.ex, k.ey - 26, 92, 42, '#9FA6BC', INK, 3);
      ['#E5383B', '#F7B92B', '#2FA84F', '#2F5FE0'].forEach(function (col, i) { ell(c, k.ex - 54 + i * 36, k.ey - 26, 9, 7, col, INK, 2); });
    }
  };
  function tr(c, x, y, k) { c.save(); c.translate(x, y); c.scale(k, k); return c; }
  function door(c, r, label) { box(c, r.x, r.y, r.w, r.h + 40, 8, '#2FA84F', INK, 4); text(c, label, r.x + r.w / 2, r.y + r.h / 2 + 4, 46, '#fff'); }

  function tree(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    ell(c, 0, 6, 80, 14, 'rgba(0,0,0,.25)'); c.fillStyle = '#7A4E2B'; c.fillRect(-30, -70, 60, 72); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(-30, -70, 60, 72);
    ell(c, 0, -145, 128, 112, '#4B9E3D', INK, 4); ell(c, -40, -175, 34, 24, '#62B552');
    [[-60, -120], [30, -190], [55, -120], [-12, -95], [-20, -165]].forEach(function (p) { ell(c, p[0], p[1], 12, 12, '#E5383B', INK, 2); });
    ell(c, -26, 4, 9, 9, INK); ell(c, 26, 4, 9, 9, INK); c.restore();
  }
  function bush(c, x, y) {
    c.save(); c.translate(x, y); c.beginPath(); c.moveTo(-128, 4); c.quadraticCurveTo(-146, -52, -96, -60); c.quadraticCurveTo(-78, -108, -28, -90); c.quadraticCurveTo(12, -120, 48, -88); c.quadraticCurveTo(100, -98, 104, -54); c.quadraticCurveTo(144, -40, 126, 4); c.closePath();
    c.fillStyle = '#3F8F3A'; c.fill(); c.strokeStyle = '#1D4A20'; c.lineWidth = 4; c.stroke();
    line(c, [-70, -36, -56, -48, -42, -36], '#2E7030', 4); line(c, [10, -52, 24, -64, 38, -52], '#2E7030', 4); line(c, [60, -26, 74, -38, 88, -26], '#2E7030', 4); c.restore();
  }

  root.Art = { INK: INK, rr: rr, box: box, ell: ell, line: line, text: text, character: character, sprite: sprite, icon: icon, eyes: eyes, star: star, BG: BG, tree: tree, bush: bush };
})(this);
