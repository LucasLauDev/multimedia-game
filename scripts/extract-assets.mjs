import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'public', 'assets');
const OUT_DIR = path.join(ROOT, 'public', 'game-assets');
const SCRATCH_DIR = 'C:/Users/lauta/.gemini/antigravity/brain/34e66cc0-4d52-434a-a41a-21bf527f7efd/scratch';

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

const FILES = {
  foods: path.join(SRC_DIR, 'Colorful Food Chart for Kids.png'),
  male1: path.join(SRC_DIR, 'Colorful Chibi Health Game Asset Sheet.png'),
  male2: path.join(SRC_DIR, 'WhatsApp Image 2026-12-21 at 11.57.51 AM.jpeg'),
  female1: path.join(SRC_DIR, 'WhatsApp Image 2026-12-21 at 11.57.51 AM (1).jpeg'),
  female2: path.join(SRC_DIR, 'WhatsApp Image 2026-12-21 at 11.57.54 AM.jpeg'),
};

async function loadRaw(filePath) {
  const { data, info } = await sharp(filePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function cropRaw(img, x, y, w, h) {
  const cx = Math.max(0, Math.round(x));
  const cy = Math.max(0, Math.round(y));
  const cw = Math.min(img.width - cx, Math.round(w));
  const ch = Math.min(img.height - cy, Math.round(h));
  const out = Buffer.alloc(cw * ch * 4);
  for (let row = 0; row < ch; row++) {
    const srcStart = ((cy + row) * img.width + cx) * 4;
    const dstStart = row * cw * 4;
    img.data.copy(out, dstStart, srcStart, srcStart + cw * 4);
  }
  return { data: out, width: cw, height: ch };
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Removes exterior background via BFS flood-fill from all 4 borders.
 * Background reference color is estimated from border pixels (typically white or pale pastel).
 * Preserves interior white/pastel pixels inside the sprite outline!
 */
function removeExteriorBackground(buf, w, h, tolerance = 42, whiteFloor = 215) {
  // Pad by 2px with sampled background color so flood-fill can enter gaps between legs/feet
  let sumR = 0, sumG = 0, sumB = 0, cnt = 0;
  const samplePx = (x, y) => {
    const i = (y * w + x) * 4;
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    if (r > 195 && g > 195 && b > 195) {
      sumR += r; sumG += g; sumB += b; cnt++;
    }
  };
  for (let x = 0; x < w; x++) {
    samplePx(x, 0);
    samplePx(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    samplePx(0, y);
    samplePx(w - 1, y);
  }
  const bgR = cnt > 0 ? Math.round(sumR / cnt) : 252;
  const bgG = cnt > 0 ? Math.round(sumG / cnt) : 252;
  const bgB = cnt > 0 ? Math.round(sumB / cnt) : 252;

  const pw = w + 4;
  const ph = h + 4;
  const padded = Buffer.alloc(pw * ph * 4);
  for (let i = 0; i < pw * ph; i++) {
    padded[i * 4] = bgR;
    padded[i * 4 + 1] = bgG;
    padded[i * 4 + 2] = bgB;
    padded[i * 4 + 3] = 255;
  }
  for (let y = 0; y < h; y++) {
    buf.copy(padded, ((y + 2) * pw + 2) * 4, y * w * 4, (y + 1) * w * 4);
  }

  const visited = new Uint8Array(pw * ph);
  const isBg = new Uint8Array(pw * ph);

  const isBgColor = (idx) => {
    const i = idx * 4;
    const r = padded[i], g = padded[i + 1], b = padded[i + 2];
    const dist = colorDist(r, g, b, bgR, bgG, bgB);
    if (dist <= tolerance) return true;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    if (minC >= whiteFloor && sat < 35) return true;
    return false;
  };

  const queue = new Int32Array(pw * ph);
  let head = 0, tail = 0;

  const enqueue = (x, y) => {
    const idx = y * pw + x;
    if (!visited[idx] && isBgColor(idx)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  enqueue(0, 0);

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % pw;
    const y = (idx - x) / pw;

    if (x > 0) {
      const n = idx - 1;
      if (!visited[n] && isBgColor(n)) { visited[n] = 1; isBg[n] = 1; queue[tail++] = n; }
    }
    if (x < pw - 1) {
      const n = idx + 1;
      if (!visited[n] && isBgColor(n)) { visited[n] = 1; isBg[n] = 1; queue[tail++] = n; }
    }
    if (y > 0) {
      const n = idx - pw;
      if (!visited[n] && isBgColor(n)) { visited[n] = 1; isBg[n] = 1; queue[tail++] = n; }
    }
    if (y < ph - 1) {
      const n = idx + pw;
      if (!visited[n] && isBgColor(n)) { visited[n] = 1; isBg[n] = 1; queue[tail++] = n; }
    }
  }

  for (let idx = 0; idx < pw * ph; idx++) {
    if (isBg[idx]) {
      padded[idx * 4 + 3] = 0;
    }
  }

  // Soften 1px anti-aliased fringe adjacent to bg
  for (let y = 1; y < ph - 1; y++) {
    for (let x = 1; x < pw - 1; x++) {
      const idx = y * pw + x;
      if (isBg[idx]) continue;
      if (isBg[idx - 1] || isBg[idx + 1] || isBg[idx - pw] || isBg[idx + pw]) {
        const i = idx * 4;
        const r = padded[i], g = padded[i + 1], b = padded[i + 2];
        const dist = colorDist(r, g, b, bgR, bgG, bgB);
        if (dist < tolerance * 1.7) {
          const alphaScale = Math.max(0, Math.min(1, (dist - tolerance * 0.6) / (tolerance * 1.1)));
          padded[i + 3] = Math.round(padded[i + 3] * alphaScale);
        }
      }
    }
  }

  // Unpad back to w x h
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    padded.copy(out, y * w * 4, ((y + 2) * pw + 2) * 4, ((y + 2) * pw + 2 + w) * 4);
  }
  return out;
}

/**
 * Keep only the main connected foreground cluster(s), removing stray tiny specks
 * or edge border artifacts touching the outer 2px margin.
 */
function keepMainComponents(buf, w, h, { minArea = 40, dropBorderTouching = false } = {}) {
  const visited = new Uint8Array(w * h);
  const comps = [];
  const queue = new Int32Array(w * h);

  for (let idx = 0; idx < w * h; idx++) {
    if (visited[idx] || buf[idx * 4 + 3] < 32) continue;
    let head = 0, tail = 0;
    visited[idx] = 1;
    queue[tail++] = idx;
    const pixels = [];
    let touchesBorder = false;
    let minX = w, maxX = 0, minY = h, maxY = 0;

    while (head < tail) {
      const cur = queue[head++];
      pixels.push(cur);
      const x = cur % w;
      const y = (cur - x) / w;
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) touchesBorder = true;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const neighbors = [
        x > 0 ? cur - 1 : -1,
        x < w - 1 ? cur + 1 : -1,
        y > 0 ? cur - w : -1,
        y < h - 1 ? cur + w : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && !visited[n] && buf[n * 4 + 3] >= 32) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }
    comps.push({ pixels, touchesBorder, area: pixels.length, minX, maxX, minY, maxY });
  }

  if (comps.length === 0) return buf;
  comps.sort((a, b) => b.area - a.area);
  const largest = comps[0].area;

  const out = Buffer.from(buf);
  for (const c of comps) {
    const isTiny = c.area < minArea;
    const isBorderJunk = dropBorderTouching && c.touchesBorder && c.area < largest * 0.25;
    if (isTiny || isBorderJunk) {
      for (const p of c.pixels) {
        out[p * 4 + 3] = 0;
      }
    }
  }
  return out;
}

function getAlphaBounds(buf, w, h, alphaThresh = 24) {
  let minX = w, maxX = -1, minY = h, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (buf[(y * w + x) * 4 + 3] >= alphaThresh) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * Normalize sprite onto a fixed transparent canvas.
 * align = 'center' | 'bottom'
 */
async function saveNormalizedSprite(buf, w, h, outPath, targetW, targetH, { align = 'center', padding = 10, maxHeightRatio = 0.88 } = {}) {
  const bounds = getAlphaBounds(buf, w, h);
  if (!bounds) {
    console.warn('Empty sprite:', outPath);
    return;
  }

  const trimmed = sharp(buf, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: bounds.x, top: bounds.y, width: bounds.w, height: bounds.h });

  const availW = targetW - padding * 2;
  const availH = Math.round((targetH - padding * 2) * (align === 'bottom' ? maxHeightRatio : 1));
  const scale = Math.min(availW / bounds.w, availH / bounds.h);
  const newW = Math.max(1, Math.round(bounds.w * scale));
  const newH = Math.max(1, Math.round(bounds.h * scale));

  const resizedBuf = await trimmed.resize(newW, newH, { kernel: sharp.kernel.lanczos3 }).png().toBuffer();

  const left = Math.round((targetW - newW) / 2);
  const top = align === 'bottom'
    ? targetH - padding - newH
    : Math.round((targetH - newH) / 2);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp({
    create: { width: targetW, height: targetH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: resizedBuf, left, top }])
    .png()
    .toFile(outPath);
}

/**
 * Find whitespace split valleys in a 1D projection array
 */
function findGridSplits(profile, expectedCount) {
  const len = profile.length;
  const step = len / expectedCount;
  const splits = [0];
  for (let i = 1; i < expectedCount; i++) {
    const center = Math.round(i * step);
    const searchRadius = Math.round(step * 0.22);
    let bestPos = center;
    let bestVal = Infinity;
    for (let p = Math.max(1, center - searchRadius); p <= Math.min(len - 2, center + searchRadius); p++) {
      if (profile[p] < bestVal) {
        bestVal = profile[p];
        bestPos = p;
      }
    }
    splits.push(bestPos);
  }
  splits.push(len);
  return splits;
}

async function extractFoods() {
  console.log('Extracting 60 food sprites...');
  const img = await loadRaw(FILES.foods);

  // Compute row non-white projection
  const rowProj = new Int32Array(img.height);
  for (let y = 0; y < img.height; y++) {
    let cnt = 0;
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      if (img.data[i] < 242 || img.data[i + 1] < 242 || img.data[i + 2] < 242) cnt++;
    }
    rowProj[y] = cnt;
  }

  const rowSplits = findGridSplits(rowProj, 6);

  const FOOD_CATALOG = [
    {
      category: 'grains',
      items: ['white-bread', 'rice-bowl', 'oatmeal', 'penne-pasta', 'whole-wheat-bread', 'noodles', 'croissant', 'muffin', 'bagel', 'tortilla'],
    },
    {
      category: 'protein',
      items: ['eggs', 'grilled-chicken', 'salmon', 'beef-steak', 'kidney-beans', 'tofu', 'shrimp', 'lentils-bowl', 'peanut-butter', 'mixed-nuts'],
    },
    {
      category: 'vegetables',
      items: ['broccoli', 'carrot', 'spinach', 'lettuce', 'red-bell-pepper', 'cucumber', 'tomato', 'green-peas', 'corn', 'cauliflower'],
    },
    {
      category: 'fruits',
      items: ['apple', 'banana', 'orange', 'grapes', 'strawberry', 'blueberries', 'watermelon', 'pineapple', 'kiwi', 'peach'],
    },
    {
      category: 'snacks',
      items: ['potato-chips', 'pretzel', 'popcorn', 'cookies', 'chocolate-bar', 'hard-candy', 'gummy-bears', 'crackers', 'granola-bar', 'cupcake'],
    },
    {
      category: 'drinks',
      items: ['water', 'milk', 'orange-juice', 'soda-can', 'juice-box', 'sports-drink', 'strawberry-milkshake', 'hot-tea', 'hot-chocolate', 'bubble-tea'],
    },
  ];

  const extractedPaths = [];

  for (let r = 0; r < 6; r++) {
    const y0 = rowSplits[r];
    const y1 = rowSplits[r + 1];
    // Compute col projection within this row
    const colProj = new Int32Array(img.width);
    for (let x = 0; x < img.width; x++) {
      let cnt = 0;
      for (let y = y0; y < y1; y++) {
        const i = (y * img.width + x) * 4;
        if (img.data[i] < 242 || img.data[i + 1] < 242 || img.data[i + 2] < 242) cnt++;
      }
      colProj[x] = cnt;
    }
    const colSplits = findGridSplits(colProj, 10);

    for (let c = 0; c < 10; c++) {
      const x0 = colSplits[c];
      const x1 = colSplits[c + 1];
      const cell = cropRaw(img, x0, y0, x1 - x0, y1 - y0);
      let cleaned = removeExteriorBackground(cell.data, cell.width, cell.height, 36, 232);
      cleaned = keepMainComponents(cleaned, cell.width, cell.height, { minArea: 25, dropBorderTouching: true });

      const cat = FOOD_CATALOG[r].category;
      const id = FOOD_CATALOG[r].items[c];
      const outPath = path.join(OUT_DIR, 'foods', cat, `${id}.png`);
      await saveNormalizedSprite(cleaned, cell.width, cell.height, outPath, 128, 128, { align: 'center', padding: 8 });
      extractedPaths.push(outPath);
    }
  }

  return extractedPaths;
}

async function extractROI(img, roi, outPath, targetW, targetH, opts = {}) {
  const { tolerance = 45, whiteFloor = 218, align = 'center', padding = 10, maxHeightRatio = 0.88, dropBorderTouching = true, minArea = 40 } = opts;
  const cell = cropRaw(img, roi.x, roi.y, roi.w, roi.h);
  let cleaned = removeExteriorBackground(cell.data, cell.width, cell.height, tolerance, whiteFloor);
  cleaned = keepMainComponents(cleaned, cell.width, cell.height, { minArea, dropBorderTouching });
  await saveNormalizedSprite(cleaned, cell.width, cell.height, outPath, targetW, targetH, { align, padding, maxHeightRatio });
  return outPath;
}

function gridROIs(x0, y0, totalW, totalH, cols, rows, { insetX = 4, insetTop = 4, insetBottom = 4 } = {}) {
  const cw = totalW / cols;
  const ch = totalH / rows;
  const rois = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      rois.push({
        x: Math.round(x0 + c * cw + insetX),
        y: Math.round(y0 + r * ch + insetTop),
        w: Math.round(cw - insetX * 2),
        h: Math.round(ch - insetTop - insetBottom),
      });
    }
  }
  return rois;
}

async function extractMale() {
  console.log('Extracting Male character sprites...');
  const m1 = await loadRaw(FILES.male1);
  const m2 = await loadRaw(FILES.male2);
  const base = path.join(OUT_DIR, 'characters', 'male');
  const paths = [];

  // 1. Body States (3): Healthy, Medium, Obesity from Male Sheet 1 (x: 845..1245, y: 702..904)
  const bodyIds = ['healthy', 'medium', 'obesity'];
  const bodyRois = gridROIs(848, 702, 396, 202, 3, 1, { insetX: 2, insetTop: 2, insetBottom: 2 });
  for (let i = 0; i < 3; i++) {
    paths.push(await extractROI(m1, bodyRois[i], path.join(base, 'body-states', `${bodyIds[i]}.png`), 256, 320, { align: 'bottom', padding: 12, maxHeightRatio: 0.88 }));
  }

  // 2. Exercises (5): Standing, Walking, Running, Jumping, Stretching from Male Sheet 1 (x: 24..815, y: 668..865)
  const exIds = ['standing', 'walking', 'running', 'jumping', 'stretching'];
  const exRois = [
    { x: 38, y: 678, w: 132, h: 192 },  // Standing
    { x: 180, y: 676, w: 148, h: 194 }, // Walking
    { x: 334, y: 674, w: 184, h: 196 }, // Running
    { x: 518, y: 662, w: 158, h: 208 }, // Jumping
    { x: 668, y: 678, w: 138, h: 192 }, // Stretching
  ];
  for (let i = 0; i < 5; i++) {
    paths.push(await extractROI(m1, exRois[i], path.join(base, 'exercises', `${exIds[i]}.png`), 280, 320, { align: 'bottom', padding: 12, maxHeightRatio: 0.86 }));
  }

  // 3. Outfits (6): Casual, Sports, Hoodie, School Uniform, Adventure, Winter from Male Sheet 1
  const outfitIds = ['casual', 'sports', 'hoodie', 'school-uniform', 'adventure', 'winter'];
  const outfitRoisAll = [
    // Row 1 (4)
    { x: 1018, y: 48, w: 118, h: 158 },
    { x: 1144, y: 48, w: 118, h: 158 },
    { x: 1268, y: 48, w: 118, h: 158 },
    { x: 1392, y: 48, w: 118, h: 158 },
    // Row 2 (first 2: Adventure, Winter)
    { x: 1018, y: 236, w: 118, h: 160 },
    { x: 1142, y: 236, w: 122, h: 160 },
  ];
  for (let i = 0; i < 6; i++) {
    paths.push(await extractROI(m1, outfitRoisAll[i], path.join(base, 'outfits', `${outfitIds[i]}.png`), 256, 320, { align: 'bottom', padding: 12, maxHeightRatio: 0.88 }));
  }

  // 4. Hair Styles (8) from Male Sheet 1 (Row 1: 5, Row 2: first 3)
  const hairIds = ['messy', 'spiky', 'curly', 'side-part', 'bowl-cut', 'ponytail', 'wavy', 'short-crop'];
  const hairRois = [
    ...gridROIs(305, 42, 678, 128, 5, 1, { insetX: 4, insetTop: 2, insetBottom: 2 }),
    ...gridROIs(305, 200, 678, 128, 5, 1, { insetX: 4, insetTop: 2, insetBottom: 2 }).slice(0, 3),
  ];
  for (let i = 0; i < 8; i++) {
    paths.push(await extractROI(m1, hairRois[i], path.join(base, 'hairstyles', `${hairIds[i]}.png`), 160, 160, { align: 'center', padding: 8 }));
  }

  // 5. Expressions (9) from Male Sheet 1 (Row 1: 6, Row 2: first 3)
  const exprIds = ['happy', 'excited', 'proud', 'sad', 'angry', 'surprised', 'thinking', 'winking', 'tired'];
  const exprRois = [
    ...gridROIs(298, 408, 548, 86, 6, 1, { insetX: 2, insetTop: 2, insetBottom: 2 }),
    ...gridROIs(298, 528, 548, 84, 6, 1, { insetX: 2, insetTop: 2, insetBottom: 2 }).slice(0, 3),
  ];
  for (let i = 0; i < 9; i++) {
    paths.push(await extractROI(m1, exprRois[i], path.join(base, 'expressions', `${exprIds[i]}.png`), 160, 160, { align: 'center', padding: 8 }));
  }

  // 6. Shoes (6) from Male Sheet 2 (x: 1226..1516, y: 454..660, 2 rows x 3 cols)
  const shoeIds = ['sneakers', 'sports-shoes', 'boots', 'sandals', 'high-tops', 'slip-ons'];
  const shoeRois = [
    ...gridROIs(1226, 456, 290, 82, 3, 1, { insetX: 3, insetTop: 2, insetBottom: 2 }),
    ...gridROIs(1226, 566, 290, 76, 3, 1, { insetX: 3, insetTop: 2, insetBottom: 2 }),
  ];
  for (let i = 0; i < 6; i++) {
    paths.push(await extractROI(m2, shoeRois[i], path.join(base, 'shoes', `${shoeIds[i]}.png`), 128, 128, { align: 'center', padding: 8 }));
  }

  // 7. Accessories (6) from Male Sheet 2 (x: 912..1202, y: 444..646, 2 rows x 3 cols)
  const accIds = ['cap', 'headphones', 'backpack', 'water-bottle', 'glasses', 'wristband'];
  const accRois = [
    ...gridROIs(910, 444, 292, 92, 3, 1, { insetX: 3, insetTop: 2, insetBottom: 2 }),
    ...gridROIs(910, 550, 292, 92, 3, 1, { insetX: 3, insetTop: 2, insetBottom: 2 }),
  ];
  for (let i = 0; i < 6; i++) {
    paths.push(await extractROI(m2, accRois[i], path.join(base, 'accessories', `${accIds[i]}.png`), 128, 128, { align: 'center', padding: 8 }));
  }

  // 8. Scene / Background Strip from Male Sheet 2
  const bgCell = cropRaw(m2, 902, 922, 616, 84);
  fs.mkdirSync(path.join(OUT_DIR, 'scenery'), { recursive: true });
  await sharp(bgCell.data, { raw: { width: bgCell.width, height: bgCell.height, channels: 4 } })
    .png()
    .toFile(path.join(OUT_DIR, 'scenery', 'park-school-strip.png'));

  return paths;
}

async function extractFemale() {
  console.log('Extracting Female character sprites...');
  const f1 = await loadRaw(FILES.female1);
  const f2 = await loadRaw(FILES.female2);
  const base = path.join(OUT_DIR, 'characters', 'female');
  const paths = [];

  // 1. Body States (3): Healthy, Medium, Obesity from Female Sheet 1 (x: 1158..1512, y: 736..1000)
  const bodyIds = ['healthy', 'medium', 'obesity'];
  const bodyRois = [
    { x: 1158, y: 736, w: 108, h: 264 },
    { x: 1272, y: 736, w: 116, h: 264 },
    { x: 1392, y: 736, w: 120, h: 264 },
  ];
  for (let i = 0; i < 3; i++) {
    paths.push(await extractROI(f1, bodyRois[i], path.join(base, 'body-states', `${bodyIds[i]}.png`), 256, 320, { align: 'bottom', padding: 12, maxHeightRatio: 0.88 }));
  }

  // 2. Exercises (5): Standing, Walking, Running, Jumping, Stretching from Female Sheet 2
  const exIds = ['standing', 'walking', 'running', 'jumping', 'stretching'];
  const exRois = [
    { x: 302, y: 266, w: 140, h: 288 }, // Standing (Outfit #1 - matches Sports Actions outfit!)
    { x: 422, y: 590, w: 140, h: 202 }, // Walking (Row 1 Col 3)
    { x: 58, y: 596, w: 160, h: 196 },  // Running (Row 1 Col 1)
    { x: 756, y: 588, w: 168, h: 204 }, // Jumping (Row 1 Col 5)
    { x: 928, y: 590, w: 146, h: 202 }, // Stretching (Row 1 Col 6)
  ];
  for (let i = 0; i < 5; i++) {
    paths.push(await extractROI(f2, exRois[i], path.join(base, 'exercises', `${exIds[i]}.png`), 280, 320, { align: 'bottom', padding: 12, maxHeightRatio: 0.86 }));
  }

  // 3. Outfits (6) from Female Sheet 2 (x: 300..1185, y: 256..556, 1 row x 6 cols)
  const outfitIds = ['casual', 'yellow-hoodie', 'blue-sport', 'pink-dress', 'purple-hoodie', 'green-sport'];
  const outfitRois = [
    { x: 302, y: 266, w: 140, h: 288 },
    { x: 448, y: 254, w: 142, h: 300 },
    { x: 590, y: 254, w: 142, h: 300 },
    { x: 732, y: 260, w: 142, h: 294 },
    { x: 874, y: 256, w: 142, h: 298 },
    { x: 1018, y: 254, w: 144, h: 300 },
  ];
  for (let i = 0; i < 6; i++) {
    paths.push(await extractROI(f2, outfitRois[i], path.join(base, 'outfits', `${outfitIds[i]}.png`), 256, 320, { align: 'bottom', padding: 12, maxHeightRatio: 0.88 }));
  }

  // 4. Hair Styles (8) from Female Sheet 1 (x: 428..1108, y: 46..378, 2 rows x 4 cols)
  const hairIds = ['ponytail', 'bob', 'headband-long', 'space-buns', 'straight-long', 'short-wavy', 'braids', 'side-bow'];
  const hairRois = [
    ...gridROIs(428, 46, 680, 166, 4, 1, { insetX: 4, insetTop: 2, insetBottom: 2 }),
    ...gridROIs(428, 212, 680, 168, 4, 1, { insetX: 4, insetTop: 2, insetBottom: 2 }),
  ];
  for (let i = 0; i < 8; i++) {
    paths.push(await extractROI(f1, hairRois[i], path.join(base, 'hairstyles', `${hairIds[i]}.png`), 160, 160, { align: 'center', padding: 8 }));
  }

  // 5. Expressions (9) from Female Sheet 1 (x: 1138..1520, y: 50..456, 3 rows x 3 cols)
  const exprIds = ['happy', 'excited', 'winking', 'proud', 'surprised', 'sad', 'angry', 'confused', 'tired'];
  const exprRois = gridROIs(1138, 52, 382, 404, 3, 3, { insetX: 2, insetTop: 2, insetBottom: 2 });
  for (let i = 0; i < 9; i++) {
    paths.push(await extractROI(f1, exprRois[i], path.join(base, 'expressions', `${exprIds[i]}.png`), 160, 160, { align: 'center', padding: 8 }));
  }

  // 6. Shoes (6) from Female Sheet 1 (x: 1142..1516, y: 508..686, 2 rows x 3 cols)
  const shoeIds = ['pink-sneakers', 'blue-sneakers', 'purple-high-tops', 'pink-sandals', 'black-flats', 'sport-shoes'];
  const shoeRois = gridROIs(1140, 510, 376, 176, 3, 2, { insetX: 4, insetTop: 3, insetBottom: 3 });
  for (let i = 0; i < 6; i++) {
    paths.push(await extractROI(f1, shoeRois[i], path.join(base, 'shoes', `${shoeIds[i]}.png`), 128, 128, { align: 'center', padding: 8 }));
  }

  // 7. Accessories (6) from Female Sheet 1 (Body/Accessories right half: x: 365..664, y: 742..1000)
  const accIds = ['headband', 'hair-bow', 'scrunchie', 'backpack', 'glasses', 'water-bottle'];
  const accRois = [
    { x: 366, y: 746, w: 124, h: 74 },  // Headband
    { x: 494, y: 750, w: 84, h: 70 },   // Hair Bow
    { x: 582, y: 746, w: 80, h: 76 },   // Scrunchie
    { x: 372, y: 828, w: 144, h: 170 }, // Backpack
    { x: 526, y: 828, w: 120, h: 64 },  // Glasses
    { x: 582, y: 890, w: 72, h: 110 },  // Water Bottle
  ];
  for (let i = 0; i < 6; i++) {
    paths.push(await extractROI(f1, accRois[i], path.join(base, 'accessories', `${accIds[i]}.png`), 128, 128, { align: 'center', padding: 8 }));
  }

  return paths;
}

async function buildContactSheet(filePaths, cols, cellSize, outPath) {
  const rows = Math.ceil(filePaths.length / cols);
  const W = cols * cellSize;
  const H = rows * cellSize;

  // Checkerboard background buffer
  const bg = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dark = ((Math.floor(x / 16) + Math.floor(y / 16)) % 2) === 0;
      const v = dark ? 210 : 240;
      const i = (y * W + x) * 4;
      bg[i] = v; bg[i + 1] = v; bg[i + 2] = v; bg[i + 3] = 255;
    }
  }

  const composites = [];
  for (let idx = 0; idx < filePaths.length; idx++) {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const resized = await sharp(filePaths[idx])
      .resize(cellSize - 8, cellSize - 8, { fit: 'inside' })
      .png()
      .toBuffer();
    const meta = await sharp(resized).metadata();
    composites.push({
      input: resized,
      left: c * cellSize + Math.round((cellSize - meta.width) / 2),
      top: r * cellSize + Math.round((cellSize - meta.height) / 2),
    });
  }

  await sharp(bg, { raw: { width: W, height: H, channels: 4 } })
    .composite(composites)
    .png()
    .toFile(outPath);
}

async function main() {
  const foodPaths = await extractFoods();
  const malePaths = await extractMale();
  const femalePaths = await extractFemale();

  await buildContactSheet(foodPaths, 10, 96, path.join(SCRATCH_DIR, 'verify-foods.png'));
  await buildContactSheet(malePaths, 9, 112, path.join(SCRATCH_DIR, 'verify-male.png'));
  await buildContactSheet(femalePaths, 9, 112, path.join(SCRATCH_DIR, 'verify-female.png'));

  console.log(`Done! Extracted ${foodPaths.length} foods, ${malePaths.length} male sprites, ${femalePaths.length} female sprites.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
