// Grid overlay (every 10 native px, labels every 20) for manual landmark picking.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const root = path.join(process.cwd(), 'public', 'game-assets', 'art', 'raw');
const [, , out, ...names] = process.argv;
const S = 4;
const tiles = [];
for (const n of names) {
  const f = path.join(root, n + '.png');
  const m = await sharp(f).metadata();
  const w = m.width, h = m.height;
  let g = '';
  for (let x = 0; x <= w; x += 10) g += `<line x1="${x * S}" x2="${x * S}" y1="0" y2="${h * S}" stroke="${x % 20 ? '#ff000030' : '#ff0000aa'}" stroke-width="1"/>` + (x % 20 === 0 ? `<text x="${x * S + 2}" y="10" font-size="10" fill="red">${x}</text>` : '');
  for (let y = 0; y <= h; y += 10) g += `<line y1="${y * S}" y2="${y * S}" x1="0" x2="${w * S}" stroke="${y % 20 ? '#0000ff30' : '#0000ffaa'}" stroke-width="1"/>` + (y % 20 === 0 ? `<text y="${y * S - 2}" x="2" font-size="10" fill="blue">${y}</text>` : '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * S}" height="${h * S}">${g}</svg>`;
  const base = await sharp(f).resize({ width: w * S, kernel: 'lanczos3' }).flatten({ background: '#e6e6f5' }).png().toBuffer();
  tiles.push({ buf: await sharp(base).composite([{ input: Buffer.from(svg) }]).png().toBuffer(), w: w * S, h: h * S });
}
const W = tiles.reduce((a, t) => a + t.w + 8, 0);
const H = Math.max(...tiles.map((t) => t.h));
let x = 0;
await sharp({ create: { width: W, height: H, channels: 3, background: '#fff' } })
  .composite(tiles.map((t) => { const o = { input: t.buf, left: x, top: 0 }; x += t.w + 8; return o; }))
  .png().toFile(out);
const dims = [];
for (const n of names) { const m = await sharp(path.join(root, n + '.png')).metadata(); dims.push(`${n}: ${m.width}x${m.height}`); }
console.log(dims.join('\n'));
