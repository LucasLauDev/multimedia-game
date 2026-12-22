import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const CHAR_DIR = path.join(ROOT, 'public', 'game-assets', 'characters');
const RIG_DIR = path.join(ROOT, 'public', 'game-assets', 'rig');
const SCRATCH_DIR = 'C:/Users/lauta/.gemini/antigravity/brain/34e66cc0-4d52-434a-a41a-21bf527f7efd/scratch';

fs.mkdirSync(RIG_DIR, { recursive: true });
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const INK = '#2B1D19';
const SKIN = '#FAD4BA';
const SKIN_SHADOW = '#EBB492';

// ===================== 1. HEAD LANDMARK NORMALIZER =====================

async function loadPng(p) {
  const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function isSkinPixel(r, g, b, a) {
  if (a < 160) return false;
  return r >= 208 && g >= 146 && g <= 238 && b >= 116 && b <= 216 && r - b >= 20 && r >= g + 8;
}

function isBrownHairPixel(r, g, b, a) {
  if (a < 150) return false;
  return r >= 46 && r <= 155 && g >= 26 && g <= 110 && b >= 16 && b <= 94 && r > b + 10;
}

function detectEyeLandmarks(img) {
  const { data, width, height } = img;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const candidates = [];
  let sumR = 0, sumG = 0, sumB = 0, skinCnt = 0;

  for (let y = Math.floor(height * 0.22); y < Math.floor(height * 0.85); y++) {
    for (let x = Math.floor(width * 0.18); x < Math.floor(width * 0.82); x++) {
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
          for (const n of [cx > 0 ? cur - 1 : -1, cx < width - 1 ? cur + 1 : -1, cy > 0 ? cur - width : -1, cy < height - 1 ? cur + width : -1]) {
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
        if (area >= 14 && area <= 380 && bw >= 4 && bw <= 32 && bh >= 4 && bh <= 32) {
          const meanX = sx / area;
          const meanY = sy / area;
          let cheekHits = 0;
          for (let dy = Math.round(bh * 0.55); dy <= Math.round(bh * 1.4) + 4; dy++) {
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
      if (dx >= 18 && dx <= 58 && dy <= 6) {
        const areaSim = Math.min(left.area, right.area) / Math.max(left.area, right.area);
        const centerDist = Math.abs((left.cx + right.cx) / 2 - width / 2);
        const score = (left.area + right.area) * (0.5 + areaSim) - dy * 15 - centerDist * 1.5;
        if (score > bestScore) {
          bestScore = score;
          bestPair = { left, right };
        }
      }
    }
  }

  const skinR = skinCnt > 0 ? Math.round(sumR / skinCnt) : 250;
  const skinG = skinCnt > 0 ? Math.round(sumG / skinCnt) : 212;
  const skinB = skinCnt > 0 ? Math.round(sumB / skinCnt) : 186;

  if (bestPair) {
    return {
      eyeMidX: (bestPair.left.cx + bestPair.right.cx) / 2,
      eyeMidY: (bestPair.left.cy + bestPair.right.cy) / 2,
      eyeDist: bestPair.right.cx - bestPair.left.cx,
      skinR, skinG, skinB,
    };
  }

  let minSkinX = width, maxSkinX = 0, skinY0 = height, skinY1 = 0;
  for (let y = Math.floor(height * 0.42); y < Math.floor(height * 0.88); y++) {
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
  for (let y = Math.max(20, Math.round(skinY0 + 6)); y < Math.min(height - 15, Math.round(skinY1 - 18)); y++) {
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
  return { eyeMidX: width / 2, eyeMidY: height * 0.62, eyeDist: 34, skinR, skinG, skinB };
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

// Target canonical 180x180 head canvas:
// eyeMid = (90, 98), targetEyeDist = 34, chin pivot = (90, 137)
const HEAD_SIZE = 180;
const CANON_EYE_X = 90;
const CANON_EYE_Y = 98;
const CANON_EYE_DIST = 34;

async function buildModularHeads() {
  const CATALOG = {
    male: {
      hairs: ['messy', 'spiky', 'curly', 'side-part', 'bowl-cut', 'ponytail', 'wavy', 'short-crop'],
      exprs: ['happy', 'excited', 'proud', 'sad', 'angry', 'surprised', 'thinking', 'winking', 'tired'],
    },
    female: {
      hairs: ['ponytail', 'bob', 'headband-long', 'space-buns', 'straight-long', 'short-wavy', 'braids', 'side-bow'],
      exprs: ['happy', 'excited', 'winking', 'proud', 'surprised', 'sad', 'angry', 'confused', 'tired'],
    },
  };

  for (const gender of ['male', 'female']) {
    const outHeads = path.join(RIG_DIR, gender, 'heads');
    const outBangs = path.join(RIG_DIR, gender, 'bangs');
    const outFaces = path.join(RIG_DIR, gender, 'faces');
    fs.mkdirSync(outHeads, { recursive: true });
    fs.mkdirSync(outBangs, { recursive: true });
    fs.mkdirSync(outFaces, { recursive: true });

    const refExprImg = await loadPng(path.join(CHAR_DIR, gender, 'expressions', 'surprised.png'));
    const refLm = detectEyeLandmarks(refExprImg);

    // 1. Process all 8 Hairstyles into normalized blanked-face head + separate bangs layer!
    for (const hairId of CATALOG[gender].hairs) {
      const hImg = await loadPng(path.join(CHAR_DIR, gender, 'hairstyles', `${hairId}.png`));
      const lm = detectEyeLandmarks(hImg);
      const bangsMask = buildTopBangsMask(hImg, lm);

      // Find exact chinY
      let chinY = Math.round(lm.eyeMidY + lm.eyeDist * 1.14);
      const s0 = Math.round(lm.eyeMidY + lm.eyeDist * 0.92);
      const s1 = Math.min(hImg.height - 2, Math.round(lm.eyeMidY + lm.eyeDist * 1.42));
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

      // Clean collar/neck & blank inner face in source space
      const cleaned = Buffer.from(hImg.data);
      for (let y = Math.max(0, chinY - 6); y < hImg.height; y++) {
        const dy = Math.max(0, y - chinY);
        const neckHalfW = lm.eyeDist * 0.82 + dy * 1.5;
        for (let x = 0; x < hImg.width; x++) {
          const i = (y * hImg.width + x) * 4;
          if (cleaned[i + 3] === 0) continue;
          const r = cleaned[i], g = cleaned[i + 1], b = cleaned[i + 2];
          const isCollar = b > r + 12 || (y > chinY && r > 226 && g > 230 && b > 232);
          if (isCollar) { cleaned[i + 3] = 0; continue; }
          if (y > chinY && Math.abs(x - lm.eyeMidX) <= neckHalfW) {
            const isSideHair = Math.abs(x - lm.eyeMidX) > lm.eyeDist * 0.68 && r < 150 && g < 112 && b < 98;
            if (!isSideHair) cleaned[i + 3] = 0;
          }
        }
      }

      // Build source bangs-only buffer before blanking
      const bangsSrc = Buffer.alloc(hImg.width * hImg.height * 4);
      for (let idx = 0; idx < hImg.width * hImg.height; idx++) {
        if (bangsMask[idx]) {
          cleaned.copy(bangsSrc, idx * 4, idx * 4, idx * 4 + 4);
        }
      }

      // Blank inner face ellipse
      const rx = lm.eyeDist * 1.02;
      const topY = lm.eyeMidY - lm.eyeDist * 0.56;
      const botY = chinY - 3;
      const centerY = (topY + botY) / 2;
      const ry = Math.max(8, (botY - topY) / 2);
      for (let y = Math.max(0, Math.floor(topY)); y <= Math.min(hImg.height - 1, Math.ceil(botY)); y++) {
        for (let x = 0; x < hImg.width; x++) {
          const idx = y * hImg.width + x;
          if (bangsMask[idx]) continue;
          const dx = (x - lm.eyeMidX) / rx;
          const dy = (y - centerY) / ry;
          if (dx * dx + dy * dy <= 1.0) {
            const i = idx * 4;
            if (cleaned[i + 3] > 150) {
              if (dx * dx + dy * dy > 0.86 && cleaned[i] < 115 && cleaned[i + 1] < 85) continue;
              cleaned[i] = lm.skinR;
              cleaned[i + 1] = lm.skinG;
              cleaned[i + 2] = lm.skinB;
            }
          }
        }
      }

      // Warp both cleaned head & bangs into canonical 180x180 canvas!
      const scale = CANON_EYE_DIST / lm.eyeDist;
      const headOut = Buffer.alloc(HEAD_SIZE * HEAD_SIZE * 4);
      const bangsOut = Buffer.alloc(HEAD_SIZE * HEAD_SIZE * 4);
      const cleanImgObj = { data: cleaned, width: hImg.width, height: hImg.height };
      const bangsImgObj = { data: bangsSrc, width: hImg.width, height: hImg.height };

      for (let y = 0; y < HEAD_SIZE; y++) {
        const sy = lm.eyeMidY + (y - CANON_EYE_Y) / scale;
        for (let x = 0; x < HEAD_SIZE; x++) {
          const sx = lm.eyeMidX + (x - CANON_EYE_X) / scale;
          const dstI = (y * HEAD_SIZE + x) * 4;
          const [hr, hg, hb, ha] = sampleBilinear(cleanImgObj, sx, sy);
          headOut[dstI] = Math.round(hr);
          headOut[dstI + 1] = Math.round(hg);
          headOut[dstI + 2] = Math.round(hb);
          headOut[dstI + 3] = Math.round(ha);

          const [br, bg, bb, ba] = sampleBilinear(bangsImgObj, sx, sy);
          bangsOut[dstI] = Math.round(br);
          bangsOut[dstI + 1] = Math.round(bg);
          bangsOut[dstI + 2] = Math.round(bb);
          bangsOut[dstI + 3] = Math.round(ba);
        }
      }

      await sharp(headOut, { raw: { width: HEAD_SIZE, height: HEAD_SIZE, channels: 4 } })
        .png()
        .toFile(path.join(outHeads, `${hairId}.png`));
      await sharp(bangsOut, { raw: { width: HEAD_SIZE, height: HEAD_SIZE, channels: 4 } })
        .png()
        .toFile(path.join(outBangs, `${hairId}.png`));
    }

    // 2. Process all 9 Expressions into canonical 180x180 feathered face overlays!
    for (const exprId of CATALOG[gender].exprs) {
      const eImg = await loadPng(path.join(CHAR_DIR, gender, 'expressions', `${exprId}.png`));
      const rawLm = detectEyeLandmarks(eImg);
      const eLm = {
        ...rawLm,
        eyeDist: Math.abs(rawLm.eyeDist - refLm.eyeDist) > 5 ? refLm.eyeDist : rawLm.eyeDist,
      };
      const exprBangs = buildTopBangsMask(eImg, eLm);

      const scale = CANON_EYE_DIST / eLm.eyeDist;
      const faceOut = Buffer.alloc(HEAD_SIZE * HEAD_SIZE * 4);

      const rx = CANON_EYE_DIST * 0.98;
      const topY = CANON_EYE_Y - CANON_EYE_DIST * 0.52;
      const botY = CANON_EYE_Y + CANON_EYE_DIST * 1.05;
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

          const [sr, sg, sb, sa] = sampleBilinear(eImg, sx, sy);
          if (sa < 140) continue;
          if (r2 > 0.66 && isBrownHairPixel(sr, sg, sb, sa)) continue;

          let weight = 1.0;
          const dist = Math.sqrt(r2);
          if (dist > 0.76) {
            const t = (dist - 0.76) / 0.24;
            weight = 0.5 * (1 + Math.cos(Math.PI * t));
          }

          const dstI = (y * HEAD_SIZE + x) * 4;
          faceOut[dstI] = Math.round(sr);
          faceOut[dstI + 1] = Math.round(sg);
          faceOut[dstI + 2] = Math.round(sb);
          faceOut[dstI + 3] = Math.round(sa * weight);
        }
      }

      await sharp(faceOut, { raw: { width: HEAD_SIZE, height: HEAD_SIZE, channels: 4 } })
        .png()
        .toFile(path.join(outFaces, `${exprId}.png`));
    }
  }
  console.log('Built canonical modular head, face, and bangs textures!');
}

// ===================== 2. CHIBI OUTFIT, LIMB & SHOE SVG GENERATOR =====================

const OUTFIT_STYLES = {
  male: {
    casual: {
      shirt: '#F8FAFC', shirtShadow: '#E2E8F0', trim: '#2563EB',
      sleeveType: 'short', sleeve: '#2563EB', sleeveTrim: '#FFFFFF',
      shorts: '#1D4ED8', shortsShadow: '#1E3A8A', stripe: '#FFFFFF',
      detail: 'leaf',
    },
    sports: {
      shirt: '#38BDF8', shirtShadow: '#0284C7', trim: '#1E3A8A',
      sleeveType: 'short', sleeve: '#0284C7', sleeveTrim: '#FACC15',
      shorts: '#1D4ED8', shortsShadow: '#1E3A8A', stripe: '#38BDF8',
      detail: 'sportStar',
    },
    hoodie: {
      shirt: '#EF4444', shirtShadow: '#DC2626', trim: '#B91C1C',
      sleeveType: 'long', sleeve: '#EF4444', sleeveTrim: '#B91C1C',
      shorts: '#1E293B', shortsShadow: '#0F172A', stripe: '#94A3B8',
      detail: 'hoodie',
    },
    'school-uniform': {
      shirt: '#FFFFFF', shirtShadow: '#E2E8F0', trim: '#CBD5E1',
      sleeveType: 'short', sleeve: '#FFFFFF', sleeveTrim: '#CBD5E1',
      shorts: '#334155', shortsShadow: '#1E293B', stripe: '',
      detail: 'tie',
    },
    adventure: {
      shirt: '#65A30D', shirtShadow: '#4D7C0F', trim: '#FACC15',
      sleeveType: 'long', sleeve: '#65A30D', sleeveTrim: '#3F6212',
      shorts: '#44403C', shortsShadow: '#292524', stripe: '#A8A29E',
      detail: 'vest',
    },
    winter: {
      shirt: '#3B82F6', shirtShadow: '#2563EB', trim: '#1E3A8A',
      sleeveType: 'long', sleeve: '#3B82F6', sleeveTrim: '#1D4ED8',
      shorts: '#1E293B', shortsShadow: '#0F172A', stripe: '#60A5FA',
      detail: 'puffer',
    },
  },
  female: {
    casual: {
      shirt: '#F472B6', shirtShadow: '#EC4899', trim: '#DB2777',
      sleeveType: 'short', sleeve: '#F472B6', sleeveTrim: '#FBCFE8',
      shorts: '#7C3AED', shortsShadow: '#5B21B6', stripe: '#FFFFFF',
      detail: 'heart',
    },
    'yellow-hoodie': {
      shirt: '#FBBF24', shirtShadow: '#F59E0B', trim: '#D97706',
      sleeveType: 'long', sleeve: '#FBBF24', sleeveTrim: '#FEF3C7',
      shorts: '#6D28D9', shortsShadow: '#4C1D95', stripe: '#DDD6FE',
      detail: 'hoodie',
    },
    'blue-sport': {
      shirt: '#FFFFFF', shirtShadow: '#E2E8F0', trim: '#2563EB',
      sleeveType: 'short', sleeve: '#2563EB', sleeveTrim: '#93C5FD',
      shorts: '#2563EB', shortsShadow: '#1D4ED8', stripe: '#FFFFFF',
      detail: 'raglan',
    },
    'pink-dress': {
      shirt: '#F9A8D4', shirtShadow: '#F472B6', trim: '#DB2777',
      sleeveType: 'short', sleeve: '#F9A8D4', sleeveTrim: '#DB2777',
      shorts: '#F472B6', shortsShadow: '#DB2777', stripe: '',
      detail: 'dress',
    },
    'purple-hoodie': {
      shirt: '#C084FC', shirtShadow: '#A855F7', trim: '#7E22CE',
      sleeveType: 'long', sleeve: '#C084FC', sleeveTrim: '#F3E8FF',
      shorts: '#F8FAFC', shortsShadow: '#CBD5E1', stripe: '#C084FC',
      detail: 'hoodie',
    },
    'green-sport': {
      shirt: '#FFFFFF', shirtShadow: '#E2E8F0', trim: '#16A34A',
      sleeveType: 'short', sleeve: '#22C55E', sleeveTrim: '#BBF7D0',
      shorts: '#15803D', shortsShadow: '#166534', stripe: '#FFFFFF',
      detail: 'raglan',
    },
  },
};

const SHOE_STYLES = {
  male: {
    sneakers: { main: '#2563EB', accent: '#FFFFFF', sole: '#F8FAFC', type: 'sneaker' },
    'sports-shoes': { main: '#EF4444', accent: '#FFFFFF', sole: '#F8FAFC', type: 'sneaker' },
    boots: { main: '#B45309', accent: '#78350F', sole: '#451A03', type: 'boot' },
    sandals: { main: '#2563EB', accent: '#FAD4BA', sole: '#92400E', type: 'sandal' },
    'high-tops': { main: '#1E293B', accent: '#FFFFFF', sole: '#F8FAFC', type: 'hightop' },
    'slip-ons': { main: '#334155', accent: '#94A3B8', sole: '#F8FAFC', type: 'slipon' },
  },
  female: {
    'pink-sneakers': { main: '#EC4899', accent: '#FFFFFF', sole: '#FCE7F3', type: 'sneaker' },
    'blue-sneakers': { main: '#3B82F6', accent: '#FFFFFF', sole: '#F8FAFC', type: 'sneaker' },
    'purple-high-tops': { main: '#7C3AED', accent: '#FFFFFF', sole: '#F8FAFC', type: 'hightop' },
    'pink-sandals': { main: '#F472B6', accent: '#FAD4BA', sole: '#FBCFE8', type: 'sandal' },
    'black-flats': { main: '#1E293B', accent: '#FAD4BA', sole: '#0F172A', type: 'flat' },
    'sport-shoes': { main: '#F8FAFC', accent: '#2563EB', sole: '#CBD5E1', type: 'sneaker' },
  },
};

function renderTorsoSvg(style, bodyState) {
  // Canvas 140 x 130; Neck anchor = (70, 20), Hip center = (70, 96)
  const wScale = bodyState === 'obesity' ? 1.44 : bodyState === 'medium' ? 1.2 : 1.0;
  const bellyBulge = bodyState === 'obesity' ? 18 : bodyState === 'medium' ? 8 : 0;

  const topHalf = 22 * (1 + (wScale - 1) * 0.45);
  const midHalf = 26 * wScale;
  const botHalf = 25 * (1 + (wScale - 1) * 0.82);

  // Facing 3/4 right -> front belly bulges slightly more on +X (right side)
  const leftX = 70 - midHalf + bellyBulge * 0.15;
  const rightX = 70 + midHalf + bellyBulge * 0.55;
  const topLX = 70 - topHalf;
  const topRX = 70 + topHalf;
  const botLX = 70 - botHalf;
  const botRX = 70 + botHalf + bellyBulge * 0.25;

  const emblemX = 74 + bellyBulge * 0.28;

  let detailSvg = '';
  if (style.detail === 'leaf') {
    detailSvg = `
      <path d="M ${emblemX} 54 C ${emblemX - 9} 48, ${emblemX - 8} 40, ${emblemX} 44 C ${emblemX + 2} 48, ${emblemX + 1} 52, ${emblemX} 54 Z" fill="#22C55E" stroke="${INK}" stroke-width="1.6"/>
      <path d="M ${emblemX + 1} 54 C ${emblemX + 10} 48, ${emblemX + 10} 39, ${emblemX + 2} 43 C ${emblemX} 47, ${emblemX + 1} 52, ${emblemX + 1} 54 Z" fill="#4ADE80" stroke="${INK}" stroke-width="1.6"/>
    `;
  } else if (style.detail === 'heart') {
    detailSvg = `
      <path d="M ${emblemX} 55 C ${emblemX - 11} 47, ${emblemX - 6} 38, ${emblemX} 43 C ${emblemX + 6} 38, ${emblemX + 11} 47, ${emblemX} 55 Z" fill="#FFFFFF" stroke="${INK}" stroke-width="1.6"/>
    `;
  } else if (style.detail === 'sportStar') {
    detailSvg = `
      <circle cx="${emblemX}" cy="48" r="7" fill="#FACC15" stroke="${INK}" stroke-width="1.8"/>
    `;
  } else if (style.detail === 'hoodie') {
    detailSvg = `
      <path d="M ${botLX + 10} 82 L ${botLX + 15} 67 L ${botRX - 13} 67 L ${botRX - 8} 82 Z" fill="${style.shirtShadow}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <line x1="67" y1="27" x2="66" y2="45" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="77" y1="27" x2="78" y2="45" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
    `;
  } else if (style.detail === 'tie') {
    detailSvg = `
      <polygon points="64,24 72,31 66,35 61,27" fill="#FFFFFF" stroke="${INK}" stroke-width="2"/>
      <polygon points="80,24 72,31 78,35 83,27" fill="#FFFFFF" stroke="${INK}" stroke-width="2"/>
      <polygon points="72,30 77,36 74,64 70,69 66,64 68,36" fill="#1E3A8A" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    `;
  } else if (style.detail === 'vest') {
    detailSvg = `
      <rect x="65" y="25" width="16" height="58" fill="#FACC15" stroke="${INK}" stroke-width="2"/>
      <rect x="${topLX + 4}" y="48" width="11" height="12" rx="2" fill="${style.shirtShadow}" stroke="${INK}" stroke-width="1.8"/>
    `;
  } else if (style.detail === 'puffer') {
    detailSvg = `
      <line x1="${leftX + 4}" y1="45" x2="${rightX - 4}" y2="45" stroke="${INK}" stroke-width="2" opacity="0.55"/>
      <line x1="${leftX + 3}" y1="64" x2="${rightX - 3}" y2="64" stroke="${INK}" stroke-width="2" opacity="0.55"/>
      <line x1="${emblemX}" y1="25" x2="${emblemX}" y2="85" stroke="${INK}" stroke-width="2.4"/>
    `;
  } else if (style.detail === 'dress') {
    detailSvg = `
      <path d="M ${botLX - 8} 105 L ${botLX + 4} 72 L ${botRX - 4} 72 L ${botRX + 10} 105 Z" fill="${style.shorts}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <line x1="65" y1="78" x2="62" y2="103" stroke="${INK}" stroke-width="1.8" opacity="0.5"/>
      <line x1="78" y1="78" x2="82" y2="103" stroke="${INK}" stroke-width="1.8" opacity="0.5"/>
      <rect x="${botLX + 3}" y="68" width="${botRX - botLX - 6}" height="6" rx="3" fill="${style.trim}" stroke="${INK}" stroke-width="2"/>
      <circle cx="${emblemX}" cy="71" r="4.5" fill="${style.trim}" stroke="${INK}" stroke-width="2"/>
    `;
  } else if (style.detail === 'raglan') {
    detailSvg = `
      <path d="M ${topLX} 27 Q 72 34 ${topRX} 27" fill="none" stroke="${style.trim}" stroke-width="4.5" stroke-linecap="round"/>
    `;
  }

  const pelvisSvg = style.detail === 'dress' ? '' : `
    <path d="M ${botLX + 1} 79 L ${botRX - 1} 79 C ${botRX + 1} 95, ${botRX - 4} 104, 72 104 C ${botLX + 4} 104, ${botLX - 1} 95, ${botLX + 1} 79 Z"
          fill="${style.shorts}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="130" viewBox="0 0 140 130">
    <!-- Neck -->
    <rect x="63" y="10" width="14" height="16" rx="5" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
    ${pelvisSvg}
    <!-- Shirt Torso -->
    <path d="M ${topLX} 25
             Q 70 20 ${topRX} 25
             C ${rightX + 3} 44, ${rightX + 4} 68, ${botRX} 84
             Q 72 ${88 + bellyBulge * 0.25} ${botLX} 84
             C ${leftX - 3} 68, ${leftX - 2} 44, ${topLX} 25 Z"
          fill="${style.shirt}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
    <!-- Subtle left-side shading for 3D chibi volume -->
    <path d="M ${topLX + 2} 27 C ${leftX} 45, ${leftX} 67, ${botLX + 3} 82 L ${botLX + 11} 83 C ${leftX + 8} 66, ${leftX + 8} 45, ${topLX + 10} 26 Z"
          fill="${style.shirtShadow}" opacity="0.55"/>
    <!-- Collar Rim -->
    <path d="M 61 23 Q 70 30 80 23" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    ${detailSvg}
  </svg>`;
}

function renderArmUpperSvg(style) {
  // 44 x 60; Shoulder pivot = (22, 14), Elbow joint = (22, 46)
  const fill = style.sleeve;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="60" viewBox="0 0 44 60">
    ${style.sleeveType === 'short' ? `
      <!-- Bare lower bicep under short sleeve -->
      <rect x="13" y="26" width="18" height="24" rx="9" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
      <!-- Short Sleeve -->
      <path d="M 11 14 C 11 5, 33 5, 33 14 L 34 33 Q 22 36 10 33 Z" fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <line x1="11" y1="30" x2="33" y2="30" stroke="${style.sleeveTrim}" stroke-width="2.5"/>
    ` : `
      <!-- Full Upper Long Sleeve -->
      <rect x="11" y="6" width="22" height="44" rx="11" fill="${fill}" stroke="${INK}" stroke-width="3"/>
    `}
  </svg>`;
}

function renderArmLowerSvg(style) {
  // 44 x 64; Elbow pivot = (22, 12), Hand center = (22, 48)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="64" viewBox="0 0 44 64">
    ${style.sleeveType === 'long' ? `
      <!-- Chibi Hand -->
      <circle cx="23" cy="48" r="9.5" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
      <!-- Long Forearm Sleeve (seamless elbow cap) -->
      <rect x="12" y="3" width="20" height="39" rx="9.5" fill="${style.sleeve}" stroke="${INK}" stroke-width="3"/>
      <circle cx="22" cy="12" r="8.2" fill="${style.sleeve}"/>
      <rect x="12" y="36" width="20" height="6" rx="2" fill="${style.sleeveTrim}" stroke="${INK}" stroke-width="2.4"/>
    ` : `
      <!-- Bare Forearm + Cute Chibi Fist (seamless skin elbow) -->
      <circle cx="23" cy="46" r="9.5" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
      <rect x="13" y="4" width="18" height="38" rx="9" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
      <circle cx="22" cy="12" r="7.5" fill="${SKIN}"/>
      <circle cx="22.5" cy="41" r="7.2" fill="${SKIN}"/>
      <path d="M 20 45 Q 25 45 26 49" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    `}
  </svg>`;
}

function renderLegUpperSvg(style) {
  // 52 x 66; Hip pivot = (26, 14), Knee joint = (26, 50)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="66" viewBox="0 0 52 66">
    <!-- Thigh skin (open bottom skin cap overlaps knee seamlessly!) -->
    <path d="M 15 26 L 15 50 C 15 56, 37 56, 37 50 L 37 26 Z" fill="${SKIN}"/>
    <line x1="15" y1="26" x2="15" y2="49" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <line x1="37" y1="26" x2="37" y2="49" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <!-- Shorts leg -->
    <path d="M 12 12 C 12 3, 40 3, 40 12 L 41 38 Q 26 41 11 38 Z" fill="${style.shorts}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    ${style.stripe ? `<line x1="28" y1="12" x2="28" y2="37" stroke="${style.stripe}" stroke-width="3"/>` : ''}
  </svg>`;
}

function renderLegLowerSvg() {
  // 48 x 64; Knee pivot = (24, 12), Ankle pivot = (24, 50)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="64" viewBox="0 0 48 64">
    <!-- Shin skin (clean seamless knee cap) -->
    <rect x="14" y="4" width="20" height="34" rx="9.5" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
    <circle cx="24" cy="12" r="8.4" fill="${SKIN}"/>
    <!-- Crisp White Athletic Crew Sock -->
    <path d="M 14 31 L 34 31 L 34 52 C 34 56, 14 56, 14 52 Z" fill="#FFFFFF" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <line x1="15" y1="35" x2="33" y2="35" stroke="#94A3B8" stroke-width="2"/>
  </svg>`;
}

function renderShoeSvg(shoe) {
  // 68 x 42; Right-facing chibi shoe! Ankle pivot = (22, 14), Sole bottom = y:37
  if (shoe.type === 'sandal') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="68" height="42" viewBox="0 0 68 42">
      <ellipse cx="34" cy="26" rx="22" ry="9" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
      <rect x="11" y="30" width="47" height="7" rx="3.5" fill="${shoe.sole}" stroke="${INK}" stroke-width="3"/>
      <rect x="17" y="16" width="9" height="16" rx="3" fill="${shoe.main}" stroke="${INK}" stroke-width="2.6"/>
      <rect x="36" y="18" width="10" height="14" rx="3" fill="${shoe.main}" stroke="${INK}" stroke-width="2.6"/>
    </svg>`;
  }
  if (shoe.type === 'boot' || shoe.type === 'hightop') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="68" height="42" viewBox="0 0 68 42">
      <path d="M 12 8 L 31 8 L 34 18 C 46 18, 58 23, 58 31 L 12 31 Z" fill="${shoe.main}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="22" cy="21" r="5" fill="${shoe.accent}" opacity="0.9"/>
      <line x1="33" y1="14" x2="39" y2="14" stroke="${shoe.accent}" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="36" y1="19" x2="43" y2="19" stroke="${shoe.accent}" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="10" y="30" width="50" height="7" rx="3.5" fill="${shoe.sole}" stroke="${INK}" stroke-width="3"/>
    </svg>`;
  }
  if (shoe.type === 'flat') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="68" height="42" viewBox="0 0 68 42">
      <ellipse cx="33" cy="24" rx="20" ry="8" fill="#FFFFFF" stroke="${INK}" stroke-width="2.5"/>
      <path d="M 11 22 C 11 32, 22 33, 35 33 L 58 33 C 59 24, 49 20, 42 22 C 36 27, 22 27, 17 20 Z" fill="${shoe.main}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <line x1="29" y1="18" x2="33" y2="27" stroke="${shoe.main}" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="11" y="32" width="48" height="5" rx="2.5" fill="${shoe.sole}" stroke="${INK}" stroke-width="2.6"/>
    </svg>`;
  }
  // Default athletic sneaker / slip-on
  return `<svg xmlns="http://www.w3.org/2000/svg" width="68" height="42" viewBox="0 0 68 42">
    <path d="M 12 15 Q 22 12 31 14 L 44 20 C 54 21, 59 25, 59 31 L 12 31 Z" fill="${shoe.main}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <!-- Sneaker side stripe & laces -->
    <path d="M 24 28 L 33 20 L 41 25" fill="none" stroke="${shoe.accent}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${shoe.type === 'sneaker' ? `
      <line x1="33" y1="16" x2="38" y2="14" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="38" y1="19" x2="43" y2="17" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
    ` : ''}
    <rect x="10" y="30" width="50" height="7" rx="3.5" fill="${shoe.sole}" stroke="${INK}" stroke-width="3"/>
  </svg>`;
}

async function saveSvgAsPng(svgStr, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp(Buffer.from(svgStr)).png().toFile(outPath);
}

async function buildOutfitAndShoeRigParts() {
  for (const gender of ['male', 'female']) {
    const outfits = OUTFIT_STYLES[gender];
    for (const [outfitId, style] of Object.entries(outfits)) {
      for (const bodyState of ['healthy', 'medium', 'obesity']) {
        await saveSvgAsPng(
          renderTorsoSvg(style, bodyState),
          path.join(RIG_DIR, gender, 'torsos', `${outfitId}-${bodyState}.png`)
        );
      }
      await saveSvgAsPng(
        renderArmUpperSvg(style),
        path.join(RIG_DIR, gender, 'arms', `${outfitId}-upper.png`)
      );
      await saveSvgAsPng(
        renderArmLowerSvg(style),
        path.join(RIG_DIR, gender, 'arms', `${outfitId}-lower.png`)
      );
      await saveSvgAsPng(
        renderLegUpperSvg(style),
        path.join(RIG_DIR, gender, 'legs', `${outfitId}-upper.png`)
      );
    }
    await saveSvgAsPng(
      renderLegLowerSvg(),
      path.join(RIG_DIR, gender, 'legs', `lower.png`)
    );

    const shoes = SHOE_STYLES[gender];
    for (const [shoeId, shoeStyle] of Object.entries(shoes)) {
      await saveSvgAsPng(
        renderShoeSvg(shoeStyle),
        path.join(RIG_DIR, gender, 'shoes', `${shoeId}.png`)
      );
    }
  }
  console.log('Built all outfit torsos (3 body states each), articulated limbs, and right-facing shoes!');
}

// ===================== 3. REAL BIOMECHANICAL POSE SOLVER & ANIMATED GIF RENDERER =====================

const DEG = Math.PI / 180;

/**
 * Computes articulated chibi pose for t in [0, 1) (seamless 1-cycle loop!)
 */
function evaluateExercisePose(exercise, t) {
  const phi = t * Math.PI * 2;

  if (exercise === 'standing') {
    const b = Math.sin(phi);
    return {
      hipX: 0,
      hipY: -b * 2.2,
      torsoRot: 1.5,
      headRot: b * 1.8,
      nearLeg: { thigh: 4, knee: 2, ankle: -4 },
      farLeg: { thigh: -5, knee: 2, ankle: 3 },
      nearArm: { shoulder: 7 + b * 3, elbow: -14 },
      farArm: { shoulder: -6 - b * 3, elbow: -14 },
    };
  }

  if (exercise === 'walking') {
    // True 2-step alternating human walk cycle!
    const solveWalkLeg = (a) => {
      // cos(a) = +1 -> front contact (thigh = -30 deg)
      // cos(a) = -1 -> back push-off (thigh = +26 deg)
      const c = Math.cos(a);
      const s = Math.sin(a);
      const thigh = -28 * c - 2;

      // Knee bends smoothly during swing phase (s < 0: moving from back to front!)
      // Plus subtle weight-acceptance flexion right after heel strike (s > 0.3)
      let knee = 5;
      if (s < 0) {
        // Swing phase: lift foot cleanly over ground!
        knee = 5 + Math.pow(-s, 0.85) * 44;
      } else {
        // Stance phase: slight cushion flexion at mid-stance
        knee = 4 + Math.sin(a) * 8;
      }

      // Ankle: slight dorsiflexion at heel strike, plantar push-off at back
      const ankle = -thigh * 0.45 - knee * 0.35;
      return { thigh, knee, ankle };
    };

    const solveWalkArm = (a) => {
      const c = Math.cos(a);
      const shoulder = -24 * c + 3;
      const elbow = -16 - Math.max(0, c) * 14;
      return { shoulder, elbow };
    };

    // Pelvis bobs twice per full gait cycle (lowest at double-support, highest at mid-stance)
    const hipY = -Math.abs(Math.sin(phi)) * 6 + 2;
    return {
      hipX: 0,
      hipY,
      torsoRot: 4.5 + Math.sin(phi * 2) * 1.2,
      headRot: -2 + Math.sin(phi * 2) * 1.8,
      nearLeg: solveWalkLeg(phi),
      farLeg: solveWalkLeg(phi + Math.PI),
      nearArm: solveWalkArm(phi + Math.PI),
      farArm: solveWalkArm(phi),
    };
  }

  if (exercise === 'running') {
    // True 2-step athletic run cycle with flight phase & high knee recovery!
    const solveRunLeg = (a) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const thigh = -44 * c + 3;

      let knee = 12;
      if (s < 0) {
        // Swing recovery: heel kicks high behind glutes!
        knee = 14 + Math.pow(-s, 0.78) * 68;
      } else {
        // Stance absorption -> powerful push-off extension
        knee = 10 + Math.sin(a) * 16;
      }
      const ankle = -thigh * 0.35 - knee * 0.25 + 6;
      return { thigh, knee, ankle };
    };

    const solveRunArm = (a) => {
      const c = Math.cos(a);
      return {
        shoulder: -38 * c + 10,
        elbow: -68 - 14 * c,
      };
    };

    const flight = Math.pow(Math.abs(Math.sin(phi)), 0.8);
    return {
      hipX: 0,
      hipY: -flight * 15 + 4,
      torsoRot: 13 + Math.sin(phi * 2) * 2.2,
      headRot: -7 + Math.sin(phi * 2) * 2.5,
      nearLeg: solveRunLeg(phi),
      farLeg: solveRunLeg(phi + Math.PI),
      nearArm: solveRunArm(phi + Math.PI),
      farArm: solveRunArm(phi),
    };
  }

  if (exercise === 'jumping') {
    // Real crouch -> parabolic star-jump with overhead arm sweep -> soft landing!
    if (t < 0.22) {
      const p = Math.sin((t / 0.22) * Math.PI);
      return {
        hipX: 0,
        hipY: p * 10,
        torsoRot: 6 * p,
        headRot: -4 * p,
        nearLeg: { thigh: -18 * p + 3, knee: 36 * p + 2, ankle: -16 * p },
        farLeg: { thigh: -14 * p - 3, knee: 34 * p + 2, ankle: -16 * p },
        nearArm: { shoulder: 22 * p + 6, elbow: -26 * p - 12 },
        farArm: { shoulder: 18 * p - 4, elbow: -26 * p - 12 },
      };
    }
    if (t < 0.78) {
      const u = (t - 0.22) / 0.56;
      const arc = 4 * u * (1 - u);
      return {
        hipX: 0,
        hipY: -arc * 38,
        torsoRot: -3 * arc,
        headRot: -5 * arc,
        nearLeg: { thigh: -28 * arc + 3, knee: 16 * arc + 2, ankle: 12 * arc },
        farLeg: { thigh: 24 * arc - 3, knee: 18 * arc + 2, ankle: 14 * arc },
        nearArm: { shoulder: -145 * arc + 6, elbow: -16 },
        farArm: { shoulder: -132 * arc - 4, elbow: -16 },
      };
    }
    const p = Math.sin(((t - 0.78) / 0.22) * Math.PI);
    return {
      hipX: 0,
      hipY: p * 11,
      torsoRot: 7 * p,
      headRot: -3 * p,
      nearLeg: { thigh: -20 * p + 3, knee: 38 * p + 2, ankle: -18 * p },
      farLeg: { thigh: -16 * p - 3, knee: 36 * p + 2, ankle: -18 * p },
      nearArm: { shoulder: 18 * p + 6, elbow: -24 * p - 12 },
      farArm: { shoulder: 14 * p - 4, elbow: -24 * p - 12 },
    };
  }

  // stretching: planted wide stance, smooth side-to-side overhead stretch!
  const raw = Math.sin(phi);
  const s = Math.sign(raw) * Math.pow(Math.abs(raw), 0.75);
  const pos = Math.max(0, s);
  const neg = Math.max(0, -s);

  return {
    hipX: s * 3,
    hipY: Math.abs(s) * 2,
    torsoRot: s * 15,
    headRot: s * 9,
    nearLeg: { thigh: 14 - s * 4, knee: 3, ankle: -12 + s * 3 },
    farLeg: { thigh: -15 - s * 4, knee: 3, ankle: 13 + s * 3 },
    nearArm:
      pos > 0
        ? { shoulder: 8 - pos * 156, elbow: -14 - pos * 18 }
        : { shoulder: 8 + neg * 18, elbow: -14 - neg * 36 },
    farArm:
      neg > 0
        ? { shoulder: -6 - neg * 144, elbow: -14 - neg * 18 }
        : { shoulder: -6 + pos * 20, elbow: -14 - pos * 34 },
  };
}

function fileToDataUri(filePath) {
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:image/png;base64,${b64}`;
}

/**
 * Renders one crisp 240x280 frame of the articulated chibi character via SVG (using exact head PNGs + chibi rig!)
 */
function renderCharacterFrameSvg(gender, partsDataUri, pose) {
  // Ground baseline at y = 282, Hip base at (120, 202) on 240x304 canvas (plenty of jump headroom!)
  const baseHipX = 120 + pose.hipX;
  const baseHipY = 202 + pose.hipY;

  // Joint lengths (matching chibi 2.3-head proportions!)
  const THIGH_LEN = 35;
  const SHIN_LEN = 37;
  const UPPER_ARM_LEN = 31;

  // Torso pivot is at hip (70, 96 in 140x130 torso image), neck is (70, 22) -> 74px above hip!
  const tr = pose.torsoRot * DEG;
  const neckX = baseHipX + Math.sin(tr) * 74;
  const neckY = baseHipY - Math.cos(tr) * 74;

  const nearShoulderX = baseHipX + Math.sin(tr) * 62 - Math.cos(tr) * 14;
  const nearShoulderY = baseHipY - Math.cos(tr) * 62 - Math.sin(tr) * 14;

  const farShoulderX = baseHipX + Math.sin(tr) * 62 + Math.cos(tr) * 15;
  const farShoulderY = baseHipY - Math.cos(tr) * 62 + Math.sin(tr) * 15;

  const nearHipX = baseHipX - 7;
  const nearHipY = baseHipY + 2;
  const farHipX = baseHipX + 8;
  const farHipY = baseHipY + 1;

  const drawLeg = (hipX, hipY, leg, isFar) => {
    const a1 = leg.thigh * DEG;
    const kneeX = hipX - Math.sin(a1) * THIGH_LEN;
    const kneeY = hipY + Math.cos(a1) * THIGH_LEN;

    const a2 = (leg.thigh + leg.knee) * DEG;
    const ankleX = kneeX - Math.sin(a2) * SHIN_LEN;
    const ankleY = kneeY + Math.cos(a2) * SHIN_LEN;

    const footDeg = leg.thigh + leg.knee + leg.ankle;
    const filterAttr = isFar ? 'filter="url(#farShade)"' : '';

    return `
      <g ${filterAttr}>
        <!-- Shin + Sock -->
        <g transform="translate(${kneeX.toFixed(2)}, ${kneeY.toFixed(2)}) rotate(${(leg.thigh + leg.knee).toFixed(2)})">
          <image href="${partsDataUri.legLower}" x="-24" y="-12" width="48" height="64"/>
        </g>
        <!-- Thigh + Shorts -->
        <g transform="translate(${hipX.toFixed(2)}, ${hipY.toFixed(2)}) rotate(${leg.thigh.toFixed(2)})">
          <image href="${partsDataUri.legUpper}" x="-26" y="-14" width="52" height="66"/>
        </g>
        <!-- Right-facing Shoe -->
        <g transform="translate(${ankleX.toFixed(2)}, ${ankleY.toFixed(2)}) rotate(${footDeg.toFixed(2)})">
          <image href="${partsDataUri.shoe}" x="-22" y="-14" width="68" height="42"/>
        </g>
      </g>
    `;
  };

  const drawArm = (shX, shY, arm, isFar) => {
    const sDeg = pose.torsoRot + arm.shoulder;
    const a1 = sDeg * DEG;
    const elbowX = shX - Math.sin(a1) * UPPER_ARM_LEN;
    const elbowY = shY + Math.cos(a1) * UPPER_ARM_LEN;
    const fDeg = sDeg + arm.elbow;
    const filterAttr = isFar ? 'filter="url(#farShade)"' : '';

    return `
      <g ${filterAttr}>
        <g transform="translate(${shX.toFixed(2)}, ${shY.toFixed(2)}) rotate(${sDeg.toFixed(2)})">
          <image href="${partsDataUri.armUpper}" x="-22" y="-14" width="44" height="60"/>
        </g>
        <g transform="translate(${elbowX.toFixed(2)}, ${elbowY.toFixed(2)}) rotate(${fDeg.toFixed(2)})">
          <image href="${partsDataUri.armLower}" x="-22" y="-12" width="44" height="64"/>
        </g>
      </g>
    `;
  };

  // Ground shadow scales inversely with air height
  const lift = Math.max(0, -pose.hipY);
  const shadowRx = Math.max(22, 46 - lift * 0.55);
  const shadowOp = Math.max(0.12, 0.26 - lift * 0.003);

  // Head scale: canonical 180x180 head drawn at 0.78x -> 140x140 chibi head, chin pivot (90, 137) -> (70.2, 106.8)
  const headDeg = pose.torsoRot * 0.35 + pose.headRot;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="304" viewBox="0 0 240 304">
    <defs>
      <filter id="farShade">
        <feComponentTransfer>
          <feFuncR type="linear" slope="0.88"/>
          <feFuncG type="linear" slope="0.88"/>
          <feFuncB type="linear" slope="0.91"/>
        </feComponentTransfer>
      </filter>
    </defs>

    <!-- Contact ground shadow -->
    <ellipse cx="120" cy="281" rx="${shadowRx.toFixed(1)}" ry="9" fill="#0F172A" opacity="${shadowOp.toFixed(2)}"/>

    <!-- 1. Far Arm -->
    ${drawArm(farShoulderX, farShoulderY, pose.farArm, true)}

    <!-- 2. Far Leg -->
    ${drawLeg(farHipX, farHipY, pose.farLeg, true)}

    <!-- 3. Torso -->
    <g transform="translate(${baseHipX.toFixed(2)}, ${baseHipY.toFixed(2)}) rotate(${pose.torsoRot.toFixed(2)})">
      <image href="${partsDataUri.torso}" x="-70" y="-96" width="140" height="130"/>
    </g>

    <!-- 4. Near Leg -->
    ${drawLeg(nearHipX, nearHipY, pose.nearLeg, false)}

    <!-- 5. Near Arm -->
    ${drawArm(nearShoulderX, nearShoulderY, pose.nearArm, false)}

    <!-- 6. Authentic Illustrated Chibi Head (Hair + Expression + Bangs) -->
    <g transform="translate(${neckX.toFixed(2)}, ${(neckY + 4).toFixed(2)}) rotate(${headDeg.toFixed(2)}) scale(0.76)">
      <image href="${partsDataUri.head}" x="-90" y="-137" width="180" height="180"/>
      <image href="${partsDataUri.face}" x="-90" y="-137" width="180" height="180"/>
      <image href="${partsDataUri.bangs}" x="-90" y="-137" width="180" height="180"/>
    </g>
  </svg>`;
}

async function generateExerciseGifs() {
  const DEFAULTS = {
    male: { hair: 'messy', face: 'happy', outfit: 'casual', shoe: 'sneakers', runFace: 'excited' },
    female: { hair: 'ponytail', face: 'happy', outfit: 'casual', shoe: 'pink-sneakers', runFace: 'excited' },
  };

  const EXERCISES = [
    { id: 'standing', frames: 14, delayMs: 80 },
    { id: 'walking', frames: 16, delayMs: 55 },
    { id: 'running', frames: 16, delayMs: 42 },
    { id: 'jumping', frames: 16, delayMs: 55 },
    { id: 'stretching', frames: 16, delayMs: 70 },
  ];

  const verifyStripComposites = [];
  let stripRow = 0;

  for (const gender of ['male', 'female']) {
    const def = DEFAULTS[gender];
    const baseParts = {
      head: fileToDataUri(path.join(RIG_DIR, gender, 'heads', `${def.hair}.png`)),
      bangs: fileToDataUri(path.join(RIG_DIR, gender, 'bangs', `${def.hair}.png`)),
      faceHappy: fileToDataUri(path.join(RIG_DIR, gender, 'faces', `${def.face}.png`)),
      faceExcited: fileToDataUri(path.join(RIG_DIR, gender, 'faces', `${def.runFace}.png`)),
      torso: fileToDataUri(path.join(RIG_DIR, gender, 'torsos', `${def.outfit}-healthy.png`)),
      armUpper: fileToDataUri(path.join(RIG_DIR, gender, 'arms', `${def.outfit}-upper.png`)),
      armLower: fileToDataUri(path.join(RIG_DIR, gender, 'arms', `${def.outfit}-lower.png`)),
      legUpper: fileToDataUri(path.join(RIG_DIR, gender, 'legs', `${def.outfit}-upper.png`)),
      legLower: fileToDataUri(path.join(RIG_DIR, gender, 'legs', `lower.png`)),
      shoe: fileToDataUri(path.join(RIG_DIR, gender, 'shoes', `${def.shoe}.png`)),
    };

    for (const ex of EXERCISES) {
      const W = 240;
      const H = 304;
      const N = ex.frames;
      const stripRaw = Buffer.alloc(W * H * N * 4);
      const parts = {
        ...baseParts,
        face: ex.id === 'running' || ex.id === 'jumping' ? baseParts.faceExcited : baseParts.faceHappy,
      };

      for (let f = 0; f < N; f++) {
        const t = f / N;
        const pose = evaluateExercisePose(ex.id, t);
        const svg = renderCharacterFrameSvg(gender, parts, pose);
        const { data } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        data.copy(stripRaw, f * W * H * 4);

        // Save 8 evenly-spaced frames of walking & running to verification contact sheet!
        if ((ex.id === 'walking' || ex.id === 'running' || ex.id === 'jumping') && f % 2 === 0) {
          const col = f / 2;
          const thumb = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
            .resize(110, 128, { fit: 'inside' })
            .png()
            .toBuffer();
          verifyStripComposites.push({
            input: thumb,
            left: col * 116 + 4,
            top: stripRow * 134 + 4,
          });
        }
      }

      if (ex.id === 'walking' || ex.id === 'running' || ex.id === 'jumping') {
        stripRow++;
      }

      const outGif = path.join(CHAR_DIR, gender, 'exercises', `${ex.id}.gif`);
      await sharp(stripRaw, {
        raw: { width: W, height: H * N, channels: 4, pageHeight: H },
      })
        .gif({
          loop: 0,
          delay: Array(N).fill(ex.delayMs),
        })
        .toFile(outGif);

      console.log(`Generated ${outGif} (${N} frames @ ${ex.delayMs}ms)`);
    }
  }

  // Save visual verification strip of Walking, Running, Jumping cycles!
  await sharp({
    create: {
      width: 8 * 116,
      height: stripRow * 134,
      channels: 4,
      background: { r: 226, g: 238, b: 250, alpha: 1 },
    },
  })
    .composite(verifyStripComposites)
    .png()
    .toFile(path.join(SCRATCH_DIR, 'verify-exercise-cycles.png'));

  console.log('Saved verify-exercise-cycles.png!');
}

async function main() {
  await buildModularHeads();
  await buildOutfitAndShoeRigParts();
  await generateExerciseGifs();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
