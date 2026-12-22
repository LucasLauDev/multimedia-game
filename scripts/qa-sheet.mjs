import sharp from 'sharp';
import { buildFigure, defaultLook, primsToSvg } from '../src/game/rig.ts';

const [, , gender = 'male', body = 'healthy', out = 'qa.png', hair = 'messy', outfit = 'casual', acc = ''] = process.argv;
const exs = ['standing', 'walking', 'running', 'jumping', 'stretching'];
const cols = 8;
const cw = 220;
const ch = 280;
const tiles = [];
let i = 0;
for (const ex of exs) {
  for (let k = 0; k < cols; k++) {
    const look = { ...defaultLook(gender), body, hair, outfit, acc: acc || null };
    const prims = buildFigure(look, ex, k / cols);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}"><rect width="100%" height="100%" fill="#e8f4ff"/><rect y="${ch - 28}" width="${cw}" height="28" fill="#e8d5b7"/><g transform="translate(${cw / 2},${ch - 28}) scale(0.9)">${primsToSvg(prims)}</g></svg>`;
    tiles.push({ input: Buffer.from(svg), left: k * cw, top: Math.floor(i / 1) * 0 + exs.indexOf(ex) * ch });
  }
  i++;
}
await sharp({ create: { width: cw * cols, height: ch * exs.length, channels: 3, background: '#fff' } }).composite(tiles).png().toFile(out);
console.log('ok');
