// All the drawings: Pip the chick, colours, numbers, the body, the sky, and the paper-cut countryside behind it all.
import { byId } from "./words.js?v=1227130050";
const INK = "#3A2350";
const svg = (vb, inner, cls = "") => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" class="${cls}" aria-hidden="true">${inner}</svg>`;
const face = (x, y, k = 1, c = INK, glint = "#fff") => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="-34" cy="0" rx="11" ry="15" fill="${c}"/><ellipse cx="34" cy="0" rx="11" ry="15" fill="${c}"/><circle cx="-30" cy="-6" r="4.5" fill="${glint}"/><circle cx="38" cy="-6" r="4.5" fill="${glint}"/><path d="M-20 26Q0 48 20 26" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/></g>`;

export const pip = () => svg("0 0 400 420", `
  <ellipse cx="200" cy="396" rx="112" ry="16" fill="${INK}" opacity=".16"/>
  <g class="p-all">
    <path d="M160 372v18m-20 6 20-12 20 12M240 372v18m-20 6 20-12 20 12" stroke="#E8702A" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M196 60C176 20 204 6 210 34 224 4 256 18 226 58Z" fill="#F2583E"/>
    <path d="M200 48C300 48 352 128 352 222 352 318 286 378 200 378 114 378 48 318 48 222 48 128 100 48 200 48Z" fill="#FFC72E"/>
    <path d="M200 190C262 190 296 236 296 288 296 346 250 378 200 378 150 378 104 346 104 288 104 236 138 190 200 190Z" fill="#FFE59A"/>
    <g class="p-wl"><path d="M62 206C10 226 4 290 30 318 66 316 92 282 92 236Z" fill="#F5A81C"/></g>
    <g class="p-wr"><path d="M338 206C390 226 396 290 370 318 334 316 308 282 308 236Z" fill="#F5A81C"/></g>
    <g class="p-eyes"><ellipse cx="144" cy="158" rx="21" ry="27" fill="${INK}"/><ellipse cx="256" cy="158" rx="21" ry="27" fill="${INK}"/><circle cx="151" cy="147" r="8" fill="#fff"/><circle cx="263" cy="147" r="8" fill="#fff"/></g>
    <circle cx="106" cy="204" r="19" fill="#FF9B7A"/><circle cx="294" cy="204" r="19" fill="#FF9B7A"/>
    <g class="p-low"><path d="M170 206Q200 246 230 206Z" fill="#C94B1C"/></g><path d="M162 206Q200 160 238 206 200 222 162 206Z" fill="#F07A2C"/>
  </g>`, "pip");
export const pipHead = () => svg("40 0 320 320", `<path d="M196 60C176 20 204 6 210 34 224 4 256 18 226 58Z" fill="#F2583E"/><circle cx="200" cy="190" r="140" fill="#FFC72E"/><ellipse cx="146" cy="168" rx="20" ry="26" fill="${INK}"/><ellipse cx="254" cy="168" rx="20" ry="26" fill="${INK}"/><circle cx="153" cy="158" r="8" fill="#fff"/><circle cx="261" cy="158" r="8" fill="#fff"/><path d="M170 214Q200 252 230 214Z" fill="#C94B1C"/><path d="M162 214Q200 170 238 214 200 230 162 214Z" fill="#F07A2C"/>`);

const BG = { colours: "#FFF3D6", numbers: "#D5F0FA", body: "#E4F5DC", outside: "#BDE8F7" };
const plate = (bg, inner) => svg("0 0 1000 800", `<rect width="1000" height="800" fill="${bg}"/>${inner}`);

const DARK = ["blue", "purple", "brown", "green", "red"];
const colour = (x) => plate(BG.colours, `<path d="M500 84C640 60 700 150 784 210 890 286 906 420 836 520 780 600 770 706 630 716 540 722 470 690 380 712 250 740 150 660 146 540 143 450 90 390 130 290 170 190 260 200 330 146 380 108 430 96 500 84Z" fill="${x.hex}"/><path d="M250 300C270 240 330 214 380 206" stroke="#fff" stroke-width="26" stroke-linecap="round" fill="none" opacity=".55"/><circle cx="868" cy="170" r="42" fill="${x.hex}"/><circle cx="140" cy="140" r="28" fill="${x.hex}"/><circle cx="890" cy="650" r="30" fill="${x.hex}"/>${DARK.includes(x.id) ? face(500, 400, 2.3, "#fff", INK) : face(500, 400, 2.3)}`);

const duckling = (x, y, k) => `<g class="cnt" style="transform-origin:${x}px ${y}px"><g transform="translate(${x} ${y}) scale(${k})"><path d="M-70 10C-96-6-100-30-96-44-74-34-54-30-30-34-34-62-20-96 16-96 50-96 68-70 62-42 58-24 74-6 74 22 74 62 34 80-8 80-52 80-78 50-70 10Z" fill="#FFC72E"/><path d="M58-62 94-50 60-38Z" fill="#F07A2C"/><circle cx="26" cy="-62" r="9" fill="${INK}"/><path d="M-34 12C-10-4 24 4 30 24 14 50-26 48-34 12Z" fill="#F5A81C"/></g></g>`;
const SPOTS = { 1: [[640, 440, 2.5]], 2: [[570, 320, 1.6], [760, 560, 1.6]], 3: [[570, 250, 1.35], [790, 420, 1.35], [570, 600, 1.35]], 4: [[540, 270, 1.25], [800, 270, 1.25], [540, 560, 1.25], [800, 560, 1.25]], 5: [[530, 210, 1.1], [810, 210, 1.1], [670, 400, 1.1], [530, 610, 1.1], [810, 610, 1.1]] };
const NC = ["", "#E8362F", "#2C7BE5", "#3FA845", "#8A4FCF", "#F2692B"];
const number = (x) => plate(BG.numbers, `<text x="215" y="575" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="520" fill="${NC[x.n]}">${x.n}</text>${SPOTS[x.n].map((p) => duckling(...p)).join("")}`);

// One friendly child, cropped to the part being named; that part is drawn last, inside .hot, so it can wiggle.
const SK = "#E9AE7C", SD = "#CF8D58", HAIR = "#2E1B2C";
const head = `<path d="M250 420C230 200 340 80 500 80S770 200 750 420Z" fill="${HAIR}"/><path d="M280 400C280 220 370 160 500 160S720 220 720 400C720 580 620 680 500 680S280 580 280 400Z" fill="${SK}"/><path d="M286 350C300 200 400 130 520 140 640 146 710 230 716 350 640 330 600 290 580 236 520 310 400 350 286 350Z" fill="${HAIR}"/><circle cx="350" cy="500" r="40" fill="#F08A6B" opacity=".55"/><circle cx="650" cy="500" r="40" fill="#F08A6B" opacity=".55"/>`;
const P = {
  ears: `<path d="M286 380C230 330 170 370 186 440 198 500 250 520 296 490Z" fill="${SK}"/><path d="M262 408C236 392 214 412 222 442 228 466 250 474 268 464" fill="none" stroke="${SD}" stroke-width="12" stroke-linecap="round"/><path d="M714 380C770 330 830 370 814 440 802 500 750 520 704 490Z" fill="${SK}"/><path d="M738 408C764 392 786 412 778 442 772 466 750 474 732 464" fill="none" stroke="${SD}" stroke-width="12" stroke-linecap="round"/>`,
  eyes: `<ellipse cx="410" cy="410" rx="46" ry="50" fill="#fff"/><ellipse cx="590" cy="410" rx="46" ry="50" fill="#fff"/><circle cx="414" cy="414" r="30" fill="${HAIR}"/><circle cx="586" cy="414" r="30" fill="${HAIR}"/><circle cx="424" cy="402" r="10" fill="#fff"/><circle cx="596" cy="402" r="10" fill="#fff"/>`,
  nose: `<path d="M470 500C456 470 486 440 500 440S544 470 530 500C520 520 480 520 470 500Z" fill="${SD}"/>`,
  mouth: `<path d="M410 556Q500 584 590 556 576 646 500 646T410 556Z" fill="#8E2F3C"/><path d="M430 564Q500 584 570 564 566 584 500 588 434 584 430 564Z" fill="#fff"/><path d="M450 628Q500 596 550 628 530 646 500 646T450 628Z" fill="#F0808A"/>`,
};
const HANDP = `<path d="M-60 170C-110 120-150 60-160 20-164-6-130-14-114 12L-84 54-92-110C-92-146-46-146-42-112L-34-10-24-150C-20-184 26-184 28-150L30-10 48-128C54-160 98-154 94-120L82 6 104-58C116-86 152-74 146-44 134 30 120 110 76 170Z" fill="${SK}" stroke="${SD}" stroke-width="8" stroke-linejoin="round"/><path d="M-50 90Q10 60 66 96" fill="none" stroke="${SD}" stroke-width="8" stroke-linecap="round"/>`;
const FOOT = `<path d="M-70-220H60C64-110 70-40 90 40 120 120 80 176 0 176S-104 130-90 50C-80-20-74-120-70-220Z" fill="${SK}" stroke="${SD}" stroke-width="8"/><g fill="#F9D3B0" stroke="${SD}" stroke-width="6"><circle cx="-66" cy="140" r="34"/><circle cx="-14" cy="162" r="26"/><circle cx="28" cy="160" r="22"/><circle cx="62" cy="144" r="19"/><circle cx="88" cy="120" r="16"/></g>`;
function body(id) {
  if (id === "hands") return plate(BG.body, `<path d="M200 800V600H360V800ZM640 800V600H800V800Z" fill="#E8574A"/><g class="hot"><g transform="translate(280 430) scale(1.35)">${HANDP}</g><g transform="translate(720 430) scale(-1.35 1.35)">${HANDP}</g></g>`);
  if (id === "feet") return plate(BG.body, `<g class="hot"><g transform="translate(340 480) scale(-1.4 1.4)">${FOOT}</g><g transform="translate(660 480) scale(1.4)">${FOOT}</g></g><path d="M200 0H470V230H200ZM530 0H800V230H530Z" fill="#3C7CC9"/>`);
  const z = { eyes: "translate(-500 -330) scale(2)", nose: "translate(-750 -720) scale(2.5)", mouth: "translate(-625 -940) scale(2.25)", ears: "translate(-175 -115) scale(1.35)" }[id];
  const rest = ["ears", "eyes", "nose", "mouth"].filter((k) => k !== id).map((k) => P[k]);
  return plate(BG.body, `<g transform="${z}">${id === "ears" ? "" : P.ears}${id === "ears" ? `<g class="hot">${P.ears}</g>` : ""}${head}${["eyes", "nose", "mouth"].filter((k) => k !== id).map((k) => P[k]).join("")}${id === "ears" ? "" : `<g class="hot">${P[id]}</g>`}</g>`);
}

const STAR = "M500 110 596 306 812 336 656 488 692 704 500 602 308 704 344 488 188 336 404 306Z";
const outside = {
  sun: () => plate("#BDE8F7", `<g class="hot"><g fill="#FFB31A">${Array.from({ length: 12 }, (_, i) => `<path d="M462 190 500 66 538 190Z" transform="rotate(${i * 30} 500 400)"/>`).join("")}</g><circle cx="500" cy="400" r="205" fill="#FFD23C"/></g>${face(500, 385, 2)}`),
  moon: () => plate("#27306B", `<g fill="#FFE9A8"><circle cx="160" cy="180" r="9"/><circle cx="820" cy="150" r="11"/><circle cx="880" cy="520" r="8"/><circle cx="140" cy="600" r="10"/><circle cx="700" cy="700" r="7"/><circle cx="300" cy="90" r="7"/></g><g class="hot"><path d="M590 120C400 110 260 240 260 410S410 700 590 690C480 630 420 530 420 405S480 180 590 120Z" fill="#FFE28A"/><path d="M328 398q22 20 44 0" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="M356 470q24 22 52 8" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/></g>`),
  rain: () => plate("#A9CFE3", `<g class="hot" fill="#2C7BE5">${[[270, 520], [410, 600], [550, 520], [690, 600], [340, 700], [620, 710], [780, 500]].map(([x, y]) => `<path d="M${x} ${y - 52}C${x + 34} ${y} ${x + 30} ${y + 36} ${x} ${y + 36}S${x - 34} ${y} ${x} ${y - 52}Z"/>`).join("")}</g><path d="M260 420C150 420 130 270 250 256 260 130 430 90 500 190 590 120 740 170 730 280 850 280 860 420 750 420Z" fill="#fff"/>${face(490, 300, 1.5)}`),
  star: () => plate("#27306B", `<g fill="#FFE9A8"><circle cx="160" cy="160" r="10"/><circle cx="850" cy="190" r="9"/><circle cx="880" cy="620" r="11"/><circle cx="130" cy="560" r="8"/></g><g class="hot"><path d="${STAR}" fill="#FFD23C" stroke="#FFD23C" stroke-width="60" stroke-linejoin="round"/></g>${face(500, 410, 1.8)}`),
};

// The picture for a word: a drawing, or a photo at TV or phone size.
export function picture(id, small = false) {
  const x = byId[id];
  if (!x.art) return `<img src="i/${id}${small ? "-s" : ""}.webp?v=${globalThis.LW_V || 0}" alt="${x.label}" draggable="false">`;
  if (x.cat === "colours") return colour(x);
  if (x.cat === "numbers") return number(x);
  if (x.cat === "body") return body(id);
  return outside[id]();
}

export const cloud = () => svg("0 0 420 180", `<path d="M70 160C-6 160-4 74 66 72 70 6 168-14 206 48 250 6 330 32 330 94 412 90 426 160 356 160Z" fill="#fff"/>`);
export const scene = () => svg("0 0 1920 1080", `
  <rect class="sky" width="1920" height="1080"/>
  <g class="stars" fill="#FFE9A8">${[[180, 120], [420, 60], [660, 170], [980, 80], [1240, 190], [1500, 70], [1760, 160], [1640, 300], [300, 300], [1100, 320]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${5 + i % 3 * 2}"/>`).join("")}</g>
  <circle class="disc" cx="1700" cy="190" r="104"/>
  <path class="h1" d="M0 760C260 600 520 640 760 740S1320 620 1560 660 1840 740 1920 700V1080H0Z"/>
  <path class="h2" d="M0 900C300 790 620 830 960 890S1600 800 1920 870V1080H0Z"/>
  <path class="h3" d="M0 1010C400 940 800 960 1140 1000S1700 960 1920 990V1080H0Z"/>
  <g class="trees"><path d="M1722 760v-90" stroke="#8B5630" stroke-width="22" stroke-linecap="round"/><circle cx="1722" cy="622" r="78" fill="#4E9E57"/><path d="M1846 800v-70" stroke="#8B5630" stroke-width="18" stroke-linecap="round"/><circle cx="1846" cy="690" r="56" fill="#63B266"/></g>
  <g fill="#fff">${[[640, 1024], [980, 1040], [1320, 1036], [1560, 1050]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/><circle cx="${x + 15}" cy="${y}" r="9"/><circle cx="${x + 7}" cy="${y - 13}" r="9"/><circle cx="${x + 7}" cy="${y + 13}" r="9"/><circle cx="${x + 7}" cy="${y}" r="7" fill="#FFC72E"/>`).join("")}</g>`);
