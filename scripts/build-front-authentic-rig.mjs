import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const CHAR_DIR = path.join(ROOT, 'public', 'game-assets', 'characters');
const RIG_DIR = path.join(ROOT, 'public', 'game-assets', 'rig');
const SCRATCH_DIR = 'C:/Users/lauta/.gemini/antigravity/brain/34e66cc0-4d52-434a-a41a-21bf527f7efd/scratch';

fs.rmSync(RIG_DIR, { recursive: true, force: true });
fs.mkdirSync(RIG_DIR, { recursive: true });
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const CATALOG = {
  male: {
    hairs: ['messy', 'spiky', 'curly', 'side-part', 'bowl-cut', 'ponytail', 'wavy', 'short-crop'],
    backHairs: new Set(['ponytail']),
    exprs: ['happy', 'excited', 'proud', 'sad', 'angry', 'surprised', 'thinking', 'winking', 'tired'],
    outfits: ['casual', 'sports', 'hoodie', 'school-uniform', 'adventure', 'winter'],
    shoes: ['sneakers', 'sports-shoes', 'boots', 'sandals', 'high-tops', 'slip-ons'],
    pairShoes: new Set(['boots', 'sandals', 'slip-ons']),
    accessories: ['cap', 'headphones', 'backpack', 'water-bottle', 'glasses', 'wristband'],
  },
  female: {
    hairs: ['ponytail', 'bob', 'headband-long', 'space-buns', 'straight-long', 'short-wavy', 'braids', 'side-bow'],
    // Long hairs whose below-chin strands should tuck BEHIND shoulders (braids stay cute in front!)
    backHairs: new Set(['ponytail', 'headband-long', 'straight-long', 'side-bow']),
    exprs: ['happy', 'excited', 'winking', 'proud', 'surprised', 'sad', 'angry', 'confused', 'tired'],
    outfits: ['casual', 'yellow-hoodie', 'blue-sport', 'pink-dress', 'purple-hoodie', 'green-sport'],
    shoes: ['pink-sneakers', 'blue-sneakers', 'purple-high-tops', 'pink-sandals', 'black-flats', 'sport-shoes'],
    pairShoes: new Set(['pink-sneakers', 'blue-sneakers', 'purple-high-tops', 'pink-sandals', 'black-flats', 'sport-shoes']),
    accessories: ['headband', 'hair-bow', 'scrunchie', 'backpack', 'glasses', 'water-bottle'],
  },
};

async function loadPng(p) {
  const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function isSkinPixel(r, g, b, a) {
  if (a < 150) return false;
  return r >= 205 && g >= 145 && g <= 238 && b >= 114 && b <= 216 && r - b >= 20 && r >= g + 8;
}

function isBrownHairPixel(r, g, b, a) {
  if (a < 140) return false;
  return r >= 42 && r <= 158 && g >= 24 && g <= 112 && b >= 14 && b <= 96 && r > b + 9;
}

function sampleBilinear(img, fx, fy) {
  const { data, width, height } = img;
  if (fx < 0 || fy < 0 || fx >= width - 1 || fy >= height - 1) return [0, 0, 0, 0];
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const get = (x, y, c) => data[(y * width + x) * 4 + c];
  return [0, 1, 2, 3].map((c) => {
    const top = get(x0, y0, c) * (1 - tx) + get(x0 + 1, y0, c) * tx;
    const bot = get(x0, y0 + 1, c) * (1 - tx) + get(x0 + 1, y0 + 1, c) * tx;
    return top * (1 - ty) + bot * ty;
  });
}

// ===================== 1. EYE LANDMARK DETECTOR =====================

function detectEyeLandmarks(img, maxScanYRatio = 0.85) {
  const { data, width, height } = img;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const candidates = [];
  let sumR = 0, sumG = 0, sumB = 0, skinCnt = 0;

  const yEnd = Math.floor(height * maxScanYRatio);
  for (let y = Math.floor(height * 0.08); y < yEnd; y++) {
    for (let x = Math.floor(width * 0.16); x < Math.floor(width * 0.84); x++) {
      const idx = y * width + x;
      const i = idx * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (isSkinPixel(r, g, b, a)) {
        sumR += r; sumG += g; sumB += b; skinCnt++;
      }
      if (visited[idx] || a < 180) continue;
      if (r < 68 && g < 54 && b < 56) {
        let head = 0, tail = 0;
        visited[idx] = 1;
        queue[tail++] = idx;
        let sx = 0, sy = 0, area = 0;
        let minX = width, maxX = 0, minY = height, maxY = 0;
        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % width;
          const cy = (cur - cx) / width;
          sx += cx; sy += cy; area++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          for (const n of [cx > 0 ? cur - 1 : -1, cx < width - 1 ? cur + 1 : -1, cy > 0 ? cur - width : -1, cy < yEnd - 1 ? cur + width : -1]) {
            if (n >= 0 && !visited[n]) {
              const ni = n * 4;
              if (data[ni + 3] >= 180 && data[ni] < 72 && data[ni + 1] < 58 && data[ni + 2] < 60) {
                visited[n] = 1;
                queue[tail++] = n;
              }
            }
          }
        }
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (area >= 8 && area <= 380 && bw >= 3 && bw <= 32 && bh >= 3 && bh <= 32) {
          const meanX = sx / area;
          const meanY = sy / area;
          let cheekHits = 0;
          for (let dy = Math.round(bh * 0.55); dy <= Math.round(bh * 1.5) + 4; dy++) {
            const ty = Math.min(height - 1, Math.round(meanY + dy));
            const ti = (ty * width + Math.round(meanX)) * 4;
            if (isSkinPixel(data[ti], data[ti + 1], data[ti + 2], data[ti + 3])) cheekHits++;
          }
          if (cheekHits >= 2) candidates.push({ cx: meanX, cy: meanY, area });
        }
      }
    }
  }

  let bestPair = null;
  let bestScore = -1;
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const left = candidates[i].cx < candidates[j].cx ? candidates[i] : candidates[j];
      const right = candidates[i].cx < candidates[j].cx ? candidates[j] : candidates[i];
      const dx = right.cx - left.cx;
      const dy = Math.abs(right.cy - left.cy);
      if (dx >= 14 && dx <= 60 && dy <= 5) {
        const areaSim = Math.min(left.area, right.area) / Math.max(left.area, right.area);
        const centerDist = Math.abs((left.cx + right.cx) / 2 - width / 2);
        const score = (left.area + right.area) * (0.5 + areaSim) - dy * 15 - centerDist * 1.8;
        if (score > bestScore) {
          bestScore = score;
          bestPair = { left, right };
        }
      }
    }
  }

  const skinR = skinCnt > 0 ? Math.round(sumR / skinCnt) : 250;
  const skinG = skinCnt > 0 ? Math.round(sumG / skinCnt) : 213;
  const skinB = skinCnt > 0 ? Math.round(sumB / skinCnt) : 187;

  if (bestPair) {
    return {
      eyeMidX: (bestPair.left.cx + bestPair.right.cx) / 2,
      eyeMidY: (bestPair.left.cy + bestPair.right.cy) / 2,
      eyeDist: bestPair.right.cx - bestPair.left.cx,
      skinR, skinG, skinB,
    };
  }

  // Fallback for squinting/closed eyes
  let minSkinX = width, maxSkinX = 0, skinY0 = height, skinY1 = 0;
  for (let y = Math.floor(height * 0.35); y < yEnd; y++) {
    for (let x = Math.floor(width * 0.22); x < Math.floor(width * 0.78); x++) {
      const i = (y * width + x) * 4;
      if (isSkinPixel(data[i], data[i + 1], data[i + 2], data[i + 3])) {
        if (x < minSkinX) minSkinX = x;
        if (x > maxSkinX) maxSkinX = x;
        if (y < skinY0) skinY0 = y;
        if (y > skinY1) skinY1 = y;
      }
    }
  }
  const midX = (minSkinX + maxSkinX) / 2;
  let lxSum = 0, lySum = 0, lCnt = 0, rxSum = 0, rySum = 0, rCnt = 0;
  for (let y = Math.max(15, Math.round(skinY0 + 6)); y < Math.min(height - 15, Math.round(skinY1 - 16)); y++) {
    for (let x = Math.round(midX - 32); x <= Math.round(midX + 32); x++) {
      if (x < 0 || x >= width || Math.abs(x - midX) < 6) continue;
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (a > 180 && r < 90 && g < 68 && b < 68 && !isBrownHairPixel(r, g, b, a)) {
        if (x < midX) { lxSum += x; lySum += y; lCnt++; }
        else { rxSum += x; rySum += y; rCnt++; }
      }
    }
  }
  if (lCnt > 5 && rCnt > 5) {
    const lx = lxSum / lCnt, ly = lySum / lCnt, rx = rxSum / rCnt, ry = rySum / rCnt;
    return {
      eyeMidX: (lx + rx) / 2,
      eyeMidY: (ly + ry) / 2,
      eyeDist: Math.max(24, Math.min(44, rx - lx)),
      skinR, skinG, skinB,
    };
  }
  return { eyeMidX: width / 2, eyeMidY: height * 0.58, eyeDist: 34, skinR, skinG, skinB };
}

function buildTopBangsMask(img, lm) {
  const { data, width, height } = img;
  const mask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0, tail = 0;

  const seedLimitY = Math.max(2, Math.round(lm.eyeMidY - lm.eyeDist * 0.62));
  for (let y = 0; y < seedLimitY; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const i = idx * 4;
      if (data[i + 3] > 140 && !isSkinPixel(data[i], data[i + 1], data[i + 2], data[i + 3])) {
        mask[idx] = 1;
        queue[tail++] = idx;
      }
    }
  }
  const maxBangY = Math.round(lm.eyeMidY - lm.eyeDist * 0.08);
  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;
    if (y >= maxBangY) continue;
    for (const n of [x > 0 ? idx - 1 : -1, x < width - 1 ? idx + 1 : -1, y > 0 ? idx - width : -1, idx + width]) {
      if (n >= 0 && n < width * height && !mask[n]) {
        const i = n * 4;
        if (isBrownHairPixel(data[i], data[i + 1], data[i + 2], data[i + 3])) {
          mask[n] = 1;
          queue[tail++] = n;
        }
      }
    }
  }
  const dilated = new Uint8Array(mask);
  for (let y = 1; y < maxBangY; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (mask[idx - 1] || mask[idx + 1] || mask[idx - width] || mask[idx + width]) {
        const i = idx * 4;
        if (data[i + 3] > 140 && !isSkinPixel(data[i], data[i + 1], data[i + 2], data[i + 3])) {
          dilated[idx] = 1;
        }
      }
    }
  }
  return dilated;
}

// Canonical 180x180 Head Canvas: eyeMid=(90, 96), eyeDist=34, chinY~135
const HEAD_SIZE = 180;
const CANON_EYE_X = 90;
const CANON_EYE_Y = 96;
const CANON_EYE_DIST = 34;

async function buildFrontHeads() {
  for (const gender of ['male', 'female']) {
    const outBack = path.join(RIG_DIR, gender, 'back-hairs');
    const outHeads = path.join(RIG_DIR, gender, 'heads');
    const outBangs = path.join(RIG_DIR, gender, 'bangs');
    const outFaces = path.join(RIG_DIR, gender, 'faces');
    for (const d of [outBack, outHeads, outBangs, outFaces]) fs.mkdirSync(d, { recursive: true });

    const refExprImg = await loadPng(path.join(CHAR_DIR, gender, 'expressions', 'surprised.png'));
    const refLm = detectEyeLandmarks(refExprImg);

    // Compute canonical target skin tone across all hairstyles of this gender for zero cheek-seam rings!
    let gSkinR = 0, gSkinG = 0, gSkinB = 0;
    const hairLms = {};
    const hairImgs = {};
    for (const hairId of CATALOG[gender].hairs) {
      const hImg = await loadPng(path.join(CHAR_DIR, gender, 'hairstyles', `${hairId}.png`));
      const lm = detectEyeLandmarks(hImg);
      hairImgs[hairId] = hImg;
      hairLms[hairId] = lm;
      gSkinR += lm.skinR; gSkinG += lm.skinG; gSkinB += lm.skinB;
    }
    const nH = CATALOG[gender].hairs.length;
    gSkinR = Math.round(gSkinR / nH);
    gSkinG = Math.round(gSkinG / nH);
    gSkinB = Math.round(gSkinB / nH);

    for (const hairId of CATALOG[gender].hairs) {
      const hImg = hairImgs[hairId];
      const lm = hairLms[hairId];
      const bangsMask = buildTopBangsMask(hImg, lm);

      // Exact chinY
      let chinY = Math.round(lm.eyeMidY + lm.eyeDist * 1.13);
      const s0 = Math.round(lm.eyeMidY + lm.eyeDist * 0.92);
      const s1 = Math.min(hImg.height - 2, Math.round(lm.eyeMidY + lm.eyeDist * 1.40));
      for (let y = s0; y <= s1; y++) {
        let darkCnt = 0;
        for (let dx = -3; dx <= 3; dx++) {
          const x = Math.round(lm.eyeMidX + dx);
          if (x < 0 || x >= hImg.width) continue;
          const i = (y * hImg.width + x) * 4;
          const r = hImg.data[i], g = hImg.data[i + 1], b = hImg.data[i + 2], a = hImg.data[i + 3];
          const isRedMouth = r > 145 && r > g + 45;
          if (a > 150 && !isRedMouth && r < 140 && g < 108 && b < 102) darkCnt++;
        }
        if (darkCnt >= 3) { chinY = y; break; }
      }

      // Clean EVERY pixel of collar/neck skin below the jaw arc!
      // Jaw arc follows: jawY(dx) = chinY - (dx / (eyeDist * 1.12))^2 * (eyeDist * 0.36)
      const frontSrc = Buffer.from(hImg.data);
      const backSrc = Buffer.alloc(hImg.width * hImg.height * 4);
      const useBackHair = CATALOG[gender].backHairs.has(hairId);

      for (let y = Math.max(0, Math.round(lm.eyeMidY + lm.eyeDist * 0.45)); y < hImg.height; y++) {
        for (let x = 0; x < hImg.width; x++) {
          const i = (y * hImg.width + x) * 4;
          if (frontSrc[i + 3] === 0) continue;
          const r = frontSrc[i], g = frontSrc[i + 1], b = frontSrc[i + 2], a = frontSrc[i + 3];

          const dx = Math.abs(x - lm.eyeMidX);
          const normDx = dx / (lm.eyeDist * 1.16);
          const jawCurveY = chinY - Math.min(1.1, normDx * normDx) * (lm.eyeDist * 0.34);

          // Remove any blue/white/red collar pixel anywhere near/below jaw!
          const isBlueCollar = b > r + 10;
          const isWhiteCollar = y > jawCurveY + 1 && r > 222 && g > 222 && b > 222;
          if (isBlueCollar || isWhiteCollar) {
            frontSrc[i + 3] = 0;
            continue;
          }

          if (y > jawCurveY + 1) {
            // Below the jaw outline! Is it dark brown hair on the sides, or neck/collar skin?
            const isHair = dx > lm.eyeDist * 0.58 && (isBrownHairPixel(r, g, b, a) || (r < 120 && g < 92 && b < 85));
            if (!isHair) {
              frontSrc[i + 3] = 0;
            } else if (useBackHair && y > lm.eyeMidY + lm.eyeDist * 0.65) {
              // Move lower hair strands to back-hair layer so they tuck cleanly BEHIND shoulders!
              frontSrc.copy(backSrc, i, i, i + 4);
              // Smoothly taper/fade front hair right below ear height so there's no harsh jump
              if (y > chinY - 2) {
                frontSrc[i + 3] = 0;
              }
            }
          }
        }
      }

      // Extract bangs before blanking face
      const bangsSrc = Buffer.alloc(hImg.width * hImg.height * 4);
      for (let idx = 0; idx < hImg.width * hImg.height; idx++) {
        if (bangsMask[idx]) frontSrc.copy(bangsSrc, idx * 4, idx * 4, idx * 4 + 4);
      }

      // Harmonize face skin to canonical (gSkinR, gSkinG, gSkinB) & blank original eyes/mouth
      const rx = lm.eyeDist * 1.03;
      const topY = lm.eyeMidY - lm.eyeDist * 0.56;
      const botY = chinY - 2.5;
      const centerY = (topY + botY) / 2;
      const ry = Math.max(8, (botY - topY) / 2);

      for (let y = 0; y <= chinY; y++) {
        for (let x = 0; x < hImg.width; x++) {
          const idx = y * hImg.width + x;
          if (bangsMask[idx]) continue;
          const i = idx * 4;
          if (frontSrc[i + 3] < 150) continue;

          // Gently shift surrounding cheek/forehead skin toward gender-average skin so 0 seam ring!
          if (isSkinPixel(frontSrc[i], frontSrc[i + 1], frontSrc[i + 2], frontSrc[i + 3])) {
            frontSrc[i] = Math.round(frontSrc[i] * 0.35 + gSkinR * 0.65);
            frontSrc[i + 1] = Math.round(frontSrc[i + 1] * 0.35 + gSkinG * 0.65);
            frontSrc[i + 2] = Math.round(frontSrc[i + 2] * 0.35 + gSkinB * 0.65);
          }

          const dx = (x - lm.eyeMidX) / rx;
          const dy = (y - centerY) / ry;
          const r2 = dx * dx + dy * dy;
          if (r2 <= 1.0) {
            if (r2 > 0.85 && frontSrc[i] < 120 && frontSrc[i + 1] < 88) continue; // keep outer jaw outline
            frontSrc[i] = gSkinR;
            frontSrc[i + 1] = gSkinG;
            frontSrc[i + 2] = gSkinB;
          }
        }
      }

      // Warp frontHead, backHair, and bangs into canonical 180x180 canvas!
      const scale = CANON_EYE_DIST / lm.eyeDist;
      const warpLayer = (buf) => {
        const dst = Buffer.alloc(HEAD_SIZE * HEAD_SIZE * 4);
        const srcObj = { data: buf, width: hImg.width, height: hImg.height };
        for (let y = 0; y < HEAD_SIZE; y++) {
          const sy = lm.eyeMidY + (y - CANON_EYE_Y) / scale;
          for (let x = 0; x < HEAD_SIZE; x++) {
            const sx = lm.eyeMidX + (x - CANON_EYE_X) / scale;
            const [r, g, b, a] = sampleBilinear(srcObj, sx, sy);
            const di = (y * HEAD_SIZE + x) * 4;
            dst[di] = Math.round(r);
            dst[di + 1] = Math.round(g);
            dst[di + 2] = Math.round(b);
            dst[di + 3] = Math.round(a);
          }
        }
        return dst;
      };

      await sharp(warpLayer(frontSrc), { raw: { width: HEAD_SIZE, height: HEAD_SIZE, channels: 4 } })
        .png().toFile(path.join(outHeads, `${hairId}.png`));
      await sharp(warpLayer(backSrc), { raw: { width: HEAD_SIZE, height: HEAD_SIZE, channels: 4 } })
        .png().toFile(path.join(outBack, `${hairId}.png`));
      await sharp(warpLayer(bangsSrc), { raw: { width: HEAD_SIZE, height: HEAD_SIZE, channels: 4 } })
        .png().toFile(path.join(outBangs, `${hairId}.png`));
    }

    // Expressions: color-match expression skin pixels to (gSkinR, gSkinG, gSkinB) so ONLY features/blush/tears differ -> ZERO cheek seam ring!
    for (const exprId of CATALOG[gender].exprs) {
      const eImg = await loadPng(path.join(CHAR_DIR, gender, 'expressions', `${exprId}.png`));
      const rawLm = detectEyeLandmarks(eImg);
      const eLm = {
        ...rawLm,
        eyeDist: Math.abs(rawLm.eyeDist - refLm.eyeDist) > 5 ? refLm.eyeDist : rawLm.eyeDist,
      };
      const exprBangs = buildTopBangsMask(eImg, eLm);

      const dR = gSkinR - eLm.skinR;
      const dG = gSkinG - eLm.skinG;
      const dB = gSkinB - eLm.skinB;

      const scale = CANON_EYE_DIST / eLm.eyeDist;
      const faceOut = Buffer.alloc(HEAD_SIZE * HEAD_SIZE * 4);

      const rx = CANON_EYE_DIST * 0.96;
      const topY = CANON_EYE_Y - CANON_EYE_DIST * 0.50;
      const botY = CANON_EYE_Y + CANON_EYE_DIST * 1.00;
      const centerY = (topY + botY) / 2;
      const ry = (botY - topY) / 2;

      for (let y = Math.floor(topY); y <= Math.ceil(botY); y++) {
        for (let x = 0; x < HEAD_SIZE; x++) {
          const ndx = (x - CANON_EYE_X) / rx;
          const ndy = (y - centerY) / ry;
          const r2 = ndx * ndx + ndy * ndy;
          if (r2 >= 1.0) continue;

          const sx = eLm.eyeMidX + (x - CANON_EYE_X) / scale;
          const sy = eLm.eyeMidY + (y - CANON_EYE_Y) / scale;
          const sxR = Math.round(sx), syR = Math.round(sy);
          if (sxR < 0 || sxR >= eImg.width || syR < 0 || syR >= eImg.height) continue;
          if (exprBangs[syR * eImg.width + sxR]) continue;

          let [sr, sg, sb, sa] = sampleBilinear(eImg, sx, sy);
          if (sa < 150) continue;
          if (r2 > 0.62 && isBrownHairPixel(sr, sg, sb, sa)) continue;
          // Also skip dark jaw outline near very bottom of oval so it never draws a double-chin line!
          if (ndy > 0.72 && sr < 130 && sg < 100 && sb < 95 && !(sr > sg + 35)) continue;

          // Shift skin tone smoothly to match gSkin -> zero visible oval edge!
          if (isSkinPixel(sr, sg, sb, sa)) {
            sr = Math.max(0, Math.min(255, sr + dR));
            sg = Math.max(0, Math.min(255, sg + dG));
            sb = Math.max(0, Math.min(255, sb + dB));
          }

          let weight = 1.0;
          const dist = Math.sqrt(r2);
          if (dist > 0.68) {
            const t = (dist - 0.68) / 0.32;
            weight = 0.5 * (1 + Math.cos(Math.PI * t));
          }

          const di = (y * HEAD_SIZE + x) * 4;
          faceOut[di] = Math.round(sr);
          faceOut[di + 1] = Math.round(sg);
          faceOut[di + 2] = Math.round(sb);
          faceOut[di + 3] = Math.round(sa * weight);
        }
      }

      await sharp(faceOut, { raw: { width: HEAD_SIZE, height: HEAD_SIZE, channels: 4 } })
        .png().toFile(path.join(outFaces, `${exprId}.png`));
    }
  }
  console.log('Built front-facing seamless modular heads (with back-hair separation & skin-tone matching)!');
}

// ===================== 2. EXTRACT SINGLE ORIGINAL ILLUSTRATED SHOES =====================

async function extractOriginalSingleShoes() {
  for (const gender of ['male', 'female']) {
    const outShoes = path.join(RIG_DIR, gender, 'shoes');
    fs.mkdirSync(outShoes, { recursive: true });

    for (const shoeId of CATALOG[gender].shoes) {
      const sImg = await loadPng(path.join(CHAR_DIR, gender, 'shoes', `${shoeId}.png`));
      const { data, width: w, height: h } = sImg;
      const out = Buffer.from(data);

      // If the icon shows a PAIR of 2 shoes side-by-side, isolate the foreground right-hand shoe!
      if (CATALOG[gender].pairShoes.has(shoeId)) {
        // Find vertical split valley near x in [36%..56%] where top-to-bottom opacity or dark seam separates left & right shoe!
        // Look at verify-female.png & verify-male.png:
        // In all pair icons, the two shoes sit side-by-side: Shoe 1 occupies x ~ 8..68, Shoe 2 occupies x ~ 54..120!
        // Even better: in every pair icon, Shoe 2 (on the right, x > ~54) is the complete, unoccluded foreground shoe!
        // Let's find the exact valley in column projection across x = [42..70]:
        let bestSplitX = Math.round(w * 0.47);
        let minColSum = Infinity;
        for (let x = Math.round(w * 0.38); x <= Math.round(w * 0.56); x++) {
          let colHeight = 0;
          let minY = h, maxY = 0;
          for (let y = 0; y < h; y++) {
            if (out[(y * w + x) * 4 + 3] > 60) {
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
          colHeight = maxY >= minY ? (maxY - minY + 1) : 0;
          if (colHeight < minColSum) {
            minColSum = colHeight;
            bestSplitX = x;
          }
        }
        // Clear left shoe (with slight diagonal slope matching the 3/4 shoe angle: x < bestSplitX + (y - h*0.5)*0.18)
        for (let y = 0; y < h; y++) {
          const cutX = Math.round(bestSplitX - (y - h * 0.5) * 0.15);
          for (let x = 0; x < Math.min(w, cutX); x++) {
            out[(y * w + x) * 4 + 3] = 0;
          }
        }
      }

      // Trim tight bounds and save normalized 64x48 left-foot shoe (and mirrored right-foot shoe!)
      let minX = w, maxX = 0, minY = h, maxY = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (out[(y * w + x) * 4 + 3] > 30) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      const bw = Math.max(1, maxX - minX + 1);
      const bh = Math.max(1, maxY - minY + 1);

      const singleBuf = await sharp(out, { raw: { width: w, height: h, channels: 4 } })
        .extract({ left: minX, top: minY, width: bw, height: bh })
        .resize(52, 38, { fit: 'inside' })
        .png()
        .toBuffer();

      const meta = await sharp(singleBuf).metadata();
      const padL = Math.round((64 - meta.width) / 2);
      const padT = 44 - meta.height; // bottom-aligned at y=44 on 64x48 canvas!

      // Screen-left foot (character's right foot - points slightly outward-left, matching extracted shoe orientation!)
      const leftScreenShoe = await sharp({
        create: { width: 64, height: 48, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
      })
        .composite([{ input: singleBuf, left: padL, top: padT }])
        .png()
        .toBuffer();

      await sharp(leftScreenShoe).toFile(path.join(outShoes, `${shoeId}-left.png`));
      // Screen-right foot (character's left foot - horizontally mirrored so toes point symmetrically outward-right!)
      await sharp(leftScreenShoe).flop().toFile(path.join(outShoes, `${shoeId}-right.png`));
    }
  }
  console.log('Extracted all 12 original illustrated single shoes (left & right mirrored pairs)!');
}

// ===================== 3. SEGMENT 100% ORIGINAL ILLUSTRATED FRONT-FACING OUTFITS & LIMBS =====================

/**
 * Normalizes every original front-facing outfit sprite onto a canonical 260x320 canvas:
 * - Foot baseline at y = 306, center X = 130
 * - Removes original head above chin/collar (and removes stray ponytail beside Female's left shoulder!)
 * - Applies smooth symmetric horizontal body-state warp for Healthy (1.0), Medium, and Obesity
 *   (and for Casual outfit, uses/calibrates against the artist's exact Healthy/Medium/Obesity sprites!)
 * - Cleanly segments into 5 authentic illustrated parts on the SAME 260x320 coordinate frame:
 *     torso.png, arm-left.png, arm-right.png, leg-left.png (shoe masked for custom shoes!), leg-right.png
 *   so at rest (0 rotation/offset), compositing the 5 parts reproduces the EXACT original illustrated outfit!
 */
async function buildOriginalFrontOutfitRigs() {
  const W = 260;
  const H = 320;
  const FOOT_Y = 306;
  const CENTER_X = 130;

  const rigMeta = { male: {}, female: {} };

  for (const gender of ['male', 'female']) {
    const outBase = path.join(RIG_DIR, gender, 'outfits');
    fs.mkdirSync(outBase, { recursive: true });

    // Measure reference body proportion from casual outfit
    for (const outfitId of CATALOG[gender].outfits) {
      for (const bodyState of ['healthy', 'medium', 'obesity']) {
        // For 'casual', we actually have the artist's dedicated Healthy, Medium, Obesity front-facing sprites!
        const srcPath =
          outfitId === 'casual'
            ? path.join(CHAR_DIR, gender, 'body-states', `${bodyState}.png`)
            : path.join(CHAR_DIR, gender, 'outfits', `${outfitId}.png`);

        const rawImg = await loadPng(srcPath);

        // Find tight alpha bounds of character
        let minY = rawImg.height, maxY = 0, minX = rawImg.width, maxX = 0;
        for (let y = 0; y < rawImg.height; y++) {
          for (let x = 0; x < rawImg.width; x++) {
            if (rawImg.data[(y * rawImg.width + x) * 4 + 3] > 32) {
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
            }
          }
        }

        // Detect eyes on this full-body sprite to get exact head center, head scale, and chinY!
        const lm = detectEyeLandmarks(rawImg, 0.48);

        // Target uniform character height: distance from eyeMidY to maxY (feet)
        // Lock Male eye-to-feet = 182px (so feet at 306 -> eyes at 124!), Female eye-to-feet = 190px (eyes at 116!)
        const targetEyeToFoot = gender === 'male' ? 182 : 190;
        const actualEyeToFoot = Math.max(100, maxY - lm.eyeMidY);
        const normScale = targetEyeToFoot / actualEyeToFoot;

        const targetEyeY = FOOT_Y - targetEyeToFoot;

        // Horizontal symmetric body-state warp factor for non-casual outfits in Medium / Obesity:
        // Smooth bell curve from neck (1.00x) -> belly/waist (1.22x Medium / 1.44x Obesity) -> knees/ankles (1.05x / 1.10x)!
        const extraBelly =
          outfitId === 'casual'
            ? 0 // Artist's exact drawing already has the exact Medium / Obesity shape!
            : bodyState === 'obesity'
              ? 0.42
              : bodyState === 'medium'
                ? 0.20
                : 0;

        const chinY = targetEyeY + lm.eyeDist * normScale * 1.13;
        const neckY = chinY + 2;
        const ankleY = FOOT_Y - (gender === 'male' ? 27 : 25);
        const hipY = neckY + (FOOT_Y - neckY) * (gender === 'male' ? 0.54 : 0.48);

        const widthWarpAtY = (y) => {
          if (extraBelly === 0 || y <= neckY) return 1.0;
          if (y < ankleY) {
            const u = (y - neckY) / (ankleY - neckY); // 0 at neck, 1 at ankle
            // Peak around belly/hips u = 0.42
            const bell = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.82)), 1.35);
            const ankleSpread = extraBelly * 0.22 * u;
            return 1.0 + extraBelly * bell + ankleSpread;
          }
          return 1.0 + extraBelly * 0.22;
        };

        // Resample body onto canonical 260x320 canvas AND erase original head above chin/collar!
        const fullBody = Buffer.alloc(W * H * 4);
        const eyeDistScaled = lm.eyeDist * normScale;

        for (let y = 0; y < H; y++) {
          const sy = lm.eyeMidY + (y - targetEyeY) / normScale;
          const wMult = widthWarpAtY(y);

          for (let x = 0; x < W; x++) {
            const sx = lm.eyeMidX + (x - CENTER_X) / (normScale * wMult);
            const [r, g, b, a] = sampleBilinear(rawImg, sx, sy);
            if (a < 25) continue;

            // Erase head, hair, ears, and adventure hat above the jaw/collar arc!
            const dx = Math.abs(x - CENTER_X);
            const normDx = dx / (eyeDistScaled * 1.18);
            const jawArcY = chinY - Math.min(1.0, normDx * normDx) * (eyeDistScaled * 0.30);

            if (y < jawArcY + 1) continue;

            // Also erase Female's default brown ponytail tail hanging to the left of her neck/shoulder (y < neckY + 34, x < CENTER_X - 18)!
            if (gender === 'female' && y < neckY + 38 && x < CENTER_X - 16) {
              if (isBrownHairPixel(r, g, b, a) || (r < 110 && g < 82 && b < 78)) {
                continue;
              }
            }
            // Erase any tiny dark brown hair wisps beside ears just below jawArcY
            if (y < neckY + 10 && dx > eyeDistScaled * 0.72 && isBrownHairPixel(r, g, b, a)) {
              continue;
            }

            const di = (y * W + x) * 4;
            fullBody[di] = Math.round(r);
            fullBody[di + 1] = Math.round(g);
            fullBody[di + 2] = Math.round(b);
            fullBody[di + 3] = Math.round(a);
          }
        }

        // Measure actual waist/torso & arm span on fullBody to find exact left/right arm seams!
        // Look at y_midTorso = neckY + (hipY - neckY) * 0.65:
        // On front-facing chibi sprites, between the sleeve/arm and the torso there is either:
        // - a small transparent gap (on Female outfits!), OR
        // - a dark ink seam line (r<110, g<95, b<95) separating arm from shirt/jacket!
        const shoulderY = Math.round(neckY + 8);
        const handBotY = Math.round(hipY + (gender === 'male' ? 22 : 26));
        const crotchY = Math.round(
          outfitId === 'pink-dress'
            ? neckY + (FOOT_Y - neckY) * 0.61 // Below dress skirt hem!
            : hipY + (gender === 'male' ? 18 : 14)
        );

        // Find outer bounds of torso+arms at mid-chest to locate clean arm split seams
        const midY = Math.round((shoulderY + hipY) * 0.52);
        let rowMinX = W, rowMaxX = 0;
        for (let x = 0; x < W; x++) {
          if (fullBody[(midY * W + x) * 4 + 3] > 80) {
            if (x < rowMinX) rowMinX = x;
            if (x > rowMaxX) rowMaxX = x;
          }
        }
        const halfSpan = Math.max(28, (rowMaxX - rowMinX) / 2);
        // Arm occupies the outer ~27% on each side; torso occupies the inner ~73%
        // Refine per-row seam by snapping to nearest transparent pixel or dark outline pixel in [0.58..0.78] * halfSpan!
        const leftSeamX = new Int32Array(H);
        const rightSeamX = new Int32Array(H);
        const defaultSeamOffset = Math.round(halfSpan * (gender === 'female' ? 0.64 : 0.67));

        for (let y = shoulderY; y <= handBotY + 6; y++) {
          const t = Math.max(0, Math.min(1, (y - shoulderY) / (handBotY - shoulderY)));
          // Seam angles slightly outward from shoulder/armpit down toward waist/hips
          const expectedOff = Math.round(defaultSeamOffset * (0.88 + 0.16 * t));

          const findBestSeam = (dir) => {
            let bestX = CENTER_X + dir * expectedOff;
            let bestScore = -1e9;
            for (let off = Math.round(halfSpan * 0.52); off <= Math.round(halfSpan * 0.82); off++) {
              const tx = CENTER_X + dir * off;
              if (tx < 2 || tx >= W - 2) continue;
              const i = (y * W + tx) * 4;
              const r = fullBody[i], g = fullBody[i + 1], b = fullBody[i + 2], a = fullBody[i + 3];
              let score = -Math.abs(off - expectedOff) * 2.2;
              if (a < 40) score += 90; // True transparent gap between arm & torso!
              else if (r < 95 && g < 85 && b < 85) score += 45; // Dark ink outline between arm & torso!
              else if (isSkinPixel(r, g, b, a)) score -= 35; // Avoid cutting through bare arm skin!
              if (score > bestScore) {
                bestScore = score;
                bestX = tx;
              }
            }
            return bestX;
          };

          leftSeamX[y] = findBestSeam(-1);
          rightSeamX[y] = findBestSeam(1);
        }

        // Smooth leftSeamX & rightSeamX vertically (5px moving average) so the seam is silky smooth!
        const smoothArr = (arr) => {
          const res = new Int32Array(H);
          for (let y = shoulderY; y <= handBotY + 6; y++) {
            let s = 0, c = 0;
            for (let dy = -3; dy <= 3; dy++) {
              const yy = Math.max(shoulderY, Math.min(handBotY + 6, y + dy));
              s += arr[yy]; c++;
            }
            res[y] = Math.round(s / c);
          }
          return res;
        };
        const sLeft = smoothArr(leftSeamX);
        const sRight = smoothArr(rightSeamX);

        // Allocate the 5 clean original-pixel layers on W x H (260 x 320)!
        const torsoBuf = Buffer.alloc(W * H * 4);
        const armLBuf = Buffer.alloc(W * H * 4);
        const armRBuf = Buffer.alloc(W * H * 4);
        const legLBuf = Buffer.alloc(W * H * 4);
        const legRBuf = Buffer.alloc(W * H * 4);

        // Detect ankleshoe cut line so custom equipped shoes cleanly replace default shoes!
        const shoeTopY = Math.round(FOOT_Y - (gender === 'male' ? 25 : 23));

        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4;
            if (fullBody[i + 3] === 0) continue;

            if (y >= shoulderY && y <= handBotY && x < sLeft[y]) {
              // Screen-left arm!
              fullBody.copy(armLBuf, i, i, i + 4);
            } else if (y >= shoulderY && y <= handBotY && x > sRight[y]) {
              // Screen-right arm!
              fullBody.copy(armRBuf, i, i, i + 4);
            } else if (y < crotchY) {
              // Upper Torso / Shorts / Dress Skirt!
              fullBody.copy(torsoBuf, i, i, i + 4);
            } else {
              // Below crotchY: could still be outer hand fingers if hand reaches below crotchY, else Left/Right Leg!
              if (y <= handBotY + 4 && x < sLeft[Math.min(y, handBotY)] - 2) {
                fullBody.copy(armLBuf, i, i, i + 4);
              } else if (y <= handBotY + 4 && x > sRight[Math.min(y, handBotY)] + 2) {
                fullBody.copy(armRBuf, i, i, i + 4);
              } else if (y < shoeTopY) {
                // Leg above shoe! (We replace below shoeTopY with the selected Original Shoe!)
                if (x < CENTER_X) fullBody.copy(legLBuf, i, i, i + 4);
                else fullBody.copy(legRBuf, i, i, i + 4);
              }
            }
          }
        }

        // Extend 6px overlap buffer at top of legs (underneath torso/skirt) & inner shoulder overlap on torso
        // so rotating legs/arms during jumping/stretching/running NEVER opens a 1px transparent crack!
        for (let y = crotchY - 7; y < crotchY; y++) {
          if (y < 0) continue;
          for (let x = 0; x < W; x++) {
            const srcI = (crotchY * W + x) * 4;
            if (legLBuf[srcI + 3] > 100) {
              legLBuf.copy(legLBuf, (y * W + x) * 4, srcI, srcI + 4);
            }
            if (legRBuf[srcI + 3] > 100) {
              legRBuf.copy(legRBuf, (y * W + x) * 4, srcI, srcI + 4);
            }
          }
        }
        // Extend 4px sock cuff downward into shoeTopY..shoeTopY+5 so shoe sits seamlessly over sock!
        for (let y = shoeTopY; y < Math.min(H, shoeTopY + 6); y++) {
          const refY = shoeTopY - 2;
          for (let x = 0; x < W; x++) {
            const srcI = (refY * W + x) * 4;
            if (legLBuf[srcI + 3] > 100) legLBuf.copy(legLBuf, (y * W + x) * 4, srcI, srcI + 4);
            if (legRBuf[srcI + 3] > 100) legRBuf.copy(legRBuf, (y * W + x) * 4, srcI, srcI + 4);
          }
        }

        // Measure exact left & right ankle centers at shoeTopY - 2 so shoes anchor right on the socks!
        const findColCenter = (buf, yRow) => {
          let sum = 0, cnt = 0;
          for (let x = 0; x < W; x++) {
            if (buf[(yRow * W + x) * 4 + 3] > 100) { sum += x; cnt++; }
          }
          return cnt > 0 ? Math.round(sum / cnt) : null;
        };
        const leftAnkleX = findColCenter(legLBuf, shoeTopY - 2) ?? (CENTER_X - 24);
        const rightAnkleX = findColCenter(legRBuf, shoeTopY - 2) ?? (CENTER_X + 24);

        const leftShPivotX = sLeft[shoulderY + 6] || (CENTER_X - 26);
        const rightShPivotX = sRight[shoulderY + 6] || (CENTER_X + 26);
        const shPivotY = shoulderY + 8;

        const key = `${outfitId}-${bodyState}`;
        const subDir = path.join(outBase, key);
        fs.mkdirSync(subDir, { recursive: true });

        await Promise.all([
          sharp(torsoBuf, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join(subDir, 'torso.png')),
          sharp(armLBuf, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join(subDir, 'arm-left.png')),
          sharp(armRBuf, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join(subDir, 'arm-right.png')),
          sharp(legLBuf, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join(subDir, 'leg-left.png')),
          sharp(legRBuf, { raw: { width: W, height: H, channels: 4 } }).png().toFile(path.join(subDir, 'leg-right.png')),
        ]);

        // Head scale match: canonical head has eyeDist = 34; body has eyeDistScaled!
        // For Medium (+3%) and Obesity (+6%) we keep head height 1.0x and add subtle cheek fullness (+3%/+6% width) matching artist's Obesity head!
        const baseHeadEyeDist =
          outfitId === 'casual' && bodyState !== 'healthy'
            ? rigMeta[gender][`casual-healthy`]?.eyeDistScaled ?? eyeDistScaled
            : eyeDistScaled;
        const headScale = baseHeadEyeDist / CANON_EYE_DIST;
        const headCheekMult = bodyState === 'obesity' ? 1.06 : bodyState === 'medium' ? 1.03 : 1.0;

        rigMeta[gender][key] = {
          canvasW: W,
          canvasH: H,
          footY: FOOT_Y,
          centerX: CENTER_X,
          eyeY: targetEyeY,
          eyeDistScaled: baseHeadEyeDist,
          headScale,
          headCheekMult,
          leftShX: leftShPivotX,
          rightShX: rightShPivotX,
          shY: shPivotY,
          crotchY,
          leftHipX: leftAnkleX + 2,
          rightHipX: rightAnkleX - 2,
          leftAnkleX,
          rightAnkleX,
          ankleY: shoeTopY,
        };
      }
    }
  }

  fs.writeFileSync(path.join(RIG_DIR, 'rig-meta.json'), JSON.stringify(rigMeta, null, 2));
  console.log('Segmented all 36 (12 outfits x 3 body states) original front-facing bodies + saved rig-meta.json!');
  return rigMeta;
}

// ===================== 4. FULL COMBINATION VISUAL AUDIT SHEETS =====================

async function assembleStaticFrontCharacter({
  gender,
  outfitId,
  bodyState,
  hairId,
  exprId,
  shoeId,
  accId = null,
  rigMeta,
}) {
  const key = `${outfitId}-${bodyState}`;
  const m = rigMeta[gender][key];
  const subDir = path.join(RIG_DIR, gender, 'outfits', key);

  const PAD_TOP = 28;
  const CW_OUT = m.canvasW + 20;
  const CH_OUT = m.canvasH + PAD_TOP;
  const OX = 10;
  const OY = PAD_TOP;

  const headW = Math.round(HEAD_SIZE * m.headScale * m.headCheekMult);
  const headH = Math.round(HEAD_SIZE * m.headScale);
  const headLeft = Math.max(0, Math.round(OX + m.centerX - (CANON_EYE_X / HEAD_SIZE) * headW));
  const headTop = Math.max(0, Math.round(OY + m.eyeY - (CANON_EYE_Y / HEAD_SIZE) * headH));

  const resizeHeadLayer = async (p) =>
    sharp(p).resize(headW, headH, { fit: 'fill' }).png().toBuffer();

  const [backHairBuf, headBuf, faceBuf, bangsBuf, shoeLBuf, shoeRBuf] = await Promise.all([
    resizeHeadLayer(path.join(RIG_DIR, gender, 'back-hairs', `${hairId}.png`)),
    resizeHeadLayer(path.join(RIG_DIR, gender, 'heads', `${hairId}.png`)),
    resizeHeadLayer(path.join(RIG_DIR, gender, 'faces', `${exprId}.png`)),
    resizeHeadLayer(path.join(RIG_DIR, gender, 'bangs', `${hairId}.png`)),
    sharp(path.join(RIG_DIR, gender, 'shoes', `${shoeId}-left.png`)).resize(46, 34, { fit: 'inside' }).png().toBuffer(),
    sharp(path.join(RIG_DIR, gender, 'shoes', `${shoeId}-right.png`)).resize(46, 34, { fit: 'inside' }).png().toBuffer(),
  ]);

  const shoeMeta = await sharp(shoeLBuf).metadata();
  const shoeTop = OY + m.footY - (shoeMeta.height || 30) + 2;

  const layers = [];

  // 1. Backpack (behind shoulders/torso!)
  if (accId === 'backpack') {
    const bpW = Math.round(92 * (bodyState === 'obesity' ? 1.2 : bodyState === 'medium' ? 1.1 : 1.0));
    const bpH = 86;
    const bpBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'backpack.png'))
      .resize(bpW, bpH, { fit: 'fill' }).png().toBuffer();
    layers.push({ input: bpBuf, left: Math.round(OX + m.centerX - bpW / 2), top: Math.round(OY + m.shY - 12) });
  }

  // 2. Back Hair (long hair tucked BEHIND shoulders!)
  layers.push({ input: backHairBuf, left: headLeft, top: headTop });

  // 3. Legs + Equipped Original Shoes
  layers.push({ input: path.join(subDir, 'leg-left.png'), left: OX, top: OY });
  layers.push({ input: path.join(subDir, 'leg-right.png'), left: OX, top: OY });
  layers.push({ input: shoeLBuf, left: Math.round(OX + m.leftAnkleX - (shoeMeta.width || 42) * 0.56), top: shoeTop });
  layers.push({ input: shoeRBuf, left: Math.round(OX + m.rightAnkleX - (shoeMeta.width || 42) * 0.44), top: shoeTop });

  // 4. Torso / Dress Skirt (renders ON TOP OF legs!)
  layers.push({ input: path.join(subDir, 'torso.png'), left: OX, top: OY });

  // 5. Left & Right Original Arms
  layers.push({ input: path.join(subDir, 'arm-left.png'), left: OX, top: OY });
  layers.push({ input: path.join(subDir, 'arm-right.png'), left: OX, top: OY });

  // 6. Hand / Wrist Accessories
  if (accId === 'water-bottle') {
    const wbBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'water-bottle.png'))
      .resize(30, 48, { fit: 'inside' }).png().toBuffer();
    layers.push({ input: wbBuf, left: Math.max(0, Math.round(OX + m.leftShX - 24)), top: Math.round(OY + m.crotchY - 22) });
  } else if (accId === 'wristband') {
    const wrBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'wristband.png'))
      .resize(22, 22, { fit: 'inside' }).png().toBuffer();
    layers.push({ input: wrBuf, left: Math.round(OX + m.rightShX + 6), top: Math.round(OY + m.crotchY - 18) });
  }

  // 7. Front Head (Hair + Expression Face + Bangs)
  layers.push({ input: headBuf, left: headLeft, top: headTop });
  layers.push({ input: faceBuf, left: headLeft, top: headTop });
  layers.push({ input: bangsBuf, left: headLeft, top: headTop });

  // 8. Head / Face Accessories (calibrated directly to m.centerX, m.eyeY, headW!)
  if (accId === 'glasses') {
    const gw = Math.round(headW * 0.54);
    const gh = Math.round(gw * 0.46);
    const gBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'glasses.png'))
      .resize(gw, gh, { fit: 'inside' }).png().toBuffer();
    const gm = await sharp(gBuf).metadata();
    layers.push({
      input: gBuf,
      left: Math.round(OX + m.centerX - gm.width / 2),
      top: Math.max(0, Math.round(OY + m.eyeY - gm.height * 0.50)),
    });
  } else if (accId === 'cap') {
    const cw = Math.round(headW * 0.72);
    const ch = Math.round(cw * 0.65);
    const cBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'cap.png'))
      .resize(cw, ch, { fit: 'inside' }).png().toBuffer();
    const cm = await sharp(cBuf).metadata();
    layers.push({
      input: cBuf,
      left: Math.round(OX + m.centerX - cm.width * 0.52),
      top: Math.max(0, Math.round(OY + m.eyeY - headH * 0.49)),
    });
  } else if (accId === 'headphones') {
    const hw = Math.round(headW * 0.84);
    const hh = Math.round(hw * 0.86);
    const hpBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'headphones.png'))
      .resize(hw, hh, { fit: 'fill' }).png().toBuffer();
    layers.push({
      input: hpBuf,
      left: Math.round(OX + m.centerX - hw / 2),
      top: Math.max(0, Math.round(OY + m.eyeY - hh * 0.66)),
    });
  } else if (accId === 'headband') {
    const bw = Math.round(headW * 0.62);
    const bh = Math.round(bw * 0.55);
    const hbBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'headband.png'))
      .resize(bw, bh, { fit: 'fill' }).png().toBuffer();
    layers.push({
      input: hbBuf,
      left: Math.round(OX + m.centerX - bw / 2),
      top: Math.max(0, Math.round(OY + m.eyeY - headH * 0.42)),
    });
  } else if (accId === 'hair-bow' || accId === 'scrunchie') {
    const sw = Math.round(headW * 0.25);
    const sBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', `${accId}.png`))
      .resize(sw, sw, { fit: 'inside' }).png().toBuffer();
    layers.push({
      input: sBuf,
      left: Math.round(OX + m.centerX + headW * 0.14),
      top: Math.max(0, Math.round(OY + m.eyeY - headH * 0.43)),
    });
  }

  return sharp({
    create: { width: CW_OUT, height: CH_OUT, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(layers)
    .png()
    .toBuffer();
}

async function generateVisualAuditSheets(rigMeta) {
  // Audit 2 & 3: ALL 72 Male Heads (8x9) and ALL 72 Female Heads (8x9)!
  for (const gender of ['male', 'female']) {
    const hairs = CATALOG[gender].hairs;
    const exprs = CATALOG[gender].exprs;
    const cell = 96;
    const comps = [];
    for (let r = 0; r < hairs.length; r++) {
      for (let c = 0; c < exprs.length; c++) {
        const rawMerged = await sharp({
          create: { width: HEAD_SIZE, height: HEAD_SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
        })
          .composite([
            { input: path.join(RIG_DIR, gender, 'back-hairs', `${hairs[r]}.png`), left: 0, top: 0 },
            { input: path.join(RIG_DIR, gender, 'heads', `${hairs[r]}.png`), left: 0, top: 0 },
            { input: path.join(RIG_DIR, gender, 'faces', `${exprs[c]}.png`), left: 0, top: 0 },
            { input: path.join(RIG_DIR, gender, 'bangs', `${hairs[r]}.png`), left: 0, top: 0 },
          ])
          .png()
          .toBuffer();
        const merged = await sharp(rawMerged).resize(cell - 4, cell - 4).png().toBuffer();
        comps.push({ input: merged, left: c * cell + 2, top: r * cell + 2 });
      }
    }
    const outName = gender === 'male' ? 'audit-2-heads-male.png' : 'audit-3-heads-female.png';
    await sharp({
      create: { width: exprs.length * cell, height: hairs.length * cell, channels: 4, background: { r: 228, g: 239, b: 250, alpha: 1 } },
    })
      .composite(comps)
      .png()
      .toFile(path.join(SCRATCH_DIR, outName));
  }

  // Audit 4: ALL 36 Outfits x Body States (6 outfits x 3 body states x 2 genders), including exact combos from User Screenshots!
  {
    const CW = 150, CH = 190;
    const comps = [];
    const bodyStates = ['healthy', 'medium', 'obesity'];
    let idx = 0;
    for (const gender of ['male', 'female']) {
      const outfits = CATALOG[gender].outfits;
      const hairs = CATALOG[gender].hairs;
      const exprs = CATALOG[gender].exprs;
      const shoes = CATALOG[gender].shoes;
      for (let oi = 0; oi < outfits.length; oi++) {
        for (let bi = 0; bi < 3; bi++) {
          const buf = await assembleStaticFrontCharacter({
            gender,
            outfitId: outfits[oi],
            bodyState: bodyStates[bi],
            hairId: hairs[(oi + bi) % hairs.length],
            exprId: exprs[(oi * 2 + bi) % exprs.length],
            shoeId: shoes[(oi + bi) % shoes.length],
            rigMeta,
          });
          const thumb = await sharp(buf).resize(CW - 6, CH - 6, { fit: 'inside' }).png().toBuffer();
          const col = idx % 9;
          const row = Math.floor(idx / 9);
          comps.push({ input: thumb, left: col * CW + 3, top: row * CH + 3 });
          idx++;
        }
      }
    }
    await sharp({
      create: { width: 9 * CW, height: 4 * CH, channels: 4, background: { r: 220, g: 236, b: 250, alpha: 1 } },
    })
      .composite(comps)
      .png()
      .toFile(path.join(SCRATCH_DIR, 'audit-4-outfits-bodies.png'));
  }

  // Audit 5: ALL 12 Shoes + ALL 12 Accessories (including User Screenshot 1 & 2 exact combos!)
  {
    const CW = 165, CH = 205;
    const comps = [];
    const cases = [
      // Exact User Screenshot 1 combo: Female + headband-long + tired + pink-dress + obesity + blue-sneakers + headband!
      { gender: 'female', outfitId: 'pink-dress', bodyState: 'obesity', hairId: 'headband-long', exprId: 'tired', shoeId: 'blue-sneakers', accId: 'headband' },
      // Exact User Screenshot 2 combo: Male + bowl-cut + tired + adventure + obesity + sports-shoes + cap!
      { gender: 'male', outfitId: 'adventure', bodyState: 'obesity', hairId: 'bowl-cut', exprId: 'tired', shoeId: 'sports-shoes', accId: 'cap' },
      // Remaining Male Accessories + Shoes
      { gender: 'male', outfitId: 'casual', bodyState: 'healthy', hairId: 'messy', exprId: 'happy', shoeId: 'sneakers', accId: 'headphones' },
      { gender: 'male', outfitId: 'school-uniform', bodyState: 'healthy', hairId: 'side-part', exprId: 'proud', shoeId: 'slip-ons', accId: 'backpack' },
      { gender: 'male', outfitId: 'sports', bodyState: 'medium', hairId: 'spiky', exprId: 'excited', shoeId: 'sandals', accId: 'water-bottle' },
      { gender: 'male', outfitId: 'hoodie', bodyState: 'healthy', hairId: 'curly', exprId: 'thinking', shoeId: 'high-tops', accId: 'glasses' },
      { gender: 'male', outfitId: 'winter', bodyState: 'medium', hairId: 'wavy', exprId: 'winking', shoeId: 'boots', accId: 'wristband' },
      // Remaining Female Accessories + Shoes
      { gender: 'female', outfitId: 'casual', bodyState: 'healthy', hairId: 'ponytail', exprId: 'happy', shoeId: 'pink-sneakers', accId: 'hair-bow' },
      { gender: 'female', outfitId: 'yellow-hoodie', bodyState: 'healthy', hairId: 'space-buns', exprId: 'excited', shoeId: 'purple-high-tops', accId: 'scrunchie' },
      { gender: 'female', outfitId: 'blue-sport', bodyState: 'medium', hairId: 'braids', exprId: 'winking', shoeId: 'pink-sandals', accId: 'backpack' },
      { gender: 'female', outfitId: 'purple-hoodie', bodyState: 'healthy', hairId: 'bob', exprId: 'surprised', shoeId: 'black-flats', accId: 'glasses' },
      { gender: 'female', outfitId: 'green-sport', bodyState: 'healthy', hairId: 'straight-long', exprId: 'proud', shoeId: 'sport-shoes', accId: 'water-bottle' },
    ];

    for (let i = 0; i < cases.length; i++) {
      const buf = await assembleStaticFrontCharacter({ ...cases[i], rigMeta });
      const thumb = await sharp(buf).resize(CW - 6, CH - 6, { fit: 'inside' }).png().toBuffer();
      comps.push({ input: thumb, left: (i % 6) * CW + 3, top: Math.floor(i / 6) * CH + 3 });
    }
    await sharp({
      create: { width: 6 * CW, height: 2 * CH, channels: 4, background: { r: 215, g: 235, b: 252, alpha: 1 } },
    })
      .composite(comps)
      .png()
      .toFile(path.join(SCRATCH_DIR, 'audit-5-shoes-accessories.png'));
  }

  console.log('Generated audit-2-heads-male, audit-3-heads-female, audit-4-outfits-bodies, audit-5-shoes-accessories!');
}

async function main() {
  await buildFrontHeads();
  await extractOriginalSingleShoes();
  const rigMeta = await buildOriginalFrontOutfitRigs();
  await generateVisualAuditSheets(rigMeta);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
