// Generates looping exercise GIFs from the SAME procedural rig used by the Phaser stage.
// Output: public/game-assets/exercises/<gender>/<body>/<exercise>.gif
// Run: node scripts/generate-exercise-gifs.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { BODY_STATES, EXERCISES, buildFigure, defaultLook, gaitInfo, groundSpacing, primsToSvg } from '../src/game/rig.ts';

const OUT = path.join(process.cwd(), 'public', 'game-assets', 'exercises');
const W = 280;
const H = 320;
const GY = 272;
const CX = 140;
const SC = 0.95;
const FRAME_MS = 40;

function bgSvg(scroll, spacing, side) {
  const sp = spacing * SC;
  const off = (scroll * SC) % sp;
  let marks = '';
  for (let x = -sp - off; x < W + sp; x += sp) {
    marks += `<rect x="${x.toFixed(2)}" y="${GY + 10}" width="${(sp * 0.45).toFixed(2)}" height="4" fill="#d9c09b"/>`;
    marks += `<rect x="${(x + sp * 0.22).toFixed(2)}" y="${GY + 30}" width="${(sp * 0.45).toFixed(2)}" height="4" fill="#d9c09b"/>`;
  }
  return `
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ec6ff"/><stop offset="1" stop-color="#dcf4ff"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <circle cx="${W - 38}" cy="38" r="20" fill="#ffe066"/>
  <ellipse cx="60" cy="40" rx="34" ry="11" fill="#fff" opacity=".9"/>
  <ellipse cx="170" cy="62" rx="30" ry="10" fill="#fff" opacity=".9"/>
  <ellipse cx="70" cy="${GY - 24}" rx="150" ry="46" fill="#9be7a8"/>
  <ellipse cx="220" cy="${GY - 18}" rx="130" ry="38" fill="#86efac"/>
  <rect y="${GY - 36}" width="${W}" height="${H}" fill="#4ade80"/>
  <rect y="${GY - 36}" width="${W}" height="4" fill="#22c55e"/>
  <rect y="${GY - 2}" width="${W}" height="${H - GY + 2}" fill="#e8d5b7"/>
  ${side ? marks : ''}
  <rect y="${GY - 2}" width="${W}" height="3" fill="#cdb28a"/>
  <ellipse cx="${CX}" cy="${GY + 2}" rx="48" ry="7" fill="#0f172a" opacity=".2"/>`;
}

async function render(look, ex) {
  const gi = gaitInfo(look.body, ex);
  const N = Math.round(gi.period / (FRAME_MS / 1000));
  const spacing = groundSpacing(look.body, ex);
  const side = ex !== 'standing';
  const buffers = [];
  for (let i = 0; i < N; i++) {
    const ph = i / N;
    const t = ph * gi.period;
    const prims = buildFigure(look, ex, ph);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bgSvg(gi.speed * t, spacing, side)}<g transform="translate(${CX},${GY}) scale(${SC})">${primsToSvg(prims)}</g></svg>`;
    const raw = await sharp(Buffer.from(svg), { density: 72 }).removeAlpha().raw().toBuffer();
    buffers.push(raw);
  }
  const all = Buffer.concat(buffers);
  const dir = path.join(OUT, look.gender, look.body);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${ex}.gif`);
  await sharp(all, { raw: { width: W, height: H * N, channels: 3, pageHeight: H } })
    .gif({ delay: FRAME_MS, loop: 0 })
    .toFile(file);
  return `${look.gender}/${look.body}/${ex}.gif (${N} frames)`;
}

let n = 0;
for (const gender of ['male', 'female']) {
  for (const body of BODY_STATES) {
    for (const ex of EXERCISES) {
      const look = { ...defaultLook(gender), body: body.id };
      console.log(await render(look, ex.id));
      n++;
    }
  }
}
console.log(`Done: ${n} GIFs`);
