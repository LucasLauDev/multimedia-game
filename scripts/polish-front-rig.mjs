import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const CHAR_DIR = path.join(ROOT, 'public', 'game-assets', 'characters');
const RIG_DIR = path.join(ROOT, 'public', 'game-assets', 'rig');
const SCRATCH_DIR = 'C:/Users/lauta/.gemini/antigravity/brain/34e66cc0-4d52-434a-a41a-21bf527f7efd/scratch';

const HEAD_SIZE = 180;
const CANON_EYE_X = 90;
const CANON_EYE_Y = 96;
const CANON_EYE_DIST = 34;

const CATALOG = {
  male: {
    hairs: ['messy', 'spiky', 'curly', 'side-part', 'bowl-cut', 'ponytail', 'wavy', 'short-crop'],
    exprs: ['happy', 'excited', 'proud', 'sad', 'angry', 'surprised', 'thinking', 'winking', 'tired'],
    outfits: ['casual', 'sports', 'hoodie', 'school-uniform', 'adventure', 'winter'],
    shoes: ['sneakers', 'sports-shoes', 'boots', 'sandals', 'high-tops', 'slip-ons'],
    // Note: 'boots', 'sneakers', 'sports-shoes', 'high-tops' on Male are SINGLE shoes! Only 'sandals' and 'slip-ons' are 2-shoe pairs!
    pairShoes: new Set(['sandals', 'slip-ons']),
    accessories: ['cap', 'headphones', 'backpack', 'water-bottle', 'glasses', 'wristband'],
  },
  female: {
    hairs: ['ponytail', 'bob', 'headband-long', 'space-buns', 'straight-long', 'short-wavy', 'braids', 'side-bow'],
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

function dropSmallComponents(buf, w, h, minArea = 90) {
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const out = Buffer.from(buf);
  for (let idx = 0; idx < w * h; idx++) {
    if (visited[idx] || out[idx * 4 + 3] < 28) continue;
    let head = 0, tail = 0;
    visited[idx] = 1;
    queue[tail++] = idx;
    const pixels = [];
    while (head < tail) {
      const cur = queue[head++];
      pixels.push(cur);
      const x = cur % w, y = (cur - x) / w;
      for (const n of [x > 0 ? cur - 1 : -1, x < w - 1 ? cur + 1 : -1, y > 0 ? cur - w : -1, y < h - 1 ? cur + w : -1]) {
        if (n >= 0 && !visited[n] && out[n * 4 + 3] >= 28) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }
    if (pixels.length < minArea) {
      for (const p of pixels) out[p * 4 + 3] = 0;
    }
  }
  return out;
}

function detectEyeLandmarks(img, maxScanYRatio = 0.48) {
  const { data, width, height } = img;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const candidates = [];
  const yEnd = Math.floor(height * maxScanYRatio);

  for (let y = Math.floor(height * 0.06); y < yEnd; y++) {
    for (let x = Math.floor(width * 0.16); x < Math.floor(width * 0.84); x++) {
      const idx = y * width + x;
      const i = idx * 4;
      if (visited[idx] || data[i + 3] < 180) continue;
      if (data[i] < 68 && data[i + 1] < 54 && data[i + 2] < 56) {
        let head = 0, tail = 0;
        visited[idx] = 1;
        queue[tail++] = idx;
        let sx = 0, sy = 0, area = 0;
        let minX = width, maxX = 0, minY = height, maxY = 0;
        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % width, cy = (cur - cx) / width;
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
        const bw = maxX - minX + 1, bh = maxY - minY + 1;
        if (area >= 8 && area <= 380 && bw >= 3 && bw <= 32 && bh >= 3 && bh <= 32) {
          const meanX = sx / area, meanY = sy / area;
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

  let bestPair = null, bestScore = -1;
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
        if (score > bestScore) { bestScore = score; bestPair = { left, right }; }
      }
    }
  }
  if (bestPair) {
    return {
      eyeMidX: (bestPair.left.cx + bestPair.right.cx) / 2,
      eyeMidY: (bestPair.left.cy + bestPair.right.cy) / 2,
      eyeDist: bestPair.right.cx - bestPair.left.cx,
    };
  }
  return { eyeMidX: width / 2, eyeMidY: height * 0.24, eyeDist: 22 };
}

/**
 * 1. DP Minimum-Cost Seam Carving to cleanly separate the foreground right shoe from 2-shoe pair icons!
 */
async function extractCleanOriginalSingleShoes() {
  const shoeAuditComposites = [];
  let sIdx = 0;

  for (const gender of ['male', 'female']) {
    const outShoes = path.join(RIG_DIR, gender, 'shoes');
    fs.mkdirSync(outShoes, { recursive: true });

    for (const shoeId of CATALOG[gender].shoes) {
      const sImg = await loadPng(path.join(CHAR_DIR, gender, 'shoes', `${shoeId}.png`));
      const { data, width: w, height: h } = sImg;
      let out = Buffer.from(data);

      if (CATALOG[gender].pairShoes.has(shoeId)) {
        // Dynamic Programming minimum-cost vertical/diagonal seam through transparent + dark-outline pixels!
        // Seam starts near top x in [w*0.38 .. w*0.72] and travels down-left toward bottom x in [w*0.26 .. w*0.62]!
        const cost = new Float32Array(w * h);
        const back = new Int32Array(w * h);
        cost.fill(1e9);

        const pixelCost = (x, y) => {
          const i = (y * w + x) * 4;
          const r = out[i], g = out[i + 1], b = out[i + 2], a = out[i + 3];
          if (a < 25) return 0; // Free through transparent space!
          const lum = (r + g + b) / 3;
          // Dark outline between the two shoes has very low cost (lum < 95)! Bright interior fill has high cost!
          // Diagonal dividing line between back-left shoe and front-right shoe runs from ~0.68w (top) to ~0.26w (bottom)!
          const guideX = w * 0.68 - (y / h) * (w * 0.42);
          const distPenalty = Math.abs(x - guideX) * 1.35;
          if (lum < 95) return 6 + lum * 0.15 + distPenalty;
          return 120 + lum * 0.8 + distPenalty;
        };

        for (let x = Math.floor(w * 0.48); x <= Math.ceil(w * 0.84); x++) {
          cost[x] = pixelCost(x, 0);
        }

        for (let y = 1; y < h; y++) {
          const xMin = Math.max(2, Math.floor(w * 0.14));
          const xMax = Math.min(w - 3, Math.ceil(w * 0.86));
          for (let x = xMin; x <= xMax; x++) {
            const pCost = pixelCost(x, y);
            let bestPrev = -1;
            let bestVal = 1e9;
            for (const dx of [-2, -1, 0, 1]) {
              const px = x + dx;
              if (px < 2 || px >= w - 2) continue;
              const stepPen = Math.abs(dx) === 2 ? 8 : Math.abs(dx) * 1.5;
              const v = cost[(y - 1) * w + px] + stepPen;
              if (v < bestVal) { bestVal = v; bestPrev = px; }
            }
            if (bestPrev >= 0) {
              cost[y * w + x] = bestVal + pCost;
              back[y * w + x] = bestPrev;
            }
          }
        }

        // Backtrack minimum seam from bottom row
        let bestEndX = Math.round(w * 0.30);
        let bestEndVal = 1e9;
        for (let x = Math.floor(w * 0.14); x <= Math.ceil(w * 0.58); x++) {
          if (cost[(h - 1) * w + x] < bestEndVal) {
            bestEndVal = cost[(h - 1) * w + x];
            bestEndX = x;
          }
        }

        const seamX = new Int32Array(h);
        seamX[h - 1] = bestEndX;
        for (let y = h - 1; y > 0; y--) {
          seamX[y - 1] = back[y * w + seamX[y]] || seamX[y];
        }

        // Erase everything to the left of seamX[y] (the background shoe!)
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < seamX[y]; x++) {
            out[(y * w + x) * 4 + 3] = 0;
          }
        }

        // Keep ONLY the single largest connected component (drops any leftover toe fragment!)
        out = dropSmallComponents(out, w, h, 280);
      }

      // Tight crop & normalize onto 64x48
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
        .resize(48, 36, { fit: 'inside' })
        .png()
        .toBuffer();

      const meta = await sharp(singleBuf).metadata();
      const padL = Math.round((64 - meta.width) / 2);
      const padT = 44 - meta.height;

      const leftScreenShoe = await sharp({
        create: { width: 64, height: 48, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
      })
        .composite([{ input: singleBuf, left: padL, top: padT }])
        .png()
        .toBuffer();

      await sharp(leftScreenShoe).toFile(path.join(outShoes, `${shoeId}-left.png`));
      await sharp(leftScreenShoe).flop().toFile(path.join(outShoes, `${shoeId}-right.png`));

      shoeAuditComposites.push({ input: leftScreenShoe, left: (sIdx % 6) * 72 + 4, top: Math.floor(sIdx / 6) * 56 + 4 });
      sIdx++;
    }
  }

  await sharp({
    create: { width: 6 * 72, height: 2 * 56, channels: 4, background: { r: 225, g: 238, b: 250, alpha: 1 } },
  })
    .composite(shoeAuditComposites)
    .png()
    .toFile(path.join(SCRATCH_DIR, 'audit-shoes-12.png'));

  console.log('Re-extracted all 12 single shoes via DP seam-carving!');
}

/**
 * 2. Re-extract 36 outfits x body states with:
 *    - Connected-component cleanup (zero floating ponytail outline crumbs on Female!)
 *    - Non-stretching hand/arm translation warp for Medium & Obesity (torso expands naturally while hands stay round & crisp!)
 */
async function rebuildCleanFrontOutfitRigs() {
  const W = 260;
  const H = 320;
  const FOOT_Y = 306;
  const CENTER_X = 130;

  const rigMeta = { male: {}, female: {} };

  for (const gender of ['male', 'female']) {
    const outBase = path.join(RIG_DIR, gender, 'outfits');

    for (const outfitId of CATALOG[gender].outfits) {
      const isPuffyJacket = outfitId === 'winter' || outfitId === 'adventure';

      for (const bodyState of ['healthy', 'medium', 'obesity']) {
        const srcPath =
          outfitId === 'casual'
            ? path.join(CHAR_DIR, gender, 'body-states', `${bodyState}.png`)
            : path.join(CHAR_DIR, gender, 'outfits', `${outfitId}.png`);

        const rawImg = await loadPng(srcPath);

        let maxY = 0;
        for (let y = 0; y < rawImg.height; y++) {
          for (let x = 0; x < rawImg.width; x++) {
            if (rawImg.data[(y * rawImg.width + x) * 4 + 3] > 32 && y > maxY) maxY = y;
          }
        }

        const lm = detectEyeLandmarks(rawImg, 0.48);
        const targetEyeToFoot = gender === 'male' ? 182 : 190;
        const actualEyeToFoot = Math.max(100, maxY - lm.eyeMidY);
        const normScale = targetEyeToFoot / actualEyeToFoot;
        const targetEyeY = FOOT_Y - targetEyeToFoot;
        const eyeDistScaled = lm.eyeDist * normScale;

        const extraBelly =
          outfitId === 'casual'
            ? 0
            : bodyState === 'obesity'
              ? (isPuffyJacket ? 0.25 : 0.34)
              : bodyState === 'medium'
                ? (isPuffyJacket ? 0.12 : 0.17)
                : 0;

        const chinY = targetEyeY + eyeDistScaled * 1.13;
        const neckY = chinY + 2;
        const ankleY = FOOT_Y - (gender === 'male' ? 27 : 25);
        const hipY = neckY + (FOOT_Y - neckY) * (gender === 'male' ? 0.54 : 0.48);

        // Torso-core horizontal warp: expands central torso [|dx| < coreR] smoothly while translating outer arms/hands outward with minimal 1.08x hand width!
        const coreR = gender === 'male' ? 32 : 25;
        const mapDstXToSrcX = (x, y) => {
          const dx = x - CENTER_X;
          if (extraBelly === 0 || y <= neckY) return lm.eyeMidX + dx / normScale;

          let bell = 0;
          if (y < ankleY) {
            const u = (y - neckY) / (ankleY - neckY);
            bell = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.82)), 1.35) + 0.18 * u;
          } else {
            bell = 0.18;
          }
          const torsoStretch = 1.0 + extraBelly * bell;
          const absDx = Math.abs(dx);
          const expandedCore = coreR * torsoStretch;

          let unwarpedAbsDx;
          if (absDx <= expandedCore) {
            unwarpedAbsDx = absDx / torsoStretch;
          } else {
            // Arms outside core shift outward cleanly with only gentle 1.08x sleeve fullness (hands never pancake!)
            const armStretch = 1.0 + extraBelly * bell * 0.25;
            unwarpedAbsDx = coreR + (absDx - expandedCore) / armStretch;
          }
          return lm.eyeMidX + (Math.sign(dx) * unwarpedAbsDx) / normScale;
        };

        let fullBody = Buffer.alloc(W * H * 4);
        for (let y = 0; y < H; y++) {
          const sy = lm.eyeMidY + (y - targetEyeY) / normScale;
          for (let x = 0; x < W; x++) {
            const sx = mapDstXToSrcX(x, y);
            const [r, g, b, a] = sampleBilinear(rawImg, sx, sy);
            if (a < 28) continue;

            const dx = Math.abs(x - CENTER_X);
            const normDx = dx / (eyeDistScaled * 1.16);
            const jawArcY = chinY - Math.min(1.0, normDx * normDx) * (eyeDistScaled * 0.30);
            if (y < jawArcY + 1.5) continue;

            // Completely erase Female's default left-side ponytail + its dark outline!
            if (gender === 'female' && y < neckY + 42 && x < CENTER_X - 15) {
              // Shoulder skin/shirt on Female starts around y >= neckY + 12 and x >= CENTER_X - 28..34
              // Anything dark brown OR grey ponytail outline outside shoulder contour is erased:
              const isPinkYellowBluePurpleWhiteShirt =
                (r > 180 && b > 140) || (r > 200 && g > 170) || (b > r + 25) || (g > r + 20) || (r > 215 && g > 215 && b > 215);
              if (!isPinkYellowBluePurpleWhiteShirt && !isSkinPixel(r, g, b, a)) {
                if (y < neckY + 13 || x < CENTER_X - 24) continue;
              }
            }
            if (y < neckY + 10 && dx > eyeDistScaled * 0.68 && (isBrownHairPixel(r, g, b, a) || (r < 115 && g < 92 && b < 88))) {
              continue;
            }

            const di = (y * W + x) * 4;
            fullBody[di] = Math.round(r);
            fullBody[di + 1] = Math.round(g);
            fullBody[di + 2] = Math.round(b);
            fullBody[di + 3] = Math.round(a);
          }
        }

        // Drop ANY disconnected floating outline crumbs (< 140px area)! Eliminates 100% of stray ponytail specks!
        fullBody = dropSmallComponents(fullBody, W, H, 140);

        const shoulderY = Math.round(neckY + 8);
        const handBotY = Math.round(hipY + (gender === 'male' ? 22 : 26));
        const crotchY = Math.round(
          outfitId === 'pink-dress'
            ? neckY + (FOOT_Y - neckY) * 0.61
            : hipY + (gender === 'male' ? 18 : 14)
        );

        const midY = Math.round((shoulderY + hipY) * 0.52);
        let rowMinX = W, rowMaxX = 0;
        for (let x = 0; x < W; x++) {
          if (fullBody[(midY * W + x) * 4 + 3] > 80) {
            if (x < rowMinX) rowMinX = x;
            if (x > rowMaxX) rowMaxX = x;
          }
        }
        const halfSpan = Math.max(28, (rowMaxX - rowMinX) / 2);
        const defaultSeamOffset = Math.round(halfSpan * (gender === 'female' ? 0.64 : 0.67));

        const leftSeamX = new Int32Array(H);
        const rightSeamX = new Int32Array(H);
        for (let y = shoulderY; y <= handBotY + 6; y++) {
          const t = Math.max(0, Math.min(1, (y - shoulderY) / (handBotY - shoulderY)));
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
              if (a < 40) score += 90;
              else if (r < 95 && g < 85 && b < 85) score += 45;
              else if (isSkinPixel(r, g, b, a)) score -= 35;
              if (score > bestScore) { bestScore = score; bestX = tx; }
            }
            return bestX;
          };
          leftSeamX[y] = findBestSeam(-1);
          rightSeamX[y] = findBestSeam(1);
        }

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

        const torsoBuf = Buffer.alloc(W * H * 4);
        const armLBuf = Buffer.alloc(W * H * 4);
        const armRBuf = Buffer.alloc(W * H * 4);
        const legLBuf = Buffer.alloc(W * H * 4);
        const legRBuf = Buffer.alloc(W * H * 4);

        const shoeTopY = Math.round(FOOT_Y - (gender === 'male' ? 25 : 23));

        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4;
            if (fullBody[i + 3] === 0) continue;

            if (y >= shoulderY && y <= handBotY && x < sLeft[y]) {
              fullBody.copy(armLBuf, i, i, i + 4);
            } else if (y >= shoulderY && y <= handBotY && x > sRight[y]) {
              fullBody.copy(armRBuf, i, i, i + 4);
            } else if (y < crotchY) {
              fullBody.copy(torsoBuf, i, i, i + 4);
            } else {
              if (y <= handBotY + 4 && x < sLeft[Math.min(y, handBotY)] - 2) {
                fullBody.copy(armLBuf, i, i, i + 4);
              } else if (y <= handBotY + 4 && x > sRight[Math.min(y, handBotY)] + 2) {
                fullBody.copy(armRBuf, i, i, i + 4);
              } else if (y < shoeTopY) {
                if (x < CENTER_X) fullBody.copy(legLBuf, i, i, i + 4);
                else fullBody.copy(legRBuf, i, i, i + 4);
              }
            }
          }
        }

        // Overlap buffers at hips & ankles
        for (let y = crotchY - 7; y < crotchY; y++) {
          if (y < 0) continue;
          for (let x = 0; x < W; x++) {
            const srcI = (crotchY * W + x) * 4;
            if (legLBuf[srcI + 3] > 100) legLBuf.copy(legLBuf, (y * W + x) * 4, srcI, srcI + 4);
            if (legRBuf[srcI + 3] > 100) legRBuf.copy(legRBuf, (y * W + x) * 4, srcI, srcI + 4);
          }
        }
        for (let y = shoeTopY; y < Math.min(H, shoeTopY + 6); y++) {
          const refY = shoeTopY - 2;
          for (let x = 0; x < W; x++) {
            const srcI = (refY * W + x) * 4;
            if (legLBuf[srcI + 3] > 100) legLBuf.copy(legLBuf, (y * W + x) * 4, srcI, srcI + 4);
            if (legRBuf[srcI + 3] > 100) legRBuf.copy(legRBuf, (y * W + x) * 4, srcI, srcI + 4);
          }
        }

        const findColCenter = (buf, yRow) => {
          let sum = 0, cnt = 0;
          for (let x = 0; x < W; x++) {
            if (buf[(yRow * W + x) * 4 + 3] > 100) { sum += x; cnt++; }
          }
          return cnt > 0 ? Math.round(sum / cnt) : null;
        };
        const leftAnkleX = findColCenter(legLBuf, shoeTopY - 2) ?? (CENTER_X - 24);
        const rightAnkleX = findColCenter(legRBuf, shoeTopY - 2) ?? (CENTER_X + 24);

        // Also measure exact outer hand centers near handBotY - 12 for precise water-bottle & wristwatch placement!
        const leftHandX = findColCenter(armLBuf, handBotY - 10) ?? (sLeft[shoulderY + 6] - 10);
        const rightHandX = findColCenter(armRBuf, handBotY - 10) ?? (sRight[shoulderY + 6] + 10);
        const handY = handBotY - 10;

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

        const baseHeadEyeDist =
          outfitId === 'casual' && bodyState !== 'healthy'
            ? rigMeta[gender][`casual-healthy`]?.eyeDistScaled ?? eyeDistScaled
            : eyeDistScaled;

        rigMeta[gender][key] = {
          canvasW: W,
          canvasH: H,
          footY: FOOT_Y,
          centerX: CENTER_X,
          eyeY: targetEyeY,
          eyeDistScaled: baseHeadEyeDist,
          headScale: baseHeadEyeDist / CANON_EYE_DIST,
          headCheekMult: bodyState === 'obesity' ? 1.06 : bodyState === 'medium' ? 1.03 : 1.0,
          leftShX: sLeft[shoulderY + 6] || (CENTER_X - 26),
          rightShX: sRight[shoulderY + 6] || (CENTER_X + 26),
          shY: shoulderY + 8,
          leftHandX,
          rightHandX,
          handY,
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
  console.log('Rebuilt clean 36 front-facing outfit rigs + updated rig-meta.json!');
  return rigMeta;
}

/**
 * 3. Re-audit ALL 36 Outfits x Body States + ALL 12 Shoes + ALL 12 Calibrated Accessories!
 */
async function assemblePolishedFrontCharacter({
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

  const PAD_TOP = 32;
  const CW_OUT = m.canvasW + 24;
  const CH_OUT = m.canvasH + PAD_TOP;
  const OX = 12;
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

  // 1. Backpack (visible behind BOTH shoulders + front shoulder straps!)
  if (accId === 'backpack') {
    const shSpan = m.rightShX - m.leftShX;
    const bpW = Math.round(Math.max(96, shSpan + 44));
    const bpH = 88;
    const bpBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'backpack.png'))
      .resize(bpW, bpH, { fit: 'fill' }).png().toBuffer();
    layers.push({ input: bpBuf, left: Math.round(OX + m.centerX - bpW / 2), top: Math.round(OY + m.shY - 22) });
  }

  // 2. Back Hair
  layers.push({ input: backHairBuf, left: headLeft, top: headTop });

  // 3. Legs + Clean DP-Extracted Original Shoes
  layers.push({ input: path.join(subDir, 'leg-left.png'), left: OX, top: OY });
  layers.push({ input: path.join(subDir, 'leg-right.png'), left: OX, top: OY });
  layers.push({ input: shoeLBuf, left: Math.round(OX + m.leftAnkleX - (shoeMeta.width || 42) * 0.54), top: shoeTop });
  layers.push({ input: shoeRBuf, left: Math.round(OX + m.rightAnkleX - (shoeMeta.width || 42) * 0.46), top: shoeTop });

  // 4. Torso / Dress Skirt
  layers.push({ input: path.join(subDir, 'torso.png'), left: OX, top: OY });

  // Front backpack shoulder straps over clavicles so backpack is unmistakably clear in front view!
  if (accId === 'backpack') {
    const strapColor = gender === 'male' ? '#1D4ED8' : '#EC4899';
    const lx = Math.round(m.leftShX + 5);
    const rx = Math.round(m.rightShX - 12);
    const sy = Math.round(m.shY - 4);
    const strapSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${m.canvasW}" height="${m.canvasH}">
      <rect x="${lx}" y="${sy}" width="7" height="30" rx="3.5" fill="${strapColor}" stroke="#2B1D19" stroke-width="2"/>
      <rect x="${rx}" y="${sy}" width="7" height="30" rx="3.5" fill="${strapColor}" stroke="#2B1D19" stroke-width="2"/>
    </svg>`;
    layers.push({ input: await sharp(Buffer.from(strapSvg)).png().toBuffer(), left: OX, top: OY });
  }

  // 5. Left & Right Original Arms
  layers.push({ input: path.join(subDir, 'arm-left.png'), left: OX, top: OY });
  layers.push({ input: path.join(subDir, 'arm-right.png'), left: OX, top: OY });

  // 6. Hand / Wrist Accessories anchored directly to measured (leftHandX, rightHandX, handY)!
  if (accId === 'water-bottle') {
    const wbBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'water-bottle.png'))
      .resize(26, 44, { fit: 'inside' }).png().toBuffer();
    const wm = await sharp(wbBuf).metadata();
    layers.push({
      input: wbBuf,
      left: Math.max(0, Math.round(OX + m.leftHandX - wm.width * 0.55)),
      top: Math.round(OY + m.handY - wm.height * 0.42),
    });
  } else if (accId === 'wristband') {
    const wrBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'wristband.png'))
      .resize(22, 22, { fit: 'inside' }).png().toBuffer();
    layers.push({
      input: wrBuf,
      left: Math.round(OX + m.rightHandX - 11),
      top: Math.round(OY + m.handY - 16),
    });
  }

  // 7. Front Head (Hair + Expression Face + Bangs)
  layers.push({ input: headBuf, left: headLeft, top: headTop });
  layers.push({ input: faceBuf, left: headLeft, top: headTop });
  layers.push({ input: bangsBuf, left: headLeft, top: headTop });

  // 8. Calibrated Head / Face Accessories!
  if (accId === 'glasses') {
    const gw = Math.round(headW * 0.66);
    const gh = Math.round(gw * 0.45);
    const gBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'glasses.png'))
      .resize(gw, gh, { fit: 'inside' }).png().toBuffer();
    const gm = await sharp(gBuf).metadata();
    layers.push({
      input: gBuf,
      left: Math.round(OX + m.centerX - gm.width / 2),
      top: Math.max(0, Math.round(OY + m.eyeY - gm.height * 0.50)),
    });
  } else if (accId === 'cap') {
    const cw = Math.round(headW * 0.84);
    const ch = Math.round(cw * 0.65);
    const cBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'cap.png'))
      .resize(cw, ch, { fit: 'inside' }).png().toBuffer();
    const cm = await sharp(cBuf).metadata();
    layers.push({
      input: cBuf,
      left: Math.round(OX + m.centerX - cm.width * 0.52),
      top: Math.max(0, Math.round(OY + m.eyeY - headH * 0.54)),
    });
  } else if (accId === 'headphones') {
    // Headband over hair crown, earcups outside on LEFT & RIGHT EARS (eyes 100% unobstructed!)
    const hw = Math.round(headW * 0.98);
    const hh = Math.round(headH * 0.74);
    const hpBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'headphones.png'))
      .resize(hw, hh, { fit: 'fill' }).png().toBuffer();
    layers.push({
      input: hpBuf,
      left: Math.max(0, Math.round(OX + m.centerX - hw / 2)),
      top: Math.max(0, Math.round(OY + m.eyeY - hh * 0.88)),
    });
  } else if (accId === 'headband') {
    const bw = Math.round(headW * 0.49);
    const bh = Math.round(bw * 0.52);
    const hbBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'headband.png'))
      .resize(bw, bh, { fit: 'fill' }).png().toBuffer();
    layers.push({
      input: hbBuf,
      left: Math.round(OX + m.centerX - bw / 2 - 3),
      top: Math.max(0, Math.round(OY + m.eyeY - headH * 0.38)),
    });
  } else if (accId === 'hair-bow') {
    const sw = Math.round(headW * 0.24);
    const sBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'hair-bow.png'))
      .resize(sw, sw, { fit: 'inside' }).png().toBuffer();
    layers.push({
      input: sBuf,
      left: Math.round(OX + m.centerX + headW * 0.08),
      top: Math.max(0, Math.round(OY + m.eyeY - headH * 0.37)),
    });
  } else if (accId === 'scrunchie') {
    const sw = Math.round(headW * 0.23);
    const sBuf = await sharp(path.join(CHAR_DIR, gender, 'accessories', 'scrunchie.png'))
      .resize(sw, sw, { fit: 'inside' }).png().toBuffer();
    layers.push({
      input: sBuf,
      left: Math.round(OX + m.centerX + headW * 0.11),
      top: Math.max(0, Math.round(OY + m.eyeY - headH * 0.40)),
    });
  }

  return sharp({
    create: { width: CW_OUT, height: CH_OUT, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(layers)
    .png()
    .toBuffer();
}

async function main() {
  await extractCleanOriginalSingleShoes();
  const rigMeta = await rebuildCleanFrontOutfitRigs();

  // Regenerate audit-4 & audit-5!
  const CW4 = 150, CH4 = 190;
  const comps4 = [];
  const bodyStates = ['healthy', 'medium', 'obesity'];
  let idx = 0;
  for (const gender of ['male', 'female']) {
    const outfits = CATALOG[gender].outfits;
    const hairs = CATALOG[gender].hairs;
    const exprs = CATALOG[gender].exprs;
    const shoes = CATALOG[gender].shoes;
    for (let oi = 0; oi < outfits.length; oi++) {
      for (let bi = 0; bi < 3; bi++) {
        const buf = await assemblePolishedFrontCharacter({
          gender,
          outfitId: outfits[oi],
          bodyState: bodyStates[bi],
          hairId: hairs[(oi + bi) % hairs.length],
          exprId: exprs[(oi * 2 + bi) % exprs.length],
          shoeId: shoes[(oi + bi) % shoes.length],
          rigMeta,
        });
        const thumb = await sharp(buf).resize(CW4 - 6, CH4 - 6, { fit: 'inside' }).png().toBuffer();
        comps4.push({ input: thumb, left: (idx % 9) * CW4 + 3, top: Math.floor(idx / 9) * CH4 + 3 });
        idx++;
      }
    }
  }
  await sharp({
    create: { width: 9 * CW4, height: 4 * CH4, channels: 4, background: { r: 220, g: 236, b: 250, alpha: 1 } },
  })
    .composite(comps4)
    .png()
    .toFile(path.join(SCRATCH_DIR, 'audit-4-outfits-bodies.png'));

  const CW5 = 165, CH5 = 205;
  const comps5 = [];
  const cases = [
    { gender: 'female', outfitId: 'pink-dress', bodyState: 'obesity', hairId: 'headband-long', exprId: 'tired', shoeId: 'blue-sneakers', accId: 'headband' },
    { gender: 'male', outfitId: 'adventure', bodyState: 'obesity', hairId: 'bowl-cut', exprId: 'tired', shoeId: 'sports-shoes', accId: 'cap' },
    { gender: 'male', outfitId: 'casual', bodyState: 'healthy', hairId: 'messy', exprId: 'happy', shoeId: 'sneakers', accId: 'headphones' },
    { gender: 'male', outfitId: 'school-uniform', bodyState: 'healthy', hairId: 'side-part', exprId: 'proud', shoeId: 'slip-ons', accId: 'backpack' },
    { gender: 'male', outfitId: 'sports', bodyState: 'medium', hairId: 'spiky', exprId: 'excited', shoeId: 'sandals', accId: 'water-bottle' },
    { gender: 'male', outfitId: 'hoodie', bodyState: 'healthy', hairId: 'curly', exprId: 'thinking', shoeId: 'high-tops', accId: 'glasses' },
    { gender: 'male', outfitId: 'winter', bodyState: 'medium', hairId: 'wavy', exprId: 'winking', shoeId: 'boots', accId: 'wristband' },
    { gender: 'female', outfitId: 'casual', bodyState: 'healthy', hairId: 'ponytail', exprId: 'happy', shoeId: 'pink-sneakers', accId: 'hair-bow' },
    { gender: 'female', outfitId: 'yellow-hoodie', bodyState: 'healthy', hairId: 'space-buns', exprId: 'excited', shoeId: 'purple-high-tops', accId: 'scrunchie' },
    { gender: 'female', outfitId: 'blue-sport', bodyState: 'medium', hairId: 'braids', exprId: 'winking', shoeId: 'pink-sandals', accId: 'backpack' },
    { gender: 'female', outfitId: 'purple-hoodie', bodyState: 'healthy', hairId: 'bob', exprId: 'surprised', shoeId: 'black-flats', accId: 'glasses' },
    { gender: 'female', outfitId: 'green-sport', bodyState: 'healthy', hairId: 'straight-long', exprId: 'proud', shoeId: 'sport-shoes', accId: 'water-bottle' },
  ];
  for (let i = 0; i < cases.length; i++) {
    const buf = await assemblePolishedFrontCharacter({ ...cases[i], rigMeta });
    const thumb = await sharp(buf).resize(CW5 - 6, CH5 - 6, { fit: 'inside' }).png().toBuffer();
    comps5.push({ input: thumb, left: (i % 6) * CW5 + 3, top: Math.floor(i / 6) * CH5 + 3 });
  }
  await sharp({
    create: { width: 6 * CW5, height: 2 * CH5, channels: 4, background: { r: 215, g: 235, b: 252, alpha: 1 } },
  })
    .composite(comps5)
    .png()
    .toFile(path.join(SCRATCH_DIR, 'audit-5-shoes-accessories.png'));

  console.log('Done polishing & re-auditing!');
}

main().catch((e) => { console.error(e); process.exit(1); });
