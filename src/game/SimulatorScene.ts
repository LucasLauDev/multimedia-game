import Phaser from 'phaser';
import { FOODS, type FoodItem } from '../data/gameAssets';
import { assetUrl } from '../utils/assetUrl';
import {
  BODY_STATES,
  EXERCISES,
  SW,
  buildFigure,
  defaultLook,
  gaitInfo,
  groundSpacing,
  type ExerciseId,
  type Look,
  type Prim,
} from './rig';

export interface SimulatorState {
  look: Look;
  exercise: ExerciseId;
}

const W = 760;
const H = 440;
const GY = 372; // ground baseline (feet)
const CX = 380;
const SC = 1.3;

function drawPrims(g: Phaser.GameObjects.Graphics, prims: Prim[]) {
  const path = (p: number[]) => {
    g.beginPath();
    g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  };
  const capsule = (x1: number, y1: number, x2: number, y2: number, r: number, color: number) => {
    g.fillStyle(color, 1);
    g.fillCircle(x1, y1, r);
    g.fillCircle(x2, y2, r);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return;
    const nx = (-dy / d) * r;
    const ny = (dx / d) * r;
    path([x1 + nx, y1 + ny, x2 + nx, y2 + ny, x2 - nx, y2 - ny, x1 - nx, y1 - ny]);
    g.closePath();
    g.fillPath();
  };
  for (const q of prims) {
    if (q.k === 'cap') {
      if (q.stroke !== undefined) capsule(q.x1, q.y1, q.x2, q.y2, q.r + SW, q.stroke);
      capsule(q.x1, q.y1, q.x2, q.y2, q.r, q.fill);
    } else if (q.k === 'circ') {
      if (q.fill !== undefined) {
        g.fillStyle(q.fill, 1);
        g.fillCircle(q.x, q.y, q.r);
      }
      if (q.stroke !== undefined) {
        g.lineStyle(q.sw ?? 2, q.stroke, 1);
        g.strokeCircle(q.x, q.y, q.r);
      }
    } else if (q.k === 'poly') {
      path(q.p);
      g.closePath();
      g.fillStyle(q.fill, 1);
      g.fillPath();
      if (q.stroke !== undefined) {
        g.lineStyle(q.sw ?? 2, q.stroke, 1);
        path(q.p);
        g.closePath();
        g.strokePath();
      }
    } else {
      g.lineStyle(q.w, q.color, 1);
      path(q.p);
      g.strokePath();
      g.fillStyle(q.color, 1);
      g.fillCircle(q.p[0], q.p[1], q.w / 2);
      g.fillCircle(q.p[q.p.length - 2], q.p[q.p.length - 1], q.w / 2);
    }
  }
}

export class SimulatorScene extends Phaser.Scene {
  private st: SimulatorState = { look: defaultLook('male'), exercise: 'standing' };
  private shown: 'front' | 'side' = 'front';
  private target: 'front' | 'side' = 'front';
  private turn = 1;
  private ph = 0;
  private scroll = 0;
  private ready = false;
  private pendingFeed: FoodItem[] = [];

  private dyn!: Phaser.GameObjects.Graphics;
  private shadow!: Phaser.GameObjects.Ellipse;
  private fig!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Text;
  private clouds: Phaser.GameObjects.Ellipse[] = [];

  constructor() {
    super({ key: 'SimulatorScene' });
  }

  preload() {
    for (const f of FOODS) this.load.image(`food-${f.id}`, assetUrl(f.image));
  }

  create() {
    const bg = this.add.graphics().setDepth(0);
    bg.fillGradientStyle(0x6ec6ff, 0x6ec6ff, 0xdcf4ff, 0xdcf4ff, 1);
    bg.fillRect(0, 0, W, H);
    this.add.circle(670, 66, 34, 0xfff59d, 0.45).setDepth(1);
    this.add.circle(670, 66, 22, 0xffe066, 1).setDepth(1);
    for (const c of [
      { x: 120, y: 70, w: 100, h: 30 },
      { x: 340, y: 50, w: 120, h: 34 },
      { x: 560, y: 90, w: 90, h: 26 },
    ]) {
      this.clouds.push(this.add.ellipse(c.x, c.y, c.w, c.h, 0xffffff, 0.9).setDepth(1));
    }
    this.dyn = this.add.graphics().setDepth(2);
    this.shadow = this.add.ellipse(CX, GY + 3, 120, 18, 0x0f172a, 0.22).setDepth(5);
    this.fig = this.add.graphics().setDepth(10);
    this.fig.setPosition(CX, GY);
    this.hud = this.add
      .text(16, 14, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#0f172a',
        backgroundColor: '#ffffffcc',
        padding: { x: 8, y: 4 },
      })
      .setDepth(40);
    this.ready = true;
    this.target = EXERCISES.find((e) => e.id === this.st.exercise)?.view ?? 'front';
    this.shown = this.target;
    this.applyHud();
    while (this.pendingFeed.length) {
      const f = this.pendingFeed.shift();
      if (f) this.playFeed(f);
    }
  }

  updateSimulatorState(next: SimulatorState) {
    const prevEx = this.st.exercise;
    this.st = { look: { ...next.look }, exercise: next.exercise };
    if (!this.ready) return;
    if (prevEx !== next.exercise) this.ph = 0;
    this.target = EXERCISES.find((e) => e.id === next.exercise)?.view ?? 'front';
    this.applyHud();
  }

  private applyHud() {
    if (!this.ready) return;
    const b = BODY_STATES.find((x) => x.id === this.st.look.body);
    const e = EXERCISES.find((x) => x.id === this.st.exercise);
    this.hud.setText(
      `${this.st.look.gender === 'male' ? 'Boy' : 'Girl'} • ${b?.label} • ${e?.label} (${this.target === 'front' ? 'front view' : 'side view'})`
    );
  }

  private drawWorld(dt: number, speed: number, spacing: number) {
    this.scroll += speed * dt * SC;
    const g = this.dyn;
    g.clear();
    const hp = 420;
    const off = (this.scroll * 0.12) % hp;
    g.fillStyle(0x9be7a8, 1);
    for (let i = -1; i < 3; i++) g.fillEllipse(i * hp + 120 - off, 330, 440, 120);
    g.fillStyle(0x86efac, 1);
    for (let i = -1; i < 3; i++) g.fillEllipse(i * hp + 330 - off, 340, 400, 100);
    g.fillStyle(0x4ade80, 1);
    g.fillRect(0, 322, W, H - 322);
    g.fillStyle(0x22c55e, 1);
    g.fillRect(0, 322, W, 6);
    g.fillStyle(0xe8d5b7, 1);
    g.fillRect(0, GY - 2, W, H - GY + 2);
    g.fillStyle(0xd9c09b, 1);
    const sp = spacing * SC;
    const o = this.scroll % sp;
    for (let x = -sp - o; x < W + sp; x += sp) {
      g.fillRect(x, GY + 12, sp * 0.45, 5);
      g.fillRect(x + sp * 0.22, GY + 40, sp * 0.45, 5);
    }
    g.fillStyle(0xcdb28a, 1);
    g.fillRect(0, GY - 2, W, 3);
  }

  update(_t: number, delta: number) {
    if (!this.ready) return;
    const dt = Math.min(delta / 1000, 0.05);
    const look = this.st.look;
    const ex = this.st.exercise;
    const gi = gaitInfo(look.body, ex);

    // squash-flip turn between front <-> side view
    if (this.shown !== this.target) {
      this.turn -= dt * 7;
      if (this.turn <= 0) {
        this.turn = 0;
        this.shown = this.target;
      }
    } else if (this.turn < 1) {
      this.turn = Math.min(1, this.turn + dt * 7);
    }

    this.ph = (this.ph + dt / gi.period) % 1;
    const moving = this.shown === 'side' && this.turn >= 1 ? gi.speed : 0;
    this.drawWorld(dt, moving, groundSpacing(look.body, ex));
    for (const c of this.clouds) {
      c.x -= (6 + moving * 0.03) * dt;
      if (c.x < -80) c.x = W + 80;
    }

    const showEx: ExerciseId = this.shown === 'front' ? 'standing' : ex === 'standing' ? 'walking' : ex;
    const prims = buildFigure(look, showEx, this.ph);
    this.fig.clear();
    this.fig.setScale(SC * Math.max(0.02, this.turn), SC);
    drawPrims(this.fig, prims);
    this.shadow.setScale(Math.max(0.2, this.turn), 1);
  }

  feedFood(food: FoodItem) {
    if (!this.ready) {
      this.pendingFeed.push(food);
      return;
    }
    this.playFeed(food);
  }

  private playFeed(food: FoodItem) {
    const key = `food-${food.id}`;
    if (!this.textures.exists(key)) return;
    const tx = CX;
    const ty = GY - 150;
    const img = this.add.image(660, 150, key).setDisplaySize(54, 54).setDepth(35);
    this.tweens.add({
      targets: img,
      x: tx,
      y: ty,
      scale: 0.25,
      angle: -25,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        img.destroy();
        const good = food.effects.health >= 0;
        const lines = [
          { t: `${food.effects.health >= 0 ? '+' : ''}${food.effects.health} Health`, c: good ? '#16a34a' : '#dc2626' },
          { t: `+${food.effects.calories} kcal`, c: food.effects.calories >= 250 ? '#dc2626' : '#b45309' },
        ];
        lines.forEach((l, i) => {
          const txt = this.add
            .text(tx, ty - 10 - i * 22, l.t, {
              fontFamily: 'ui-monospace, Consolas, monospace',
              fontSize: '16px',
              fontStyle: 'bold',
              color: l.c,
              stroke: '#ffffff',
              strokeThickness: 4,
            })
            .setOrigin(0.5)
            .setDepth(45);
          this.tweens.add({ targets: txt, y: txt.y - 46, alpha: 0, duration: 1000, ease: 'Quad.easeOut', onComplete: () => txt.destroy() });
        });
      },
    });
  }
}
