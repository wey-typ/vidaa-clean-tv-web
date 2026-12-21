// A small QR code encoder: byte mode, error correction level L, versions 1-6 (up to 134 bytes).
// Returns a square array of rows of booleans (true = dark), without the quiet zone.

const SPEC = { // version: [total codewords, ec codewords per block, blocks, alignment position]
  1: [26, 7, 1, 0], 2: [44, 10, 1, 18], 3: [70, 15, 1, 22], 4: [100, 20, 1, 26], 5: [134, 26, 1, 30], 6: [172, 18, 2, 34],
};

const EXP = new Array(512), LOG = new Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function rsRemainder(data, degree) {
  let gen = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) { next[j] ^= gen[j]; next[j + 1] ^= mul(gen[j], EXP[i]); }
    gen = next;
  }
  const rem = new Array(degree).fill(0);
  for (const b of data) {
    const f = b ^ rem.shift();
    rem.push(0);
    for (let i = 0; i < degree; i++) rem[i] ^= mul(gen[i + 1], f);
  }
  return rem;
}

function utf8(text) {
  return Array.from(unescape(encodeURIComponent(text)), (c) => c.charCodeAt(0));
}

export function qrMatrix(text, forceMask = null) {
  const bytes = utf8(text);
  let ver = 1;
  for (; ver <= 6; ver++) {
    const [total, ec, blocks] = SPEC[ver];
    if (bytes.length + 2 <= total - ec * blocks) break;
  }
  if (ver > 6) throw new Error("text too long for QR");
  const [total, ecLen, blocks, align] = SPEC[ver];
  const dataLen = total - ecLen * blocks;

  // Bit stream: mode 0100, 8-bit length, bytes, terminator, pad.
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, 8); for (const b of bytes) put(b, 8);
  put(0, Math.min(4, dataLen * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let p = 0; data.length < dataLen; p++) data.push(p % 2 ? 0x11 : 0xec);

  // Split into blocks, add error correction, interleave.
  const per = dataLen / blocks, dBlocks = [], eBlocks = [];
  for (let b = 0; b < blocks; b++) { const d = data.slice(b * per, (b + 1) * per); dBlocks.push(d); eBlocks.push(rsRemainder(d, ecLen)); }
  const code = [];
  for (let i = 0; i < per; i++) for (const d of dBlocks) code.push(d[i]);
  for (let i = 0; i < ecLen; i++) for (const e of eBlocks) code.push(e[i]);

  const size = ver * 4 + 17;
  const m = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (r, c, v) => { m[r][c] = v; fixed[r][c] = true; };

  const finder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const rr = r0 + r, cc = c0 + c;
      if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      set(rr, cc, ring !== 2 && ring !== 4);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  if (align) {
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(align + r, align + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  }
  // Reserve the format areas and the dark module.
  for (let i = 0; i < 9; i++) { fixed[8][i] = true; fixed[i][8] = true; }
  for (let i = 0; i < 8; i++) { fixed[8][size - 1 - i] = true; fixed[size - 1 - i][8] = true; }
  set(size - 8, 8, true);

  // Place the codewords in the zigzag order.
  const allBits = [];
  for (const b of code) for (let i = 7; i >= 0; i--) allBits.push((b >>> i) & 1);
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!fixed[r][c]) { m[r][c] = k < allBits.length ? allBits[k] === 1 : false; k++; }
      }
    }
  }

  const MASKS = [
    (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  const withMask = (mask) => {
    const out = m.map((row) => row.slice());
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (!fixed[r][c] && MASKS[mask](r, c)) out[r][c] = !out[r][c];
    // Format bits: level L (01) + mask, BCH(15,5), xor 0x5412.
    const fdata = (1 << 3) | mask;
    let rem = fdata;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((fdata << 10) | rem) ^ 0x5412;
    const bit = (i) => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) out[i][8] = bit(i);
    out[7][8] = bit(6); out[8][8] = bit(7); out[8][7] = bit(8);
    for (let i = 9; i < 15; i++) out[8][14 - i] = bit(i);
    for (let i = 0; i < 8; i++) out[8][size - 1 - i] = bit(i);
    for (let i = 8; i < 15; i++) out[size - 15 + i][8] = bit(i);
    out[size - 8][8] = true;
    return out;
  };

  if (forceMask !== null) return withMask(forceMask);
  let best = null, bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const q = withMask(mask), s = penalty(q);
    if (s < bestScore) { bestScore = s; best = q; }
  }
  return best;
}

function penalty(q) {
  const n = q.length;
  let s = 0, dark = 0;
  const lineRuns = (get) => {
    for (let a = 0; a < n; a++) {
      let run = 1;
      for (let b = 1; b <= n; b++) {
        if (b < n && get(a, b) === get(a, b - 1)) run++;
        else { if (run >= 5) s += run - 2; run = 1; }
      }
    }
  };
  lineRuns((a, b) => q[a][b]); lineRuns((a, b) => q[b][a]);
  for (let r = 0; r + 1 < n; r++) for (let c = 0; c + 1 < n; c++) {
    const v = q[r][c];
    if (v === q[r][c + 1] && v === q[r + 1][c] && v === q[r + 1][c + 1]) s += 3;
  }
  const pat = [true, false, true, true, true, false, true];
  for (let a = 0; a < n; a++) for (let b = 0; b + 7 <= n; b++) {
    let h = true, v = true;
    for (let k = 0; k < 7; k++) { if (q[a][b + k] !== pat[k]) h = false; if (q[b + k][a] !== pat[k]) v = false; }
    if (h) s += 40; if (v) s += 40;
  }
  for (const row of q) for (const x of row) if (x) dark++;
  s += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  return s;
}

// An SVG string with a 4-module quiet zone, for putting straight into the page.
export function qrSvg(text, px = 360) {
  const q = qrMatrix(text), n = q.length + 8;
  let d = "";
  q.forEach((row, r) => row.forEach((on, c) => { if (on) d += `M${c + 4} ${r + 4}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${px}" height="${px}" shape-rendering="crispEdges">` +
    `<rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
