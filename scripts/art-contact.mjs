// contact sheet of a folder of PNGs: node scripts/art-contact.mjs <dir-prefix> <out.png> [cellW cellH cols]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const root = path.join(process.cwd(), 'public', 'game-assets', 'art', 'raw');
const [, , prefix, out, cw = '200', ch = '260', cols = '8'] = process.argv;
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (p.replace(/\\/g, '/').includes(prefix)) files.push(p); } };
walk(root);
files.sort();
const W = +cw, H = +ch, C = +cols, R = Math.ceil(files.length / C);
const tiles = [];
for (let i = 0; i < files.length; i++) {
  const img = await sharp(files[i]).resize({ width: W - 8, height: H - 22, fit: 'inside' }).png().toBuffer();
  const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="18"><text x="2" y="13" font-size="12" font-family="Arial">${path.basename(files[i], '.png')}</text></svg>`);
  const x = (i % C) * W, y = Math.floor(i / C) * H;
  tiles.push({ input: img, left: x + 4, top: y + 20 }, { input: label, left: x, top: y });
}
await sharp({ create: { width: W * C, height: H * R, channels: 3, background: '#cfd8e3' } }).composite(tiles).png().toFile(out);
console.log(files.length, 'files');
