import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'public', 'assets');
const OUT_DIR = path.join(ROOT, 'public', 'game-assets');
const SCRATCH_DIR = 'C:/Users/lauta/.gemini/antigravity/brain/34e66cc0-4d52-434a-a41a-21bf527f7efd/scratch';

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
    img.data.copy(out, row * cw * 4, srcStart, srcStart + cw * 4);
  }
  return { data: out, width: cw, height: ch };
}

async function fixSceneryStrip() {
  const m2 = await loadRaw(path.join(SRC_DIR, 'WhatsApp Image 2026-12-21 at 11.57.51 AM.jpeg'));
  const strip = cropRaw(m2, 912, 924, 594, 78);
  const { data, width: w, height: h } = strip;
  const out = Buffer.from(data);

  // 1. Erase blue pill bottom line on left (x:0..270, y:0..22) except green tree foliage (g > b + 8)
  for (let y = 0; y < 23; y++) {
    for (let x = 0; x < 275; x++) {
      const i = (y * w + x) * 4;
      const r = out[i], g = out[i + 1], b = out[i + 2];
      const isTree = g > b + 8 && g > r + 5;
      if (!isTree) out[i + 3] = 0;
    }
  }
  // 2. Erase top panel border line on right (x:260..w, y:0..6) except red/warm school roof (r > b + 15)
  for (let y = 0; y < 7; y++) {
    for (let x = 260; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = out[i], b = out[i + 2];
      const isRoof = r > b + 15;
      if (!isRoof) out[i + 3] = 0;
    }
  }

  // 3. Flood-fill remove all sky/cloud background pixels from top & sides, keeping trees, bench, school, green bushes!
  const visited = new Uint8Array(w * h);
  const isBg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;

  const isSkyOrCloud = (idx) => {
    const i = idx * 4;
    if (out[i + 3] === 0) return true;
    const r = out[i], g = out[i + 1], b = out[i + 2];
    // Preserve green trees/bushes/lawn
    if (g > b + 8 && g > r + 4) return false;
    // Preserve warm brown tree trunks/bench & warm orange/yellow/red school building
    if (r > b + 12) return false;
    // Preserve dark outlines
    if (r < 95 && g < 95 && b < 110) return false;
    // Sky blue, pale clouds, or city haze sky -> remove cleanly!
    if (b >= r && g >= r - 8 && b > 150) return true;
    if (r > 215 && g > 215 && b > 215) return true;
    return false;
  };

  for (let x = 0; x < w; x++) {
    if (isSkyOrCloud(x)) { visited[x] = 1; isBg[x] = 1; queue[tail++] = x; }
  }
  for (let y = 0; y < h - 10; y++) {
    for (const x of [0, w - 1]) {
      const idx = y * w + x;
      if (!visited[idx] && isSkyOrCloud(idx)) { visited[idx] = 1; isBg[idx] = 1; queue[tail++] = idx; }
    }
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    // Don't flood inside school blue windows! School building occupies x: 252..434, y > 24
    for (const n of [x > 0 ? idx - 1 : -1, x < w - 1 ? idx + 1 : -1, y > 0 ? idx - w : -1, y < h - 6 ? idx + w : -1]) {
      if (n >= 0 && !visited[n]) {
        const nx = n % w, ny = (n - nx) / w;
        // School walls surround windows with warm yellow/red outline, so flood-fill naturally stops at the roof/walls!
        if (isSkyOrCloud(n)) {
          visited[n] = 1;
          isBg[n] = 1;
          queue[tail++] = n;
        }
      }
    }
  }

  for (let idx = 0; idx < w * h; idx++) {
    if (isBg[idx]) out[idx * 4 + 3] = 0;
  }

  const outPath = path.join(OUT_DIR, 'scenery', 'park-school-strip.png');
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toFile(outPath);

  await sharp({
    create: { width: w, height: h + 36, channels: 4, background: { r: 110, g: 198, b: 255, alpha: 1 } },
  })
    .composite([{ input: outPath, left: 0, top: 18 }])
    .png()
    .toFile(path.join(SCRATCH_DIR, 'audit-1-scenery.png'));

  console.log('Re-cleaned scenery strip!');
}

async function cleanAllLegGaps() {
  const dirs = [
    path.join(OUT_DIR, 'characters', 'female', 'outfits'),
    path.join(OUT_DIR, 'characters', 'female', 'body-states'),
    path.join(OUT_DIR, 'characters', 'female', 'exercises'),
    path.join(OUT_DIR, 'characters', 'male', 'outfits'),
    path.join(OUT_DIR, 'characters', 'male', 'body-states'),
  ];

  for (const dir of dirs) {
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.png')) continue;
      const p = path.join(dir, file);
      const { data, width: w, height: h } = await loadRaw(p);
      const out = Buffer.from(data);

      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0, tail = 0;

      const isPalePocket = (idx) => {
        const i = idx * 4;
        if (out[i + 3] < 30) return false;
        const r = out[i], g = out[i + 1], b = out[i + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        // Low saturation pale pastel / white / grey shadow between legs (NOT warm peach skin where r - b > 24!)
        return minC >= 190 && (maxC - minC) <= 34 && (r - b) < 18;
      };

      // Seed strictly at center x = w/2 +- 8px near ankle level y = [h*0.80 .. h*0.97]
      for (let y = Math.floor(h * 0.80); y < Math.floor(h * 0.98); y++) {
        for (let x = Math.floor(w * 0.46); x <= Math.ceil(w * 0.54); x++) {
          const idx = y * w + x;
          if (!visited[idx] && isPalePocket(idx)) {
            visited[idx] = 1;
            queue[tail++] = idx;
          }
        }
      }

      const pocket = [];
      let minX = w, maxX = 0;
      while (head < tail) {
        const idx = queue[head++];
        pocket.push(idx);
        const x = idx % w;
        const y = (idx - x) / w;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < Math.floor(h * 0.64)) continue;
        for (const n of [x > 0 ? idx - 1 : -1, x < w - 1 ? idx + 1 : -1, y > 0 ? idx - w : -1, y < h - 1 ? idx + w : -1]) {
          if (n >= 0 && !visited[n] && isPalePocket(n)) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      if (pocket.length > 10 && (maxX - minX) < w * 0.28) {
        for (const idx of pocket) out[idx * 4 + 3] = 0;
        await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toFile(p);
        console.log(`Cleaned ${pocket.length}px leg-gap in ${path.relative(OUT_DIR, p)}`);
      }
    }
  }
}

async function main() {
  await fixSceneryStrip();
  await cleanAllLegGaps();
}

main().catch(console.error);
