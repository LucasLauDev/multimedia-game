// Auto-detect neck line / head box on body figures; draw overlay for review; write landmarks.json
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.join(process.cwd(), 'public', 'game-assets', 'art', 'raw');
const names = [];
for (const g of ['male', 'female']) {
  for (const f of fs.readdirSync(path.join(root, g))) if (/^(outfit|outraw|pose)-/.test(f)) names.push(`${g}/${f.replace('.png', '')}`);
}
const manual = fs.existsSync('scripts/art-landmarks-manual.json') ? JSON.parse(fs.readFileSync('scripts/art-landmarks-manual.json', 'utf8')) : {};
const result = {};
const tiles = [];
const S = 3;
for (const n of names) {
  const { data, info } = await sharp(path.join(root, n + '.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const rowW = [];
  const rowL = [];
  const rowR = [];
  for (let y = 0; y < h; y++) {
    let l = -1, r = -1, c = 0;
    for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 128) { if (l < 0) l = x; r = x; c++; }
    rowW.push(c); rowL.push(l); rowR.push(r);
  }
  // smooth
  const sw = rowW.map((_, y) => { let s = 0, k = 0; for (let d = -2; d <= 2; d++) if (rowW[y + d] !== undefined) { s += rowW[y + d]; k++; } return s / k; });
  // head widest row in top 40%
  let hy = 0, hw = 0;
  for (let y = Math.floor(h * 0.08); y < h * 0.4; y++) if (sw[y] > hw) { hw = sw[y]; hy = y; }
  // neck: min width after head widest within [hy, 55% h]
  let ny = hy, nw = 1e9;
  for (let y = hy + Math.floor(h * 0.06); y < h * 0.52; y++) if (sw[y] < nw) { nw = sw[y]; ny = y; }
  const cx = Math.round((rowL[hy] + rowR[hy]) / 2);
  result[n] = manual[n] ?? { w, h, neckY: ny, headCx: cx, headCy: Math.round(ny * 0.55), headW: Math.round(hw) };
  const L = result[n];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * S}" height="${h * S}"><line x1="0" x2="${w * S}" y1="${L.neckY * S}" y2="${L.neckY * S}" stroke="red" stroke-width="2"/><circle cx="${L.headCx * S}" cy="${L.headCy * S}" r="${(L.headW * S) / 2}" fill="none" stroke="lime" stroke-width="2"/><text x="2" y="14" font-size="14" fill="blue">${n.split('/')[1]}</text></svg>`;
  const img = await sharp(path.join(root, n + '.png')).resize({ width: w * S }).flatten({ background: '#dde' }).png().toBuffer();
  tiles.push({ img: await sharp(img).composite([{ input: Buffer.from(svg) }]).png().toBuffer(), w: w * S, h: h * S, n });
}
fs.writeFileSync('scripts/art-landmarks.json', JSON.stringify(result, null, 1));
const group = (pred, out) => {
  const T = tiles.filter((t) => pred(t.n));
  const W = T.reduce((a, t) => a + t.w + 6, 0);
  const H = Math.max(...T.map((t) => t.h));
  let x = 0;
  return sharp({ create: { width: W, height: H, channels: 3, background: '#fff' } })
    .composite(T.map((t) => { const o = { input: t.img, left: x, top: 0 }; x += t.w + 6; return o; }))
    .png().toFile(out);
};
const scratch = process.argv[2];
await group((n) => n.startsWith('male/outfit'), path.join(scratch, 'lm_mo.png'));
await group((n) => n.startsWith('male/pose'), path.join(scratch, 'lm_mp.png'));
await group((n) => n.startsWith('female/outraw'), path.join(scratch, 'lm_fo.png'));
await group((n) => n.startsWith('female/pose'), path.join(scratch, 'lm_fp.png'));
console.log('ok');
