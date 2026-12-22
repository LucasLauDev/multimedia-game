// Contact sheet of every hair style / outfit for both genders (front + side).
import sharp from 'sharp';
import { buildFigure, defaultLook, primsToSvg, HAIR_OPTS, OUTFIT_OPTS } from '../src/game/rig.ts';

const out = process.argv[2] || 'looks.png';
const cw = 170, ch = 250;
const tiles = [];
let row = 0;
for (const gender of ['male', 'female']) {
  const rows = [
    HAIR_OPTS[gender].map((h, i) => ({ hair: h.id, outfit: OUTFIT_OPTS[gender][i].id, ex: 'standing' })),
    HAIR_OPTS[gender].map((h, i) => ({ hair: h.id, outfit: OUTFIT_OPTS[gender][i].id, ex: 'walking' })),
  ];
  for (const r of rows) {
    r.forEach((c, k) => {
      const look = { ...defaultLook(gender), hair: c.hair, outfit: c.outfit };
      const prims = buildFigure(look, c.ex, 0.2);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}"><rect width="100%" height="100%" fill="#e8f4ff"/><g transform="translate(${cw / 2},${ch - 20}) scale(0.78)">${primsToSvg(prims)}</g></svg>`;
      tiles.push({ input: Buffer.from(svg), left: k * cw, top: row * ch });
    });
    row++;
  }
}
await sharp({ create: { width: cw * 6, height: ch * row, channels: 3, background: '#fff' } }).composite(tiles).png().toFile(out);
console.log('ok');
