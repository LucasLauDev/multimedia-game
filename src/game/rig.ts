// Procedural kid character rig.
// Pure functions (no Phaser / DOM) so the exact same figure is drawn by the Phaser scene
// AND by the Node GIF generator (scripts/generate-exercise-gifs.mjs).
// World units: x = right, y = down, ground at y = 0, character ~190 units tall.

export type Gender = 'male' | 'female';
export type BodyStateId = 'healthy' | 'medium' | 'obesity';
export type ExerciseId = 'standing' | 'walking' | 'running' | 'jumping' | 'stretching';

export interface Look {
  gender: Gender;
  body: BodyStateId;
  outfit: string;
  hair: string;
  expr: string;
  shoe: string;
  acc: string | null;
  skinTone?: string;
  hairColor?: string;
}

export interface ColorSwatchOpt {
  id: string;
  label: string;
  hex: string;
  num: number;
}

export const SKIN_TONE_OPTS: ColorSwatchOpt[] = [
  { id: 'fair', label: 'Porcelain', hex: '#fde2cc', num: 0xfde2cc },
  { id: 'peach', label: 'Warm Peach', hex: '#f4c69a', num: 0xf4c69a },
  { id: 'golden', label: 'Golden Honey', hex: '#e4aa73', num: 0xe4aa73 },
  { id: 'amber', label: 'Caramel', hex: '#c68642', num: 0xc68642 },
  { id: 'deep', label: 'Rich Cocoa', hex: '#8d5524', num: 0x8d5524 },
];

export const HAIR_COLOR_OPTS: ColorSwatchOpt[] = [
  { id: 'espresso', label: 'Espresso', hex: '#2f2018', num: 0x2f2018 },
  { id: 'chestnut', label: 'Chestnut', hex: '#8e4a3a', num: 0x8e4a3a },
  { id: 'golden', label: 'Sunny Blonde', hex: '#d99b26', num: 0xd99b26 },
  { id: 'auburn', label: 'Ginger', hex: '#b84a27', num: 0xb84a27 },
  { id: 'midnight', label: 'Jet Black', hex: '#1a1c24', num: 0x1a1c24 },
  { id: 'berry', label: 'Berry Plum', hex: '#6d3b7a', num: 0x6d3b7a },
];

export type Prim =
  | { k: 'cap'; x1: number; y1: number; x2: number; y2: number; r: number; fill: number; stroke?: number }
  | { k: 'circ'; x: number; y: number; r: number; fill?: number; stroke?: number; sw?: number }
  | { k: 'poly'; p: number[]; fill: number; stroke?: number; sw?: number }
  | { k: 'line'; p: number[]; color: number; w: number };

// ------------------------------------------------------------------ option tables
export interface Opt {
  id: string;
  label: string;
  icon: string;
}

// Gender-specific option lists. Both genders have the SAME NUMBER of options per slot
// (so the same slot index maps across genders), but the styles themselves are different.
export const HAIR_OPTS: Record<Gender, Opt[]> = {
  male: [
    { id: 'messy', label: 'Messy', icon: '🌀' },
    { id: 'spiky', label: 'Spiky', icon: '⚡' },
    { id: 'curly', label: 'Curly', icon: '🌊' },
    { id: 'sidepart', label: 'Side Part', icon: '✂️' },
    { id: 'quiff', label: 'Quiff', icon: '😎' },
    { id: 'crew', label: 'Crew Cut', icon: '💈' },
  ],
  female: [
    { id: 'long', label: 'Long & Silky', icon: '💇‍♀️' },
    { id: 'bob', label: 'Cute Bob', icon: '🍒' },
    { id: 'ponytail', label: 'Ponytail', icon: '🎀' },
    { id: 'pigtails', label: 'Pigtails', icon: '🎎' },
    { id: 'buns', label: 'Buns', icon: '🍡' },
    { id: 'braid', label: 'Side Braid', icon: '🌸' },
  ],
};
export const OUTFIT_OPTS: Record<Gender, Opt[]> = {
  male: [
    { id: 'casual', label: 'Casual Tee', icon: '👕' },
    { id: 'sports', label: 'Sports Jersey', icon: '🏅' },
    { id: 'hoodie', label: 'Hoodie', icon: '🧥' },
    { id: 'school', label: 'School Uniform', icon: '🎒' },
    { id: 'winter', label: 'Winter Jacket', icon: '❄️' },
    { id: 'adventure', label: 'Explorer', icon: '🧭' },
  ],
  female: [
    { id: 'sundress', label: 'Sundress', icon: '👗' },
    { id: 'sports', label: 'Tennis Set', icon: '🎾' },
    { id: 'hoodie', label: 'Cozy Hoodie', icon: '🧁' },
    { id: 'school', label: 'Sailor Uniform', icon: '🎀' },
    { id: 'winter', label: 'Winter Coat', icon: '⛄' },
    { id: 'princess', label: 'Party Dress', icon: '👑' },
  ],
};
export const SHOE_OPTS: Record<Gender, Opt[]> = {
  male: [
    { id: 'sneakers', label: 'Sneakers', icon: '👟' },
    { id: 'boots', label: 'Boots', icon: '🥾' },
    { id: 'sandals', label: 'Sandals', icon: '🩴' },
    { id: 'hightops', label: 'High Tops', icon: '🏀' },
    { id: 'runners', label: 'Runners', icon: '🏃' },
    { id: 'slipons', label: 'Slip-ons', icon: '🥿' },
  ],
  female: [
    { id: 'sneakers', label: 'Pink Sneakers', icon: '👟' },
    { id: 'boots', label: 'Ankle Boots', icon: '👢' },
    { id: 'sandals', label: 'Pretty Sandals', icon: '👡' },
    { id: 'hightops', label: 'Lilac High Tops', icon: '🦄' },
    { id: 'runners', label: 'Runners', icon: '🏃‍♀️' },
    { id: 'slipons', label: 'Ballet Flats', icon: '🩰' },
  ],
};
export const ACC_OPTS: Record<Gender, Opt[]> = {
  male: [
    { id: 'cap', label: 'Cap', icon: '🧢' },
    { id: 'glasses', label: 'Glasses', icon: '👓' },
    { id: 'headphones', label: 'Headphones', icon: '🎧' },
    { id: 'backpack', label: 'Backpack', icon: '🎒' },
    { id: 'scarf', label: 'Scarf', icon: '🧣' },
    { id: 'watch', label: 'Smart Watch', icon: '⌚' },
  ],
  female: [
    { id: 'hairbow', label: 'Hair Bow', icon: '🎀' },
    { id: 'glasses', label: 'Glasses', icon: '👓' },
    { id: 'headband', label: 'Headband', icon: '🌷' },
    { id: 'backpack', label: 'Backpack', icon: '🎒' },
    { id: 'scarf', label: 'Scarf', icon: '🧣' },
    { id: 'watch', label: 'Smart Watch', icon: '⌚' },
  ],
};
// Switch gender but keep the same "slot" for each component (ids differ per gender).
export function remapLook(look: Look, to: Gender): Look {
  const m = <T extends Record<Gender, Opt[]>>(tbl: T, id: string) => {
    const i = tbl[look.gender].findIndex((o) => o.id === id);
    return tbl[to][Math.max(0, i)].id;
  };
  return {
    ...look,
    gender: to,
    hair: m(HAIR_OPTS, look.hair),
    outfit: m(OUTFIT_OPTS, look.outfit),
    shoe: m(SHOE_OPTS, look.shoe),
    acc: look.acc ? m(ACC_OPTS, look.acc) : null,
  };
}
export const EXPRESSIONS: Opt[] = [
  { id: 'happy', label: 'Happy', icon: '😊' },
  { id: 'excited', label: 'Excited', icon: '😆' },
  { id: 'surprised', label: 'Surprised', icon: '😮' },
  { id: 'sad', label: 'Sad', icon: '😢' },
  { id: 'angry', label: 'Angry', icon: '😠' },
  { id: 'tired', label: 'Tired', icon: '😪' },
  { id: 'wink', label: 'Winking', icon: '😉' },
  { id: 'worried', label: 'Worried', icon: '😟' },
];
export interface BodyOpt {
  id: BodyStateId;
  label: string;
  color: string;
  range: string;
  g: number; // girth multiplier
  belly: number;
  legR: number;
  armR: number;
}
export const BODY_STATES: BodyOpt[] = [
  { id: 'healthy', label: 'Healthy', color: '#22c55e', range: 'BMI 16–20', g: 1, belly: 0, legR: 8, armR: 6.5 },
  { id: 'medium', label: 'Medium', color: '#f59e0b', range: 'BMI 21–25', g: 1.26, belly: 7, legR: 9.8, armR: 7.6 },
  { id: 'obesity', label: 'Obesity', color: '#ef4444', range: 'BMI 26+', g: 1.52, belly: 15, legR: 11.6, armR: 8.8 },
];
export interface ExerciseOpt {
  id: ExerciseId;
  label: string;
  icon: string;
  view: 'front' | 'side';
  kcalPerSec: number;
  energyDrainPerSec: number;
  description: string;
}
export const EXERCISES: ExerciseOpt[] = [
  { id: 'standing', label: 'Standing', icon: '🧍', view: 'front', kcalPerSec: 0, energyDrainPerSec: 0, description: 'Resting pose, front facing (dress-up view).' },
  { id: 'walking', label: 'Walking', icon: '🚶', view: 'side', kcalPerSec: 1.2, energyDrainPerSec: 0.25, description: 'Steady heel-to-toe walk cycle.' },
  { id: 'running', label: 'Running', icon: '🏃', view: 'side', kcalPerSec: 3.4, energyDrainPerSec: 0.8, description: 'Fast run with flight phase.' },
  { id: 'jumping', label: 'Jumping', icon: '🤸', view: 'side', kcalPerSec: 2.6, energyDrainPerSec: 0.65, description: 'Crouch, launch, tuck and land.' },
  { id: 'stretching', label: 'Stretching', icon: '🧘', view: 'side', kcalPerSec: 0.8, energyDrainPerSec: 0.15, description: 'Reach up, then fold forward.' },
];

// ------------------------------------------------------------------ palettes
const OL = 0x4a3426; // outline
export const SW = 2.4;
const SKIN: Record<Gender, number> = { male: 0xf2c394, female: 0xfbdcc4 };
const HAIRC: Record<Gender, number> = { male: 0x2f2018, female: 0x8e4a3a };
function resolveSkin(look: Look): number {
  if (look.skinTone) {
    const hit = SKIN_TONE_OPTS.find((s) => s.id === look.skinTone);
    if (hit) return hit.num;
  }
  return SKIN[look.gender];
}
function resolveHairColor(look: Look): number {
  if (look.hairColor) {
    const hit = HAIR_COLOR_OPTS.find((c) => c.id === look.hairColor);
    if (hit) return hit.num;
  }
  return HAIRC[look.gender];
}
const lighten = (c: number, t: number) => {
  const ch = (s: number) => Math.round(((c >> s) & 255) * (1 - t) + 255 * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const WHITE = 0xffffff;

interface OutfitStyle {
  top: number;
  trim: number;
  bottom: number;
  kind: 'shorts' | 'pants' | 'skirt';
  long: boolean;
  deco: 'logo' | 'raglan' | 'hood' | 'tie' | 'puffer' | 'vest' | 'bow' | 'sparkle';
}
const OUTFIT_STYLES: Record<Gender, Record<string, OutfitStyle>> = {
  male: {
    casual: { top: 0xeaf3ff, trim: 0x2f6bd8, bottom: 0x2f5fc0, kind: 'shorts', long: false, deco: 'logo' },
    sports: { top: 0x2b8be8, trim: WHITE, bottom: 0x1e3a8a, kind: 'shorts', long: false, deco: 'raglan' },
    hoodie: { top: 0xe53935, trim: 0xb71c1c, bottom: 0x37474f, kind: 'shorts', long: true, deco: 'hood' },
    school: { top: WHITE, trim: 0x7b1e3a, bottom: 0x2b2f3a, kind: 'shorts', long: false, deco: 'tie' },
    winter: { top: 0x2f7fe0, trim: 0x1d4ea0, bottom: 0x37474f, kind: 'pants', long: true, deco: 'puffer' },
    adventure: { top: 0x6aa84f, trim: 0x3d6b2a, bottom: 0x8d7a4a, kind: 'pants', long: true, deco: 'vest' },
  },
  female: {
    sundress: { top: 0xff9ec7, trim: WHITE, bottom: 0xffb3d4, kind: 'skirt', long: false, deco: 'bow' },
    sports: { top: WHITE, trim: 0x4fa3f7, bottom: 0x4fa3f7, kind: 'skirt', long: false, deco: 'raglan' },
    hoodie: { top: 0xc7b3f2, trim: 0x9b82d6, bottom: 0xf3e5ff, kind: 'skirt', long: true, deco: 'hood' },
    school: { top: WHITE, trim: 0x2a3f8f, bottom: 0x2a3f8f, kind: 'skirt', long: false, deco: 'tie' },
    winter: { top: 0xf0627f, trim: WHITE, bottom: 0x6b4a9a, kind: 'pants', long: true, deco: 'puffer' },
    princess: { top: 0xb89cff, trim: 0xffe27a, bottom: 0xd2bdff, kind: 'skirt', long: false, deco: 'sparkle' },
  },
};
interface ShoeStyle {
  main: number;
  high: number; // shaft height
  flat: boolean;
}
const SHOE_STYLES: Record<Gender, Record<string, ShoeStyle>> = {
  male: {
    sneakers: { main: 0x2f6bd8, high: 0, flat: false },
    boots: { main: 0x8b5a2b, high: 15, flat: false },
    sandals: { main: 0xe8b27a, high: 0, flat: true },
    hightops: { main: 0x263238, high: 11, flat: false },
    runners: { main: 0xe53935, high: 0, flat: false },
    slipons: { main: 0x37474f, high: 0, flat: false },
  },
  female: {
    sneakers: { main: 0xff8ec0, high: 0, flat: false },
    boots: { main: 0xc58a6b, high: 12, flat: false },
    sandals: { main: 0xf8b8d0, high: 0, flat: true },
    hightops: { main: 0xb39ddb, high: 11, flat: false },
    runners: { main: 0x5cc8f5, high: 0, flat: false },
    slipons: { main: 0xf48fb1, high: 0, flat: true },
  },
};

// ------------------------------------------------------------------ geometry helpers
const PI = Math.PI;
const sm = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

class B {
  out: Prim[] = [];
  cap(x1: number, y1: number, x2: number, y2: number, r: number, fill: number, stroke: number | undefined = OL) {
    this.out.push({ k: 'cap', x1, y1, x2, y2, r, fill, stroke });
  }
  circ(x: number, y: number, r: number, fill: number, stroke: number | undefined = OL, sw = 2.2) {
    this.out.push({ k: 'circ', x, y, r, fill, stroke, sw });
  }
  ring(x: number, y: number, r: number, stroke: number, sw: number) {
    this.out.push({ k: 'circ', x, y, r, stroke, sw });
  }
  poly(p: number[], fill: number, stroke: number | undefined = OL, sw = 2.2) {
    this.out.push({ k: 'poly', p, fill, stroke, sw });
  }
  line(p: number[], color: number, w: number) {
    this.out.push({ k: 'line', p, color, w });
  }
  // Union of ellipses sharing one outline (no inner seams)
  blob(shapes: number[][], fill: number) {
    for (const s of shapes) this.poly(ell(s[0], s[1], s[2] + SW, s[3] + SW, s[4] ?? 0), OL, undefined);
    for (const s of shapes) this.poly(ell(s[0], s[1], s[2], s[3], s[4] ?? 0), fill, undefined);
  }
  add(prims: Prim[]) {
    this.out.push(...prims);
  }
}

function ell(cx: number, cy: number, rx: number, ry: number, rot = 0, n = 28): number[] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const p: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    p.push(cx + x * c - y * s, cy + x * s + y * c);
  }
  return p;
}
function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n: number): number[] {
  const p: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * PI) / 180;
    p.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  return p;
}
type Mapper = (x: number, y: number) => [number, number];
function mapPrims(prims: Prim[], P: Mapper): Prim[] {
  const mp = (arr: number[]) => {
    const o: number[] = [];
    for (let i = 0; i < arr.length; i += 2) {
      const [x, y] = P(arr[i], arr[i + 1]);
      o.push(x, y);
    }
    return o;
  };
  return prims.map((q): Prim => {
    if (q.k === 'cap') {
      const [x1, y1] = P(q.x1, q.y1);
      const [x2, y2] = P(q.x2, q.y2);
      return { ...q, x1, y1, x2, y2 };
    }
    if (q.k === 'circ') {
      const [x, y] = P(q.x, q.y);
      return { ...q, x, y };
    }
    return { ...q, p: mp(q.p) };
  });
}
function makeMapper(cx: number, cy: number, rot: number): Mapper {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return (x, y) => [cx + x * c - y * s, cy + x * s + y * c];
}

// piecewise key-frame curve with cosine easing between keys
function kf(t: number, keys: number[][]): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t <= b[0]) return lerp(a[1], b[1], 0.5 - 0.5 * Math.cos(PI * ((t - a[0]) / (b[0] - a[0]))));
  }
  return keys[keys.length - 1][1];
}

// ------------------------------------------------------------------ gait data
export interface GaitInfo {
  period: number; // seconds per loop (multiple of 0.04 => exact GIF frames)
  speed: number; // world units / second the ground scrolls (0 if stationary)
  S: number; // stride length
  beta: number; // stance duty
}
const GAIT_TABLE: Record<BodyStateId, Record<ExerciseId, [number, number]>> = {
  // [period, stride]
  healthy: { standing: [2.4, 0], walking: [0.96, 46], running: [0.64, 72], jumping: [1.2, 0], stretching: [2.4, 0] },
  medium: { standing: [2.4, 0], walking: [1.04, 42], running: [0.72, 66], jumping: [1.32, 0], stretching: [2.4, 0] },
  obesity: { standing: [2.4, 0], walking: [1.2, 36], running: [0.88, 56], jumping: [1.52, 0], stretching: [2.8, 0] },
};
export function gaitInfo(body: BodyStateId, ex: ExerciseId): GaitInfo {
  const [period, S] = GAIT_TABLE[body][ex];
  const beta = ex === 'running' ? 0.36 : 0.62;
  const speed = S > 0 ? S / period / beta : 0;
  return { period, speed, S, beta };
}
// Ground marker spacing that loops perfectly over one animation period
export function groundSpacing(body: BodyStateId, ex: ExerciseId): number {
  const g = gaitInfo(body, ex);
  const D = g.speed * g.period;
  if (D <= 0) return 80;
  return D / Math.max(1, Math.round(D / 80));
}

// ------------------------------------------------------------------ face
interface ExprDef {
  eye: 'open' | 'wide' | 'arc' | 'half';
  brow: number; // + = inner raised (sad/worried), - = inner lowered (angry)
  browLift: number;
  mouth: 'smile' | 'big' | 'o' | 'frown' | 'flat' | 'small';
  winkFar?: boolean;
}
const EXPR: Record<string, ExprDef> = {
  happy: { eye: 'open', brow: 0, browLift: 0, mouth: 'smile' },
  excited: { eye: 'arc', brow: 0, browLift: -2, mouth: 'big' },
  surprised: { eye: 'wide', brow: 0, browLift: -4, mouth: 'o' },
  sad: { eye: 'open', brow: 1, browLift: 0, mouth: 'frown' },
  angry: { eye: 'open', brow: -1, browLift: 1, mouth: 'frown' },
  tired: { eye: 'half', brow: 0.3, browLift: 1, mouth: 'flat' },
  wink: { eye: 'open', brow: 0, browLift: 0, mouth: 'smile', winkFar: true },
  worried: { eye: 'open', brow: 0.9, browLift: -1, mouth: 'small' },
};
const DARK = 0x2b1a14;

function faceEye(b: B, P: Mapper, cx: number, cy: number, sx: number, mode: ExprDef['eye'], blink: number, skin: number, fem = false, lash = 1) {
  const m = blink > 0.5 ? 'arc' : mode;
  if (m === 'arc') {
    const pts = [-5, 1.5, -2.5, -2.5, 0, -3.5, 2.5, -2.5, 5, 1.5].map((v, i) => (i % 2 ? cy + v : cx + v * sx));
    const q = mapPrims([{ k: 'line', p: pts, color: DARK, w: 2.6 }], P);
    b.add(q);
    if (fem) b.add(mapPrims([{ k: 'line', p: [cx + lash * 4 * sx, cy - 2.4, cx + lash * 8 * sx, cy - 5], color: DARK, w: 2 }], P));
    return;
  }
  const wide = m === 'wide';
  if (wide) {
    const [x, y] = P(cx, cy);
    b.circ(x, y, 8, WHITE, OL, 1.3);
  }
  const rx = (wide ? 4.4 : fem ? 5.6 : 4.2) * sx;
  const ry = wide ? 6.2 : fem ? 7.6 : 6;
  b.add(mapPrims([{ k: 'poly', p: ell(cx, cy, rx, ry), fill: DARK }], P));
  if (fem && !wide) {
    b.add(mapPrims([{ k: 'poly', p: ell(cx, cy + 2, rx * 0.78, ry * 0.68), fill: 0x8a5a9e }], P));
    b.add(mapPrims([{ k: 'poly', p: ell(cx, cy + 0.5, rx * 0.5, ry * 0.45), fill: 0x2b1a14 }], P));
    const [h2x, h2y] = P(cx - 1.6 * sx, cy + 4.2);
    b.circ(h2x, h2y, 1.1, WHITE, undefined);
    // eyelashes
    b.add(mapPrims([{ k: 'line', p: [cx - lash * 3 * sx, cy - ry + 0.5, cx + lash * 3.5 * sx, cy - ry - 0.6, cx + lash * 7.5 * sx, cy - ry + 0.2], color: DARK, w: 2.6 }], P));
  }
  const [hx, hy] = P(cx + 1.3 * sx, cy - 2.4);
  b.circ(hx, hy, fem ? 2.5 : 1.9, WHITE, undefined);
  if (m === 'half') {
    b.add(mapPrims([{ k: 'poly', p: [cx - 7 * sx, cy - 9, cx + 7 * sx, cy - 9, cx + 7 * sx, cy - 0.5, cx - 7 * sx, cy - 0.5], fill: skin }], P));
    b.add(mapPrims([{ k: 'line', p: [cx - 5.5 * sx, cy - 0.5, cx + 5.5 * sx, cy - 0.5], color: DARK, w: 2.4 }], P));
  }
}
function faceBrow(b: B, P: Mapper, cx: number, cy: number, sx: number, e: ExprDef, innerSign: number, fem = false) {
  // innerSign: +1 if inner end is toward +x
  const inner = cy - 9 - e.browLift - e.brow * 4 - (fem ? 2 : 0);
  const outer = cy - 9 - e.browLift + e.brow * 1.8 - (fem ? 2.5 : 0);
  const p = [cx - innerSign * 5.5 * sx, outer, cx + innerSign * 5.5 * sx, inner];
  b.add(mapPrims([{ k: 'line', p, color: fem ? 0x6a4030 : 0x2a1810, w: fem ? 1.8 : 3.4 }], P));
}
function faceMouth(b: B, P: Mapper, cx: number, cy: number, sx: number, kind: ExprDef['mouth']) {
  const sc = (arr: number[]) => arr.map((v, i) => (i % 2 ? cy + v : cx + v * sx));
  switch (kind) {
    case 'smile':
      b.add(mapPrims([{ k: 'line', p: sc([-8, 0, -4, 4, 0, 5.2, 4, 4, 8, 0]), color: DARK, w: 2.4 }], P));
      break;
    case 'big':
      b.add(mapPrims([{ k: 'poly', p: sc([-10, -1, 10, -1, 8, 7, 0, 12, -8, 7]), fill: 0x7a1f2b, stroke: DARK, sw: 1.6 }], P));
      b.add(mapPrims([{ k: 'poly', p: ell(cx, cy + 8, 4.5 * sx, 2.6), fill: 0xf06292 }], P));
      break;
    case 'o':
      b.add(mapPrims([{ k: 'poly', p: ell(cx, cy + 3, 4.4 * sx, 5.4), fill: 0x7a1f2b, stroke: DARK, sw: 1.6 }], P));
      break;
    case 'frown':
      b.add(mapPrims([{ k: 'line', p: sc([-7, 5, -3.5, 1, 0, 0, 3.5, 1, 7, 5]), color: DARK, w: 2.4 }], P));
      break;
    case 'flat':
      b.add(mapPrims([{ k: 'line', p: sc([-6, 2, 6, 2]), color: DARK, w: 2.4 }], P));
      break;
    default:
      b.add(mapPrims([{ k: 'poly', p: sc([-5, 0, 5, 0, 3.5, 6, -3.5, 6]), fill: 0x7a1f2b, stroke: DARK, sw: 1.4 }], P));
  }
}

// ------------------------------------------------------------------ hair
interface HairParts {
  back: Prim[];
  front: Prim[];
}
function hairParts(style: string, view: 'front' | 'side', col: number, swing: number, tie: number): HairParts {
  const R = 39;
  const back: Prim[] = [];
  const front: Prim[] = [];
  const poly = (arr: Prim[], p: number[]) => arr.push({ k: 'poly', p, fill: col, stroke: OL, sw: 2.2 });
  const blob = (arr: Prim[], x: number, y: number, r: number) => arr.push({ k: 'circ', x, y, r, fill: col, stroke: OL, sw: 2.2 });
  const tuft = (a: number, h: number, hw: number, base = R - 3) => {
    const p = (d: number, rr: number): [number, number] => [rr * Math.cos((d * PI) / 180), rr * Math.sin((d * PI) / 180)];
    const [x1, y1] = p(a - hw, base);
    const [x2, y2] = p(a, R + h);
    const [x3, y3] = p(a + hw, base);
    poly(front, [x1, y1, x2, y2, x3, y3]);
  };
  if (view === 'front') {
    let a0 = 165;
    let a1 = 375;
    let fr = [34, -2, 27, -12, 17, -17, 8, -11, -3, -18, -13, -12, -24, -17, -31, -8, -34, 0];
    if (style === 'sidepart') fr = [34, 0, 29, -9, 18, -11, 8, -16, -4, -23, -18, -14, -28, -5, -34, 2];
    if (style === 'bowl') {
      a0 = 150;
      a1 = 390;
      fr = [35, 10, 31, -7, 15, -9, 0, -10, -15, -9, -31, -7, -35, 10];
    }
    if (style === 'curly') fr = [34, -2, 26, -13, 14, -16, 0, -15, -14, -16, -26, -13, -34, -2];
    if (style === 'crew') fr = [34, -8, 28, -19, 14, -24, 0, -25, -14, -24, -28, -19, -34, -8];
    if (style === 'quiff') fr = [34, -4, 27, -14, 16, -20, 4, -22, -8, -18, -20, -14, -30, -8, -34, 0];
    if (style === 'long' || style === 'bob') fr = [34, 6, 28, -4, 16, -10, 4, -14, -4, -14, -16, -10, -28, -4, -34, 6];
    if (style === 'braid') fr = [34, 2, 28, -8, 16, -12, 4, -18, -8, -14, -22, -8, -30, 0, -34, 8];
    const rr = style === 'bowl' ? R + 3 : R;
    // back layer first
    if (style === 'long') {
      const sw = swing * 3;
      back.push({ k: 'poly', p: [-37, -12, -40, 8, -40, 28, -36, 42, -24, 47 + sw, 0, 49, 24, 47 + sw, 36, 42, 40, 28, 40, 8, 37, -12], fill: col, stroke: OL, sw: 2.2 });
    }
    if (style === 'bob') {
      back.push({ k: 'poly', p: [-37, -12, -42, 6, -41, 22, -34, 31, -18, 33, 0, 33, 18, 33, 34, 31, 41, 22, 42, 6, 37, -12], fill: col, stroke: OL, sw: 2.2 });
    }
    if (style === 'braid') {
      for (let i = 0; i < 6; i++) blob(front, -35 - i * 0.6 + swing * i * 0.8, 6 + i * 10.5, 7.2 - i * 0.2);
      front.push({ k: 'circ', x: -36 + swing * 5, y: 6 + 5 * 10.5 + 7, r: 4.2, fill: 0xff7eb6, stroke: OL, sw: 1.5 });
    }
    if (style === 'ponytail') {
      const sw = swing * 6;
      back.push({ k: 'cap', x1: 30, y1: -24, x2: 47 + sw, y2: 24, r: 9, fill: col, stroke: OL });
      back.push({ k: 'circ', x: 31, y: -24, r: 5.5, fill: 0xf06aa8, stroke: OL, sw: 1.6 });
    }
    if (style === 'pigtails') {
      const sw = swing * 5;
      for (const s of [-1, 1]) {
        back.push({ k: 'cap', x1: s * 34, y1: -4, x2: s * (44 + sw), y2: 32, r: 8, fill: col, stroke: OL });
        back.push({ k: 'circ', x: s * 34, y: -4, r: 5, fill: 0xf6c230, stroke: OL, sw: 1.6 });
      }
    }
    if (style === 'buns') {
      for (const s of [-1, 1]) {
        blob(back, s * 24, -R + 1, 13);
        back.push({ k: 'circ', x: s * 20, y: -R + 5, r: 4, fill: 0xf06aa8, stroke: OL, sw: 1.5 });
      }
    }
    poly(front, [...arcPts(0, 0, rr, a0, a1, 18), ...fr]);
    if (style === 'long') for (const s of [-1, 1]) front.push({ k: 'poly', p: [s * 30, -6, s * 38, 0, s * 38, 22, s * 34, 38, s * 30, 36, s * 28, 14], fill: col, stroke: OL, sw: 2 });
    if (style === 'bob') for (const s of [-1, 1]) front.push({ k: 'poly', p: [s * 30, -6, s * 38, 0, s * 38, 16, s * 33, 26, s * 29, 22, s * 28, 10], fill: col, stroke: OL, sw: 2 });
    if (style === 'quiff') poly(front, ell(10, -R - 2, 23, 12, -0.18));
    if (style === 'crew') front.push({ k: 'line', p: arcPts(0, 0, R - 5, 200, 340, 12), color: lighten(col, 0.18), w: 1.6 });
    if (style === 'long' || style === 'bob') front.push({ k: 'line', p: [0, -R + 2, -3, -14], color: 0x3a2018, w: 1.6 });
    front.push({ k: 'line', p: arcPts(0, 0, R - 8, 218, 262, 8), color: lighten(col, 0.38), w: 3 });
    if (style === 'messy') [200, 232, 262, 292, 325].forEach((a, i) => tuft(a, 11 + (i % 2) * 5, 9));
    if (style === 'spiky') [185, 209, 233, 257, 281, 305, 329, 353].forEach((a) => tuft(a, 18, 10));
    if (style === 'curly') {
      for (let a = 170; a <= 370; a += 20) blob(front, (R - 2) * Math.cos((a * PI) / 180), (R - 2) * Math.sin((a * PI) / 180), 10);
      blob(front, -20, -14, 8);
      blob(front, 0, -17, 8);
      blob(front, 20, -14, 8);
    }
    if (style === 'sidepart') front.push({ k: 'line', p: [-8, -R + 1, -4, -22], color: 0x2a170f, w: 2 });
  } else {
    const sw = swing * 14;
    if (style === 'long') {
      back.push({ k: 'cap', x1: -22, y1: -8, x2: -30 + sw * 0.5, y2: 46, r: 16, fill: col, stroke: OL });
    }
    if (style === 'bob') {
      back.push({ k: 'cap', x1: -22, y1: -6, x2: -26 + sw * 0.3, y2: 20, r: 17, fill: col, stroke: OL });
    }
    if (style === 'braid') {
      for (let i = 0; i < 6; i++) blob(back, -30 - i * 2 + sw * i * 0.1, -2 + i * 8.5, 7.4 - i * 0.2);
      back.push({ k: 'circ', x: -42 + sw * 0.5, y: 44, r: 4.2, fill: 0xff7eb6, stroke: OL, sw: 1.5 });
    }
    if (style === 'ponytail') {
      back.push({ k: 'cap', x1: -27, y1: -22, x2: -45 + sw, y2: 8 + Math.abs(swing) * 4, r: 9, fill: col, stroke: OL });
      back.push({ k: 'circ', x: -28, y: -22, r: 5.5, fill: 0xf06aa8, stroke: OL, sw: 1.6 });
    }
    if (style === 'pigtails') {
      back.push({ k: 'cap', x1: -30, y1: -2, x2: -42 + sw * 0.7, y2: 34, r: 8, fill: col, stroke: OL });
      back.push({ k: 'circ', x: -30, y: -2, r: 5, fill: 0xf6c230, stroke: OL, sw: 1.6 });
    }
    if (style === 'buns') {
      blob(back, -28, -26, 11);
      blob(front, -10, -R + 1, 13);
      front.push({ k: 'circ', x: -9, y: -R + 6, r: 4, fill: 0xf06aa8, stroke: OL, sw: 1.5 });
    }
    let a0 = 125;
    let fr = [36, -8, 30, -16, 22, -14, 14, -20, 4, -14, -2, -6, -10, 4, -14, 12, -24, 24];
    if (style === 'sidepart') fr = [37, 0, 31, -9, 22, -12, 10, -18, 0, -13, -4, -4, -10, 4, -14, 12, -24, 24];
    if (style === 'bowl') {
      a0 = 100;
      fr = [37, 6, 32, -8, 12, -10, -2, -8, -8, 6, -14, 18, -22, 28];
    }
    if (style === 'curly') fr = [37, -4, 30, -14, 20, -17, 10, -14, 0, -10, -8, 2, -14, 12, -24, 24];
    if (style === 'crew') {
      a0 = 150;
      fr = [37, -10, 31, -21, 20, -25, 6, -24, -4, -18, -10, -8, -16, 2, -22, 8];
    }
    if (style === 'quiff') fr = [37, -6, 31, -16, 21, -21, 9, -19, 0, -13, -6, -2, -12, 8, -24, 24];
    if (style === 'long' || style === 'bob' || style === 'braid') {
      a0 = 100;
      fr = [37, 4, 31, -6, 22, -12, 10, -15, 0, -11, -6, 0, -12, 10, -22, 22];
    }
    poly(front, [...arcPts(0, 0, style === 'bowl' ? R + 3 : R, a0, 352, 20), ...fr]);
    if (style === 'quiff') poly(front, ell(20, -R - 1, 20, 11, 0.2));
    front.push({ k: 'line', p: arcPts(0, 0, R - 8, 238, 292, 8), color: lighten(col, 0.38), w: 3 });
    if (style === 'messy') [215, 245, 275, 305, 335].forEach((a, i) => tuft(a, 11 + (i % 2) * 5, 9));
    if (style === 'spiky') [195, 219, 243, 267, 291, 315, 339].forEach((a) => tuft(a, 18, 10));
    if (style === 'curly') {
      for (let a = 140; a <= 350; a += 20) blob(front, (R - 2) * Math.cos((a * PI) / 180), (R - 2) * Math.sin((a * PI) / 180), 10);
      blob(front, 18, -15, 8);
      blob(front, 4, -14, 8);
    }
  }
  void tie;
  return { back, front };
}

// ------------------------------------------------------------------ shared head
interface HeadOpts {
  view: 'front' | 'side';
  look: Look;
  cx: number;
  cy: number;
  rot: number;
  swing: number;
  blink: number;
}
function drawHead(b: B, o: HeadOpts) {
  const { look } = o;
  const skin = resolveSkin(look);
  const hairCol = resolveHairColor(look);
  const P = makeMapper(o.cx, o.cy, o.rot);
  const e = EXPR[look.expr] ?? EXPR.happy;
  const hair = hairParts(look.hair, o.view, hairCol, o.swing, 0);
  b.add(mapPrims(hair.back, P));
  const L: Prim[] = [];
  const hb = new B();
  hb.circ(0, 0, 36, skin);
  if (o.view === 'front') {
    hb.circ(-36, 6, 6, skin); // ears
    hb.circ(36, 6, 6, skin);
    b.add(mapPrims(hb.out, P));
    // face
    const f = new B();
    const fem = look.gender === 'female';
    const blush = fem ? 0xff9eb0 : 0xf5b5a0;
    f.add(mapPrims([{ k: 'poly', p: ell(-23, 15, fem ? 8 : 5.5, fem ? 4.6 : 3.2), fill: blush }], P));
    f.add(mapPrims([{ k: 'poly', p: ell(23, 15, fem ? 8 : 5.5, fem ? 4.6 : 3.2), fill: blush }], P));
    faceEye(f, P, -13, 4, 1, e.eye, o.blink, skin, fem, -1);
    faceEye(f, P, 13, 4, 1, e.winkFar ? 'arc' : e.eye, o.blink, skin, fem, 1);
    faceBrow(f, P, -13, 4, 1, e, 1, fem);
    faceBrow(f, P, 13, 4, 1, e, -1, fem);
    faceMouth(f, P, 0, 21, 1, e.mouth);
    f.add(mapPrims([{ k: 'poly', p: ell(0, 12, 2, 1.4), fill: 0xe0a47c }], P));
    b.add(f.out);
    b.add(mapPrims(hair.front, P));
  } else {
    hb.circ(35, 8, 4.2, skin); // nose bump
    b.add(mapPrims(hb.out, P));
    const f = new B();
    const fem = look.gender === 'female';
    f.add(mapPrims([{ k: 'poly', p: ell(12, 14, fem ? 7 : 5, fem ? 4.5 : 3), fill: fem ? 0xff9eb0 : 0xf5b5a0 }], P));
    f.add(mapPrims([{ k: 'poly', p: ell(-5, 6, 5.5, 7), fill: skin, stroke: OL, sw: 2 }], P));
    faceEye(f, P, 18, 3, 0.9, e.winkFar ? 'arc' : e.eye, o.blink, skin, fem, -1);
    faceBrow(f, P, 18, 3, 0.9, e, -1, fem);
    faceMouth(f, P, 24, 21, 0.55, e.mouth);
    b.add(f.out);
    b.add(mapPrims(hair.front, P));
  }
  void L;
  // accessories on head
  const acc = look.acc;
  const A = new B();
  if (acc === 'hairbow') {
    const bc = 0xff5fa2;
    const [bx, by] = o.view === 'front' ? [24, -35] : [-8, -38];
    A.poly([bx, by, bx - 14, by - 9, bx - 14, by + 9], bc, OL, 1.8);
    A.poly([bx, by, bx + 14, by - 9, bx + 14, by + 9], bc, OL, 1.8);
    A.circ(bx, by, 4.2, 0xff2f86, OL, 1.6);
  } else if (acc === 'headband') {
    const hc = 0xff7eb6;
    if (o.view === 'front') A.line(arcPts(0, 2, 38.5, 182, 358, 20), hc, 5.5);
    else A.line(arcPts(0, 2, 38.5, 190, 335, 16), hc, 5.5);
    A.circ(o.view === 'front' ? 26 : 8, o.view === 'front' ? -29 : -38, 4.4, 0xffe27a, OL, 1.4);
  } else if (acc === 'cap') {
    const col = look.gender === 'male' ? 0x2f6bd8 : 0xf06aa8;
    if (o.view === 'front') {
      A.poly([...arcPts(0, 0, 42, 180, 360, 18)], col);
      A.poly(ell(0, -8, 41, 8), col);
      A.circ(0, -28, 5.5, WHITE, OL, 1.5);
    } else {
      A.poly([...arcPts(0, 0, 42, 165, 360, 18), 38, -8], col);
      A.poly([30, -14, 62, -8, 64, -3, 30, -7], col);
      A.circ(10, -34, 5, WHITE, OL, 1.5);
    }
  } else if (acc === 'glasses') {
    if (o.view === 'front') {
      A.ring(-13, 4, 11, 0x263238, 2.6);
      A.ring(13, 4, 11, 0x263238, 2.6);
      A.line([-2, 3, 2, 3], 0x263238, 2.4);
    } else {
      A.ring(18, 3, 11, 0x263238, 2.6);
      A.line([8, 3, -8, 5], 0x263238, 2.4);
    }
  } else if (acc === 'headphones') {
    const hp = 0x1e3a8a;
    if (o.view === 'front') {
      A.line(arcPts(0, 2, 41, 180, 360, 18), hp, 5);
      A.circ(-40, 4, 10, hp);
      A.circ(40, 4, 10, hp);
      A.circ(-40, 4, 5, 0x42a5f5, undefined);
      A.circ(40, 4, 5, 0x42a5f5, undefined);
    } else {
      A.line(arcPts(0, 2, 41, 150, 330, 18), hp, 5);
      A.circ(-5, 6, 12, hp);
      A.circ(-5, 6, 6, 0x42a5f5, undefined);
    }
  }
  if (A.out.length) b.add(mapPrims(A.out, P));
}

// ------------------------------------------------------------------ limbs / clothing helpers
interface V2 {
  x: number;
  y: number;
}
function ik(h: V2, f: V2, a: number, bl: number, dirSign = 1): V2 {
  let dx = f.x - h.x;
  let dy = f.y - h.y;
  let d = Math.hypot(dx, dy);
  const maxd = a + bl - 0.05;
  if (d > maxd) {
    dx *= maxd / d;
    dy *= maxd / d;
    d = maxd;
  }
  d = Math.max(d, 8);
  const cosA = Math.min(1, Math.max(-1, (a * a + d * d - bl * bl) / (2 * a * d)));
  const A = Math.acos(cosA);
  const base = Math.atan2(dy, dx);
  const k1 = { x: h.x + a * Math.cos(base + A), y: h.y + a * Math.sin(base + A) };
  const k2 = { x: h.x + a * Math.cos(base - A), y: h.y + a * Math.sin(base - A) };
  return (k1.x - k2.x) * dirSign >= 0 ? k1 : k2;
}

function drawShoeSide(b: B, look: Look, ankle: V2, ang: number, legR: number) {
  const st = SHOE_STYLES[look.gender][look.shoe] ?? SHOE_STYLES.male.sneakers;
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const ctr = { x: ankle.x + 7 * c, y: ankle.y + 7 * s };
  if (st.high > 0) b.cap(ankle.x, ankle.y, ankle.x, ankle.y - st.high, legR + 1.8, st.main);
  b.poly(ell(ctr.x, ctr.y + 2.2, 19, 6, ang), WHITE);
  b.poly(ell(ctr.x, ctr.y - 0.5, 18, st.flat ? 4.5 : 6.8, ang), st.main);
  if (!st.flat) b.circ(ctr.x + 8 * c, ctr.y - 2 + 8 * s * 0.2, 2.2, WHITE, undefined);
  else b.line([ankle.x - 2, ankle.y - 3, ankle.x + 14 * c, ankle.y + 3 + 14 * s], WHITE, 2);
}

// ------------------------------------------------------------------ SIDE VIEW
interface SidePose {
  hip: V2;
  lean: number;
  headRot: number;
  feet: { near: { x: number; y: number; ang: number }; far: { x: number; y: number; ang: number } };
  arms: { near: [number, number]; far: [number, number] };
  swing: number;
  sweat: number;
}

function sidePose(look: Look, ex: ExerciseId, ph: number): SidePose {
  const bs = BODY_STATES.find((x) => x.id === look.body) ?? BODY_STATES[0];
  const heavy = bs.g > 1.2 ? (bs.g > 1.4 ? 2 : 1) : 0;
  const gi = gaitInfo(look.body, ex);
  const mk = (x: number, y: number, ang = 0) => ({ x, y, ang });
  if (ex === 'walking' || ex === 'running') {
    const run = ex === 'running';
    const { S, beta } = gi;
    const leg = (u0: number) => {
      const u = ((u0 % 1) + 1) % 1;
      if (u < beta) {
        const k = u / beta;
        return mk(S / 2 - S * k, -7, -0.25 * Math.max(0, 1 - k / 0.25) + 0.55 * sm((k - 0.7) / 0.3));
      }
      const s = (u - beta) / (1 - beta);
      const m = (-S * (1 - beta)) / beta * 0.7;
      const s2 = s * s;
      const s3 = s2 * s;
      const x = (2 * s3 - 3 * s2 + 1) * (-S / 2) + (s3 - 2 * s2 + s) * m + (-2 * s3 + 3 * s2) * (S / 2) + (s3 - s2) * m;
      const lift = run ? 34 : 15;
      const y = -7 - lift * Math.sin(PI * Math.pow(s, run ? 0.7 : 1));
      return mk(x, y, 0.55 * (1 - s) * (1 - s) - 0.25 * s3);
    };
    const bobA = (run ? 7 : 3) * (1 + 0.25 * heavy);
    const base = run ? -56 : -71;
    const bobPh = Math.cos(4 * PI * (ph - beta / 2));
    const hipY = run ? base + bobA * bobPh : base - bobA * bobPh;
    const lean = (run ? 0.28 : 0.06) + heavy * 0.03;
    const th = run ? -1.0 * Math.cos(2 * PI * ph) + 0.15 : -0.5 * Math.cos(2 * PI * ph);
    const thF = run ? 1.0 * Math.cos(2 * PI * ph) + 0.15 : 0.5 * Math.cos(2 * PI * ph);
    const eb = (t: number) => (run ? 1.35 + 0.25 * t : 0.18 + 0.28 * Math.max(0, t));
    return {
      hip: { x: 0, y: hipY },
      lean,
      headRot: lean * 0.45,
      feet: { near: leg(ph), far: leg(ph + 0.5) },
      arms: { near: [th, eb(th)], far: [thF, eb(thF)] },
      swing: Math.cos(4 * PI * (ph - beta / 2) - 1.2),
      sweat: run ? 1 + heavy : 0,
    };
  }
  if (ex === 'jumping') {
    const air = [0.28, 0.72];
    const H = [54, 46, 36][heavy];
    const inAir = ph > air[0] && ph < air[1];
    const u = (ph - air[0]) / (air[1] - air[0]);
    const hipY = inAir
      ? -75 - H * 4 * u * (1 - u)
      : kf(ph, [[0, -73], [0.2, -46 + heavy * 2], [0.28, -75], [0.72, -75], [0.84, -44 + heavy * 2], [1, -73]]);
    const ext = inAir ? 66 - 20 * Math.sin(PI * u) : 70;
    const tuckX = inAir ? 10 * Math.sin(PI * u) : 0;
    const ay = (y: number) => Math.min(-7, hipY + ext - 0 * y);
    const nearY = ay(0);
    const th = kf(ph, [[0, 0.1], [0.2, -1.0], [0.3, 1.2], [0.45, 2.7], [0.6, 2.6], [0.72, 1.2], [0.84, -0.4], [1, 0.1]]);
    const lean = kf(ph, [[0, 0], [0.2, 0.35], [0.3, 0.1], [0.5, 0.05], [0.72, 0.1], [0.84, 0.3], [1, 0]]);
    return {
      hip: { x: 0, y: hipY },
      lean,
      headRot: lean * 0.4,
      feet: {
        near: mk(12 + tuckX, nearY, inAir ? 0.4 : 0),
        far: mk(-8 + tuckX * 0.4, ay(0), inAir ? 0.5 : 0),
      },
      arms: { near: [th, 0.3], far: [th - 0.15, 0.3] },
      swing: inAir ? -Math.cos(PI * u) : 0,
      sweat: 0,
    };
  }
  // stretching
  const lean = kf(ph, [[0, 0], [0.15, 0], [0.35, -0.15], [0.5, -0.15], [0.72, 1.25], [0.85, 1.25], [1, 0]]);
  const arm = kf(ph, [[0, 0.1], [0.15, 0.1], [0.35, 3.0], [0.5, 3.0], [0.72, 0.15], [0.85, 0.15], [1, 0.1]]);
  const tip = kf(ph, [[0, 0], [0.3, 1], [0.5, 1], [0.6, 0], [1, 0]]);
  const fold = Math.max(0, lean);
  const hipY = -72 - 6 * tip + 4 * fold;
  return {
    hip: { x: -13 * fold + 2 * tip, y: hipY },
    lean,
    headRot: lean * 0.7 + (tip > 0.5 ? -0.15 : 0),
    feet: { near: mk(6, -7 - 9 * tip, 0.6 * tip), far: mk(-6, -7 - 9 * tip, 0.6 * tip) },
    arms: { near: [arm, 0.12], far: [arm - 0.1, 0.12] },
    swing: fold > 0.2 ? 0.8 * fold : 0,
    sweat: 0,
  };
}

function drawSide(look: Look, ex: ExerciseId, ph: number, time: number): Prim[] {
  const b = new B();
  const bs = BODY_STATES.find((x) => x.id === look.body) ?? BODY_STATES[0];
  const sk = resolveSkin(look);
  const os = OUTFIT_STYLES[look.gender][look.outfit] ?? OUTFIT_STYLES.male.casual;
  const pose = sidePose(look, ex, ph);
  const { hip, lean } = pose;
  const a = { x: Math.sin(lean), y: -Math.cos(lean) }; // up the torso
  const n = { x: Math.cos(lean), y: Math.sin(lean) }; // forward
  const D = 17 * bs.g;
  const sho = { x: hip.x + a.x * 44, y: hip.y + a.y * 44 };
  const pants = os.kind === 'pants';
  const bottomCol = os.bottom;
  const T1 = 35;
  const T2 = 35;
  const legR = bs.legR;
  const acc = look.acc;

  const drawLeg = (f: { x: number; y: number; ang: number }, hipOff: number) => {
    const hp = { x: hip.x + hipOff, y: hip.y };
    const ankle = { x: hip.x + f.x, y: f.y };
    const knee = ik(hp, ankle, T1, T2, 1);
    const col = pants ? bottomCol : sk;
    b.cap(knee.x, knee.y, ankle.x, ankle.y, legR * 0.92, col);
    if (!pants) {
      const dx = knee.x - ankle.x;
      const dy = knee.y - ankle.y;
      const dl = Math.hypot(dx, dy) || 1;
      b.cap(ankle.x, ankle.y, ankle.x + (dx / dl) * 15, ankle.y + (dy / dl) * 15, legR * 0.92 + 0.6, WHITE);
    }
    b.cap(hp.x, hp.y, knee.x, knee.y, legR, col);
    if (os.kind === 'shorts') {
      const t = 0.62;
      b.cap(hp.x, hp.y, hp.x + (knee.x - hp.x) * t, hp.y + (knee.y - hp.y) * t, legR + 1.8, bottomCol);
    }
    drawShoeSide(b, look, ankle, f.ang, legR);
  };

  const drawArm = (ang: [number, number], far: boolean) => {
    const upper = 27;
    const fore = 25;
    const el = { x: sho.x + Math.sin(ang[0]) * upper, y: sho.y + Math.cos(ang[0]) * upper };
    const a2 = ang[0] + ang[1];
    const hand = { x: el.x + Math.sin(a2) * fore, y: el.y + Math.cos(a2) * fore };
    const r = bs.armR;
    const shade = far ? 0xe3b58c : sk;
    b.cap(sho.x, sho.y, el.x, el.y, r, os.long ? os.top : sk);
    b.cap(el.x, el.y, hand.x, hand.y, r * 0.92, os.long ? os.top : shade);
    if (os.long) b.circ(hand.x - Math.sin(a2) * 3, hand.y - Math.cos(a2) * 3, r * 0.95, os.trim, OL, 1.6);
    if (!os.long) {
      b.cap(sho.x, sho.y, sho.x + (el.x - sho.x) * 0.55, sho.y + (el.y - sho.y) * 0.55, r + 1.8, os.deco === 'raglan' ? os.trim : os.top);
    }
    b.circ(hand.x, hand.y, r + 1.2, shade);
    if (acc === 'watch' && !far) {
      const wx = hand.x - Math.sin(a2) * 7;
      const wy = hand.y - Math.cos(a2) * 7;
      b.circ(wx, wy, r + 2.6, 0x263238);
      b.circ(wx, wy, 3, 0x7dd3fc, undefined);
    }
  };

  // --- far side
  drawArm(pose.arms.far, true);
  drawLeg(pose.feet.far, -2);
  // backpack behind torso
  if (acc === 'backpack') {
    const bc = look.gender === 'male' ? 0x2f6bd8 : 0xf06aa8;
    const c = { x: hip.x + a.x * 28 - n.x * (D + 8), y: hip.y + a.y * 28 - n.y * (D + 8) };
    b.blob([[c.x, c.y, 15, 25, lean]], bc);
    b.poly(ell(c.x - n.x * 4, c.y - n.y * 4 + 6, 9, 9, lean), look.gender === 'male' ? 0x1e4aa8 : 0xd44a8c);
  }
  drawLeg(pose.feet.near, 2);

  // --- torso
  const mid = { x: hip.x + a.x * 22, y: hip.y + a.y * 22 };
  if (os.deco === 'hood') {
    b.blob([[sho.x - n.x * 8 + a.x * 2, sho.y - n.y * 8 + a.y * 2, 14, 12, lean]], os.top);
  }
  const bel = { x: hip.x + a.x * 10 + n.x * (D * 0.4 + bs.belly * 0.55), y: hip.y + a.y * 10 + n.y * (D * 0.4 + bs.belly * 0.55) };
  b.blob([[mid.x, mid.y, D, 28, lean], [bel.x, bel.y, D * 0.85 + bs.belly * 0.5, 17 + bs.belly * 0.2, lean]], os.top);
  if (os.deco === 'puffer') {
    for (const t of [0.15, 0.4, 0.65]) {
      const q = { x: hip.x + a.x * (44 * t + 4), y: hip.y + a.y * (44 * t + 4) };
      b.line([q.x - n.x * (D - 2), q.y - n.y * (D - 2), q.x + n.x * (D + bs.belly * 0.5 - 2), q.y + n.y * (D + bs.belly * 0.5 - 2)], os.trim, 2);
    }
  }
  if (os.deco === 'logo' || os.deco === 'raglan') {
    const q = { x: hip.x + a.x * 30 + n.x * (D * 0.55 + bs.belly * 0.3), y: hip.y + a.y * 30 + n.y * (D * 0.55 + bs.belly * 0.3) };
    b.circ(q.x, q.y, 4.5, os.deco === 'logo' ? 0x43a047 : os.trim, undefined);
  }
  if (os.deco === 'tie') {
    const q = { x: hip.x + a.x * 34 + n.x * (D * 0.7), y: hip.y + a.y * 34 + n.y * (D * 0.7) };
    b.poly([q.x - 3, q.y - 6, q.x + 3, q.y - 6, q.x + 4, q.y + 16, q.x, q.y + 20, q.x - 3, q.y + 16], os.trim, OL, 1.6);
  }
  if (os.deco === 'vest') {
    const q = { x: hip.x + a.x * 20 + n.x * (D * 0.7 + bs.belly * 0.4), y: hip.y + a.y * 20 + n.y * (D * 0.7 + bs.belly * 0.4) };
    b.poly(ell(q.x, q.y, 6, 7, lean), os.trim, OL, 1.6);
  }
  // bottoms (shorts / skirt / pants waist)
  const wb = { x: hip.x + a.x * 4 + n.x * (bs.belly * 0.3), y: hip.y + a.y * 4 + n.y * (bs.belly * 0.3) };
  if (os.kind === 'skirt') {
    const w = D + bs.belly * 0.4;
    const p1 = { x: hip.x + a.x * 12 - n.x * (w - 2), y: hip.y + a.y * 12 - n.y * (w - 2) };
    const p2 = { x: hip.x + a.x * 12 + n.x * (w + bs.belly * 0.3), y: hip.y + a.y * 12 + n.y * (w + bs.belly * 0.3) };
    const sway = pose.swing * 2;
    b.poly([p1.x, p1.y, p2.x, p2.y, p2.x + 14 + sway, hip.y + 24, p1.x - 14 + sway, hip.y + 24], os.bottom, OL, 2.2);
    b.line([p1.x - 12 + sway, hip.y + 21, p2.x + 12 + sway, hip.y + 21], os.trim, 3);
    if (os.deco === 'bow') b.circ(p1.x + 3, p1.y + 1, 4.2, 0xff6fa8, OL, 1.4);
    if (os.deco === 'sparkle') for (const q of [0.3, 0.6]) b.circ(p1.x + (p2.x - p1.x) * q, hip.y + 12, 2.4, os.trim, undefined);
  } else {
    b.blob([[wb.x, wb.y, D * 0.98, 13, lean]], bottomCol);
  }
  if (acc === 'scarf') {
    const sc = look.gender === 'male' ? 0xe53935 : 0xffb300;
    b.blob([[sho.x + a.x * 2, sho.y + a.y * 2, 14, 8, lean]], sc);
    const tl = Math.sin(time * 6) * 2 + pose.swing * 3;
    b.cap(sho.x - n.x * 8, sho.y - n.y * 8, sho.x - n.x * 28 + tl, sho.y + 12 + tl * 0.5, 5, sc);
  }
  if (acc === 'backpack') {
    const bc = look.gender === 'male' ? 0x1e4aa8 : 0xd44a8c;
    b.line([sho.x + n.x * 4, sho.y + n.y * 4, hip.x + a.x * 8 + n.x * (D - 2), hip.y + a.y * 8 + n.y * (D - 2)], bc, 5);
  }
  // --- head
  const hr = pose.headRot;
  const head = { x: sho.x + Math.sin(hr) * 33, y: sho.y - Math.cos(hr) * 33 };
  b.cap(sho.x, sho.y, head.x, head.y, 7.5, sk);
  const blink = ((time % 3.2) > 3.05 ? 1 : 0);
  drawHead(b, { view: 'side', look, cx: head.x, cy: head.y, rot: hr, swing: pose.swing, blink });
  drawArm(pose.arms.near, false);

  // sweat drops while running (more when heavier)
  for (let i = 0; i < pose.sweat; i++) {
    const t = (ph * 2 + i / 3) % 1;
    b.circ(head.x - 42 - t * 14, head.y - 18 + t * 40 + i * 6, 3.4 * (1 - t * 0.4), 0x7dd3fc, 0x3b9ad9, 1.2);
  }
  return b.out;
}

// ------------------------------------------------------------------ FRONT VIEW (standing / dress-up)
function drawFront(look: Look, ph: number): Prim[] {
  const b = new B();
  const bs = BODY_STATES.find((x) => x.id === look.body) ?? BODY_STATES[0];
  const sk = resolveSkin(look);
  const os = OUTFIT_STYLES[look.gender][look.outfit] ?? OUTFIT_STYLES.male.casual;
  const st = SHOE_STYLES[look.gender][look.shoe] ?? SHOE_STYLES.male.sneakers;
  const g = bs.g;
  const br = Math.sin(ph * 2 * PI);
  const t = ph * 2.4;
  const hipY = -73;
  const sY = hipY - 45 - br * 1.1;
  const W = 20 * g + bs.belly * 0.25;
  const lx = 8 + bs.legR * 0.95;
  const acc = look.acc;
  const legR = bs.legR;
  const bc = look.gender === 'male' ? 0x2f6bd8 : 0xf06aa8;

  if (acc === 'backpack') {
    b.blob([[-(W + 10), hipY - 26, 11, 24], [W + 10, hipY - 26, 11, 24]], bc);
  }
  // legs
  for (const s of [-1, 1]) {
    const col = os.kind === 'pants' ? os.bottom : sk;
    b.cap(s * lx, hipY, s * (lx + 1), -7, legR, col);
    if (os.kind !== 'pants') b.cap(s * (lx + 1), -7, s * (lx + 1), -22, legR + 0.6, WHITE);
    if (os.kind === 'shorts') b.cap(s * lx, hipY, s * (lx + 0.5), hipY + 24, legR + 1.8, os.bottom);
  }
  // shoes
  for (const s of [-1, 1]) {
    const x = s * (lx + 2.5);
    if (st.high > 0) b.cap(x, -7, x, -7 - st.high, legR + 1.8, st.main);
    b.poly(ell(x + s * 2, -2.5, 13.5, 6, 0), WHITE);
    b.poly(ell(x + s * 2, -5.5, 13, st.flat ? 4.8 : 7.2, 0), st.main);
    if (!st.flat) b.circ(x + s * 6, -8, 2.4, WHITE, undefined);
    else b.line([x - 6, -8, x + 6, -8], WHITE, 2);
  }
  // hood behind
  if (os.deco === 'hood') b.blob([[0, sY - 3, W + 5, 12]], os.top);
  // torso
  b.blob([[0, hipY - 24 - br * 0.5, W, 29], [0, hipY - 8, W + bs.belly * 0.6 + 1, 17 + bs.belly * 0.25]], os.top);
  // bottoms waist / skirt
  if (os.kind === 'skirt') {
    const wTop = W;
    const fl = os.deco === 'bow' || os.deco === 'sparkle' ? 20 : 12;
    const hem = [-wTop - fl - bs.belly * 0.5, hipY + 24, wTop + fl + bs.belly * 0.5, hipY + 24];
    b.poly([-wTop, hipY - 14, wTop, hipY - 14, hem[2], hem[3], hem[0], hem[1]], os.bottom, OL, 2.2);
    b.line([hem[0] + 3, hem[1] - 3, hem[2] - 3, hem[3] - 3], os.trim, 3);
    for (const q of [-0.5, 0, 0.5]) b.line([q * wTop, hipY - 12, q * (wTop + fl), hipY + 22], lighten(os.bottom, 0.25), 1.4);
  } else {
    b.blob([[0, hipY - 8, W + bs.belly * 0.45 + 1, 12]], os.bottom);
  }
  // deco
  const cy = hipY - 30;
  if (os.deco === 'logo') b.circ(0, cy, 5, 0x43a047, undefined);
  if (os.deco === 'raglan') b.circ(0, cy, 4.5, os.trim, undefined);
  if (os.deco === 'hood') {
    b.poly([-14, hipY - 14, 14, hipY - 14, 12, hipY + 2, -12, hipY + 2], os.trim, OL, 1.6);
    b.line([-5, sY + 6, -5, sY + 24], WHITE, 2);
    b.line([5, sY + 6, 5, sY + 24], WHITE, 2);
  }
  if (os.deco === 'tie') {
    if (look.gender === 'male') b.poly([-3, sY + 3, 3, sY + 3, 4.5, sY + 28, 0, sY + 33, -4.5, sY + 28], os.trim, OL, 1.6);
    else {
      b.poly([0, sY + 5, -11, sY - 1, -11, sY + 11], os.trim, OL, 1.6);
      b.poly([0, sY + 5, 11, sY - 1, 11, sY + 11], os.trim, OL, 1.6);
      b.circ(0, sY + 5, 3.6, os.trim, OL, 1.6);
    }
    b.poly([-12, sY - 1, 0, sY + 12, -3, sY - 3], WHITE, OL, 1.4);
    b.poly([12, sY - 1, 0, sY + 12, 3, sY - 3], WHITE, OL, 1.4);
  }
  if (os.deco === 'bow') {
    b.poly([0, hipY - 12, -12, hipY - 19, -12, hipY - 5], os.trim, OL, 1.5);
    b.poly([0, hipY - 12, 12, hipY - 19, 12, hipY - 5], os.trim, OL, 1.5);
    b.circ(0, hipY - 12, 3.4, 0xff6fa8, OL, 1.4);
    b.circ(0, sY + 14, 4.5, os.trim, undefined);
  }
  if (os.deco === 'sparkle') {
    for (const [qx, qy] of [[-12, hipY + 8], [10, hipY + 14], [-2, hipY - 22], [14, hipY - 36], [-14, hipY - 40]]) b.circ(qx, qy, 2.6, os.trim, undefined);
    b.poly([0, sY + 2, -5, sY + 9, 0, sY + 16, 5, sY + 9], os.trim, OL, 1.3);
  }
  if (os.deco === 'puffer') {
    for (const q of [0.25, 0.5, 0.75]) b.line([-W + 3, sY + 44 * q, W - 3, sY + 44 * q], os.trim, 2);
    b.line([0, sY + 4, 0, hipY - 2], os.trim, 2.4);
  }
  if (os.deco === 'vest') {
    b.poly(ell(-10, cy + 4, 6, 7), os.trim, OL, 1.5);
    b.poly(ell(10, cy + 4, 6, 7), os.trim, OL, 1.5);
  }
  if (acc === 'backpack') {
    for (const s of [-1, 1]) b.line([s * (W - 6), sY + 2, s * (W - 3), hipY - 8], look.gender === 'male' ? 0x1e4aa8 : 0xd44a8c, 5);
  }
  if (acc === 'scarf') {
    const sc = look.gender === 'male' ? 0xe53935 : 0xffb300;
    b.blob([[0, sY + 2, 22, 9]], sc);
    b.cap(10, sY + 8, 14, sY + 34, 5.5, sc);
  }
  // arms
  for (const s of [-1, 1]) {
    const shx = s * (W - 1);
    const th = s * (0.14 + 0.04 * br);
    const el = { x: shx + Math.sin(th) * 26, y: sY + 2 + Math.cos(th) * 26 };
    const th2 = th + s * 0.06;
    const hand = { x: el.x + Math.sin(th2) * 25, y: el.y + Math.cos(th2) * 25 };
    const r = bs.armR;
    b.cap(shx, sY + 2, el.x, el.y, r, os.long ? os.top : sk);
    b.cap(el.x, el.y, hand.x, hand.y, r * 0.92, os.long ? os.top : sk);
    if (os.long) b.circ(hand.x - Math.sin(th2) * 3, hand.y - Math.cos(th2) * 3, r * 0.95, os.trim, OL, 1.6);
    else b.cap(shx, sY + 2, shx + (el.x - shx) * 0.55, sY + 2 + (el.y - sY - 2) * 0.55, r + 1.8, os.deco === 'raglan' ? os.trim : os.top);
    b.circ(hand.x, hand.y, r + 1.2, sk);
    if (acc === 'watch' && s === 1) {
      const wx = hand.x - Math.sin(th2) * 7;
      const wy = hand.y - Math.cos(th2) * 7;
      b.circ(wx, wy, r + 2.6, 0x263238);
      b.circ(wx, wy, 3, 0x7dd3fc, undefined);
    }
  }
  // head
  const hc = { x: Math.sin(ph * 2 * PI) * 0.8, y: sY - 34 - br * 0.6 };
  b.cap(0, sY, hc.x, hc.y, 8, sk);
  const blink = t > 1.9 && t < 2.05 ? 1 : 0;
  drawHead(b, { view: 'front', look, cx: hc.x, cy: hc.y, rot: Math.sin(ph * 2 * PI) * 0.025, swing: br * 0.4, blink });
  return b.out;
}

// ------------------------------------------------------------------ public API
export function buildFigure(look: Look, ex: ExerciseId, ph: number): Prim[] {
  const time = ph * gaitInfo(look.body, ex).period;
  if (ex === 'standing') return drawFront(look, ph);
  return drawSide(look, ex, ph, time);
}

export function defaultLook(gender: Gender): Look {
  return { gender, body: 'healthy', outfit: gender === 'male' ? 'casual' : 'sundress', hair: gender === 'male' ? 'quiff' : 'long', expr: 'happy', shoe: 'sneakers', acc: null };
}

// ------------------------------------------------------------------ SVG export (used by GIF generator)
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const f1 = (n: number) => n.toFixed(2);
export function primsToSvg(prims: Prim[]): string {
  const o: string[] = [];
  for (const q of prims) {
    if (q.k === 'cap') {
      const d = `x1="${f1(q.x1)}" y1="${f1(q.y1)}" x2="${f1(q.x2)}" y2="${f1(q.y2)}" stroke-linecap="round"`;
      if (q.stroke !== undefined) o.push(`<line ${d} stroke="${hex(q.stroke)}" stroke-width="${f1(q.r * 2 + SW * 2)}"/>`);
      o.push(`<line ${d} stroke="${hex(q.fill)}" stroke-width="${f1(q.r * 2)}"/>`);
    } else if (q.k === 'circ') {
      const fill = q.fill === undefined ? 'none' : hex(q.fill);
      const st = q.stroke === undefined ? '' : ` stroke="${hex(q.stroke)}" stroke-width="${q.sw ?? 2}"`;
      o.push(`<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(q.r)}" fill="${fill}"${st}/>`);
    } else if (q.k === 'poly') {
      const pts: string[] = [];
      for (let i = 0; i < q.p.length; i += 2) pts.push(`${f1(q.p[i])},${f1(q.p[i + 1])}`);
      const st = q.stroke === undefined ? '' : ` stroke="${hex(q.stroke)}" stroke-width="${q.sw ?? 2}" stroke-linejoin="round"`;
      o.push(`<polygon points="${pts.join(' ')}" fill="${hex(q.fill)}"${st}/>`);
    } else {
      const pts: string[] = [];
      for (let i = 0; i < q.p.length; i += 2) pts.push(`${f1(q.p[i])},${f1(q.p[i + 1])}`);
      o.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${hex(q.color)}" stroke-width="${q.w}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  }
  return o.join('');
}
