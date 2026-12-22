// Extracts the real character art from the provided sheets and cuts out backgrounds.
// Output: public/game-assets/art/raw/<name>.png  (RGBA, trimmed)  +  scratch contact sheets for review.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC = path.join(process.cwd(), 'public', 'assets');
const OUT = path.join(process.cwd(), 'public', 'game-assets', 'art', 'raw');
fs.mkdirSync(OUT, { recursive: true });

const F = {
  m1: 'Colorful Chibi Health Game Asset Sheet.png',
  fb: 'WhatsApp Image 2026-12-21 at 11.57.51 AM (1).jpeg',
  fa: 'WhatsApp Image 2026-12-21 at 11.57.54 AM.jpeg',
};

// [name, sheet, cx, top, bottom, halfWidth]
const J = [];
const add = (name, sheet, cx, top, bottom, hw) => J.push({ name, sheet, cx, top, bottom, hw });

// ---- MALE (m1)
const mHairNames = ['messy', 'spiky', 'curly', 'sidepart', 'bowl', 'ponytail', 'wavy', 'shortcrop'];
const mHairPos = [
  [375, 48, 172], [510, 48, 172], [643, 48, 172], [775, 48, 172], [906, 48, 172],
  [380, 205, 332], [517, 205, 332], [646, 205, 332],
];
mHairNames.forEach((n, i) => add(`male/hair-${n}`, 'm1', mHairPos[i][0], mHairPos[i][1], mHairPos[i][2], 62));
const mExpr = [
  ['happy', 340, 413, 505], ['excited', 430, 413, 505], ['surprised', 789, 413, 505], ['sad', 603, 413, 505],
  ['angry', 691, 413, 505], ['tired', 519, 533, 625], ['wink', 431, 533, 625], ['worried', 606, 533, 625],
];
mExpr.forEach(([n, x, t, b]) => add(`male/expr-${n}`, 'm1', x, t, b, 46));
const mOut = [
  ['casual', 1076, 40, 212], ['sports', 1203, 40, 212], ['hoodie', 1325, 40, 212], ['school', 1450, 40, 212],
  ['adventure', 1085, 238, 398], ['winter', 1203, 238, 398],
];
mOut.forEach(([n, x, t, b]) => add(`male/outfit-${n}`, 'm1', x, t, b, 64));
const mPose = [
  ['walking', 252, 672, 872, 62], ['running', 430, 672, 872, 92], ['jumping', 597, 672, 872, 76], ['stretching', 728, 672, 872, 66],
];
mPose.forEach(([n, x, t, b, hw]) => add(`male/pose-${n}`, 'm1', x, t, b, hw));
[['healthy', 900], ['medium', 1030], ['obesity', 1172]].forEach(([n, x]) => add(`male/body-${n}`, 'm1', x, 705, 915, 80));

// ---- FEMALE
const fHairNames = ['clipbob', 'ponytail', 'long', 'buns', 'braids', 'headband', 'bowpony', 'wavybob'];
const fHairPos = [[355,45,200],[508,45,200],[665,45,200],[830,45,200],[985,45,200],[1130,45,200],[1285,45,200],[1440,45,200]];
fHairNames.forEach((n, i) => add(`female/hair-${n}`, 'fa', fHairPos[i][0], fHairPos[i][1], fHairPos[i][2], 80));
const fExprPos = [
  [1197, 60, 185], [1330, 60, 185], [1458, 60, 185],
  [1197, 198, 322], [1330, 198, 322], [1458, 198, 322],
  [1197, 335, 458], [1330, 335, 458], [1458, 335, 458],
];
fExprPos.forEach(([x, t, b], i) => add(`female/exprraw-${i}`, 'fb', x, t, b, 68));
[372, 510, 655, 795, 930, 1075].forEach((x, i) => add(`female/outraw-${i}`, 'fa', x, 250, 565, 76));
const fPose = [
  ['walking', 'fa', 480, 598, 805, 66], ['running', 'fa', 305, 598, 805, 80], ['jumping', 'fa', 1420, 800, 1008, 76], ['stretching', 'fa', 990, 598, 805, 66],
];
fPose.forEach(([n, s, x, t, b, hw]) => add(`female/pose-${n}`, s, x, t, b, hw));
[['healthy', 1210], ['medium', 1325], ['obesity', 1445]].forEach(([n, x]) => add(`female/body-${n}`, 'fb', x, 745, 1008, 66));

// ---- background removal: flood from borders through near-white / pale-blue pixels
function cutout(data, w, h) {
  const isBg = (i) => {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    return Math.min(r, g, b) > 186 && Math.max(r, g, b) - Math.min(r, g, b) < 75;
  };
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const k = y * w + x;
    if (seen[k]) return;
    if (!isBg(k * 4)) return;
    seen[k] = 1;
    stack.push(k);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const k = stack.pop();
    const x = k % w, y = (k / w) | 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }
  const out = Buffer.from(data);
  for (let k = 0; k < w * h; k++) out[k * 4 + 3] = seen[k] ? 0 : 255;
  // soften: pixels touching background get half alpha
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x;
    if (!seen[k] && (seen[k - 1] || seen[k + 1] || seen[k - w] || seen[k + w])) out[k * 4 + 3] = 150;
  }
  return out;
}

function keepMain(rgba, w, h) {
  const lab = new Int32Array(w * h).fill(-1);
  const areas = [];
  const st = [];
  for (let s = 0; s < w * h; s++) {
    if (lab[s] !== -1 || rgba[s * 4 + 3] === 0) continue;
    const id = areas.length;
    let n = 0;
    st.push(s); lab[s] = id;
    while (st.length) {
      const k = st.pop(); n++;
      const x = k % w, y = (k / w) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (lab[q] === -1 && rgba[q * 4 + 3] !== 0) { lab[q] = id; st.push(q); }
      }
    }
    areas.push(n);
  }
  const max = Math.max(...areas, 1);
  // keep the main figure; drop small stray fragments (labels, sparkles) unless big
  for (let k = 0; k < w * h; k++) if (lab[k] >= 0 && areas[lab[k]] < max * 0.12) rgba[k * 4 + 3] = 0;
  return rgba;
}

const only = process.argv[2];
for (const j of J) {
  if (only && !j.name.startsWith(only)) continue;
  const file = path.join(SRC, F[j.sheet]);
  const left = Math.max(0, j.cx - j.hw);
  const width = Math.min(1536 - left, j.hw * 2);
  const { data, info } = await sharp(file).extract({ left, top: j.top, width, height: j.bottom - j.top }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = keepMain(cutout(data, info.width, info.height), info.width, info.height);
  const dest = path.join(OUT, j.name + '.png');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 1 }).png().toFile(dest);
}
console.log('extracted', J.length);



