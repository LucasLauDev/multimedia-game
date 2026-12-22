import Phaser from 'phaser';
import { assetUrl } from '../utils/assetUrl';
import { FOODS, type FoodItem } from '../data/gameAssets';
import { ROOM_DECORATIONS } from '../data/gameWorld';
import {
  getDecorationNormBox,
  isPlacementValid,
  resolveDropPlacement,
  type PlacementMetrics,
} from '../data/roomPlacement';
import {
  EXERCISES,
  SW,
  buildFigure,
  defaultLook,
  gaitInfo,
  type ExerciseId,
  type Look,
  type Prim,
} from './rig';

export interface KidsRoomSceneProps {
  mode: 'room' | 'studio' | 'exercise';
  characterName: string;
  look: Look;
  exercise: ExerciseId;
  placedDecorations: string[];
  decorationPositions?: Record<string, { x: number; y: number }>;
}

export interface MealBatchAnim {
  seq: number;
  foods: FoodItem[];
  stars: number;
  heartDelta: number;
  coinsEarned: number;
}

export interface FloatingNoticeEvent {
  seq: number;
  lines: { text: string; color: string }[];
}

const REF_W = 800;
const REF_H = 460;

const DECO_HIT: Record<string, { hw: number; hh: number; ox?: number; oy?: number }> = {
  'rainbow-rug': { hw: 110, hh: 30, oy: 4 },
  'soccer-mat': { hw: 66, hh: 24 },
  'pyramid-poster': { hw: 38, hh: 48 },
  'space-clock': { hw: 34, hh: 24 },
  'trophy-shelf': { hw: 30, hh: 32 },
  'sunflower-pot': { hw: 24, hh: 42, oy: -16 },
  'star-lamp': { hw: 24, hh: 52, oy: -16 },
  'monstera-plant': { hw: 24, hh: 32, oy: -8 },
  'teddy-buddy': { hw: 26, hh: 30 },
  'sports-ball': { hw: 20, hh: 20 },
  'globe-stand': { hw: 22, hh: 26 },
  'kitty-cushion': { hw: 28, hh: 22 },
};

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

export class KidsRoomScene extends Phaser.Scene {
  private st: KidsRoomSceneProps = {
    mode: 'room',
    characterName: 'Hero',
    look: defaultLook('male'),
    exercise: 'standing',
    placedDecorations: [],
    decorationPositions: {},
  };

  private onDecorationMoved: ((id: string, x: number, y: number) => void) | null = null;
  private dragDecoId: string | null = null;
  private dragDecoOffsetX = 0;
  private dragDecoOffsetY = 0;
  private dragStartPos: { x: number; y: number } | null = null;
  private dragPlacementValid = true;
  private placeAnim: {
    id: string;
    from: { x: number; y: number };
    to: { x: number; y: number };
    elapsed: number;
    duration: number;
  } | null = null;

  private shown: 'front' | 'side' = 'front';
  private target: 'front' | 'side' = 'front';
  private turn = 1;
  private ph = 0;
  private elapsed = 0;
  private heroTravelX = 0;
  private heroFacing: 1 | -1 = 1;
  private ready = false;

  private vw = REF_W;
  private vh = REF_H;
  private panX = 0;
  private panY = 0;
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private panStartX = 0;
  private panStartY = 0;
  private dragCanvas: HTMLCanvasElement | null = null;
  private activeDragPointerId: number | null = null;

  private bgImage!: Phaser.GameObjects.Image;
  private decoBack!: Phaser.GameObjects.Graphics;
  private shadow!: Phaser.GameObjects.Ellipse;
  private fig!: Phaser.GameObjects.Graphics;
  private decoFront!: Phaser.GameObjects.Graphics;
  private placeGuide!: Phaser.GameObjects.Graphics;
  private nameTagBorder!: Phaser.GameObjects.Graphics;
  private nameTag!: Phaser.GameObjects.Text;

  private pendingMeals: MealBatchAnim[] = [];
  private pendingNotices: FloatingNoticeEvent[] = [];

  constructor() {
    super({ key: 'KidsRoomScene' });
  }

  preload() {
    this.load.image('bg-kids-room', assetUrl('/game-assets/backgrounds/kids-room.jpg'));
    this.load.image('bg-creator-studio', assetUrl('/game-assets/backgrounds/creator-studio.jpg'));
    this.load.image('bg-exercise-yard', assetUrl('/game-assets/backgrounds/exercise-yard.jpg'));
    for (const f of FOODS) {
      this.load.image(`food-${f.id}`, assetUrl(f.image));
    }
  }

  create() {
    this.vw = this.scale.width || REF_W;
    this.vh = this.scale.height || REF_H;

    const texKey = this.backgroundTextureKey(this.st.mode);
    this.bgImage = this.add.image(this.vw / 2, this.vh / 2, texKey).setDepth(0);

    this.decoBack = this.add.graphics().setDepth(3);
    this.shadow = this.add.ellipse(this.vw / 2, this.vh * 0.84, 130, 22, 0x1e293b, 0.24).setDepth(5);
    this.fig = this.add.graphics().setDepth(10);
    this.decoFront = this.add.graphics().setDepth(12);
    this.placeGuide = this.add.graphics().setDepth(18);
    this.nameTagBorder = this.add.graphics().setDepth(29);

    this.nameTag = this.add
      .text(this.vw / 2, 44, '', {
        fontFamily: '"Fredoka", "Nunito", "Trebuchet MS", sans-serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#1e293b',
        padding: { x: 14, y: 6 },
      })
      .setOrigin(0.5)
      .setDepth(30);

    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      this.vw = Math.max(300, gameSize.width);
      this.vh = Math.max(260, gameSize.height);
      this.clampPan();
      this.clampHeroTravel();
      this.layoutBackgroundAndHero();
    });

    this.bindCanvasDrag();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.unbindCanvasDrag, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.unbindCanvasDrag, this);

    this.ready = true;
    this.target = EXERCISES.find((e) => e.id === this.st.exercise)?.view ?? 'front';
    this.shown = this.target;
    this.layoutBackgroundAndHero();
    this.syncNameBadge();

    while (this.pendingMeals.length) {
      const m = this.pendingMeals.shift();
      if (m) this.runMealAnim(m);
    }
    while (this.pendingNotices.length) {
      const n = this.pendingNotices.shift();
      if (n) this.runNoticeAnim(n);
    }
  }

  private canvasToGame(ev: PointerEvent): { x: number; y: number } {
    const canvas = this.dragCanvas ?? this.game.canvas;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? this.scale.width / rect.width : 1;
    const scaleY = rect.height > 0 ? this.scale.height / rect.height : 1;
    return {
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY,
    };
  }

  private beginCanvasDrag(x: number, y: number) {
    if (this.placeAnim) this.finishPlaceAnim();
    const hitId = this.hitDecoration(x, y);
    if (hitId) {
      const pos = this.getDecorationScreenPos(hitId);
      this.dragDecoId = hitId;
      this.dragDecoOffsetX = x - pos.x;
      this.dragDecoOffsetY = y - pos.y;
      this.dragStartPos = { ...this.getDecorationNormPos(hitId) };
      this.dragPlacementValid = isPlacementValid(hitId, this.dragStartPos.x, this.dragStartPos.y, this.getPlacementMetrics());
      this.dragging = false;
      return;
    }
    this.dragging = true;
    this.dragStartX = x;
    this.dragStartY = y;
    this.panStartX = this.panX;
    this.panStartY = this.panY;
  }

  private moveCanvasDrag(x: number, y: number) {
    if (this.dragDecoId) {
      const next = this.screenToRoom(x - this.dragDecoOffsetX, y - this.dragDecoOffsetY);
      this.st.decorationPositions = {
        ...(this.st.decorationPositions ?? {}),
        [this.dragDecoId]: next,
      };
      this.dragPlacementValid = isPlacementValid(
        this.dragDecoId,
        next.x,
        next.y,
        this.getPlacementMetrics()
      );
      return;
    }
    if (!this.dragging) return;
    this.panX = this.panStartX + (x - this.dragStartX);
    this.panY = this.panStartY + (y - this.dragStartY);
    this.clampPan();
    this.layoutBackgroundAndHero();
  }

  private endCanvasDrag() {
    if (this.dragDecoId) {
      this.finishDecorationDrop(this.dragDecoId);
      this.dragDecoId = null;
      this.dragStartPos = null;
    }
    this.dragging = false;
    this.activeDragPointerId = null;
  }

  private readonly handleCanvasPointerDown = (ev: PointerEvent) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    if (this.activeDragPointerId !== null) return;
    const canvas = this.dragCanvas;
    if (!canvas) return;
    ev.preventDefault();
    this.activeDragPointerId = ev.pointerId;
    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch {
      // Some browsers reject capture if the pointer is already gone.
    }
    const point = this.canvasToGame(ev);
    this.beginCanvasDrag(point.x, point.y);
  };

  private readonly handleCanvasPointerMove = (ev: PointerEvent) => {
    if (this.activeDragPointerId !== ev.pointerId) return;
    ev.preventDefault();
    const point = this.canvasToGame(ev);
    this.moveCanvasDrag(point.x, point.y);
  };

  private readonly handleCanvasPointerUp = (ev: PointerEvent) => {
    if (this.activeDragPointerId !== ev.pointerId) return;
    ev.preventDefault();
    const canvas = this.dragCanvas;
    if (canvas?.hasPointerCapture(ev.pointerId)) {
      canvas.releasePointerCapture(ev.pointerId);
    }
    this.endCanvasDrag();
  };

  private bindCanvasDrag() {
    const canvas = this.game.canvas;
    this.dragCanvas = canvas;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this.handleCanvasPointerDown, { passive: false });
    canvas.addEventListener('pointermove', this.handleCanvasPointerMove, { passive: false });
    canvas.addEventListener('pointerup', this.handleCanvasPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', this.handleCanvasPointerUp, { passive: false });
    canvas.addEventListener('lostpointercapture', this.handleCanvasPointerUp, { passive: false });
  }

  private unbindCanvasDrag() {
    const canvas = this.dragCanvas;
    if (!canvas) return;
    canvas.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    canvas.removeEventListener('pointermove', this.handleCanvasPointerMove);
    canvas.removeEventListener('pointerup', this.handleCanvasPointerUp);
    canvas.removeEventListener('pointercancel', this.handleCanvasPointerUp);
    canvas.removeEventListener('lostpointercapture', this.handleCanvasPointerUp);
    this.dragCanvas = null;
    this.endCanvasDrag();
  }

  private backgroundTextureKey(mode: KidsRoomSceneProps['mode']) {
    if (mode === 'studio') return 'bg-creator-studio';
    if (mode === 'exercise') return 'bg-exercise-yard';
    return 'bg-kids-room';
  }

  /**
   * Maps normalized (0..1, 0..1) room coordinates onto the edge-to-edge covered background
   * so decorations and floor positions stay locked to the room art at any screen size!
   */
  private getCoverMetrics() {
    const coverScale = Math.max(this.vw / REF_W, this.vh / REF_H);
    const drawnW = REF_W * coverScale;
    const drawnH = REF_H * coverScale;
    return {
      coverScale,
      drawnW,
      drawnH,
      maxPanX: Math.max(0, (drawnW - this.vw) / 2),
      maxPanY: Math.max(0, (drawnH - this.vh) / 2),
    };
  }

  private clampPan() {
    const { maxPanX, maxPanY } = this.getCoverMetrics();
    this.panX = Phaser.Math.Clamp(this.panX, -maxPanX, maxPanX);
    this.panY = Phaser.Math.Clamp(this.panY, -maxPanY, maxPanY);
  }

  private roomToScreen(nx: number, ny: number): { x: number; y: number; coverScale: number } {
    const { coverScale, drawnW, drawnH } = this.getCoverMetrics();
    return {
      x: this.vw / 2 + (nx - 0.5) * drawnW + this.panX,
      y: this.vh / 2 + (ny - 0.5) * drawnH + this.panY,
      coverScale,
    };
  }

  private screenToRoom(sx: number, sy: number): { x: number; y: number } {
    const { drawnW, drawnH } = this.getCoverMetrics();
    return {
      x: Math.max(0.04, Math.min(0.96, 0.5 + (sx - this.vw / 2 - this.panX) / drawnW)),
      y: Math.max(0.06, Math.min(0.94, 0.5 + (sy - this.vh / 2 - this.panY) / drawnH)),
    };
  }

  setDecorationMoveHandler(handler: ((id: string, x: number, y: number) => void) | null) {
    this.onDecorationMoved = handler;
  }

  private getPlacementMetrics(): PlacementMetrics {
    const { coverScale, drawnW, drawnH } = this.getCoverMetrics();
    return {
      drawnW,
      drawnH,
      decoScale: Math.max(0.85, Math.min(1.55, coverScale)),
    };
  }

  private finishPlaceAnim() {
    if (!this.placeAnim) return;
    const { id, to } = this.placeAnim;
    this.st.decorationPositions = {
      ...(this.st.decorationPositions ?? {}),
      [id]: { ...to },
    };
    this.onDecorationMoved?.(id, to.x, to.y);
    this.placeAnim = null;
  }

  private startPlaceAnim(id: string, from: { x: number; y: number }, to: { x: number; y: number }) {
    this.placeAnim = { id, from: { ...from }, to: { ...to }, elapsed: 0, duration: 0.22 };
    this.st.decorationPositions = {
      ...(this.st.decorationPositions ?? {}),
      [id]: { ...from },
    };
  }

  private finishDecorationDrop(id: string) {
    const current = this.st.decorationPositions?.[id] ?? this.getDecorationNormPos(id);
    const metrics = this.getPlacementMetrics();
    const resolved = resolveDropPlacement(id, current.x, current.y, metrics);
    const fallback = this.dragStartPos ?? current;
    const target = resolved ?? fallback;
    const movedFar = Math.hypot(target.x - current.x, target.y - current.y) > 0.004;
    if (movedFar) {
      this.startPlaceAnim(id, current, target);
      return;
    }
    this.st.decorationPositions = {
      ...(this.st.decorationPositions ?? {}),
      [id]: { ...target },
    };
    this.onDecorationMoved?.(id, target.x, target.y);
  }

  private getDecorationNormPos(id: string): { x: number; y: number } {
    if (this.placeAnim?.id === id) {
      const t = Math.min(1, this.placeAnim.elapsed / this.placeAnim.duration);
      const eased = 1 - (1 - t) * (1 - t);
      return {
        x: this.placeAnim.from.x + (this.placeAnim.to.x - this.placeAnim.from.x) * eased,
        y: this.placeAnim.from.y + (this.placeAnim.to.y - this.placeAnim.from.y) * eased,
      };
    }
    const custom = this.st.decorationPositions?.[id];
    if (custom) return custom;
    if (id === 'rainbow-rug') {
      const { drawnW, drawnH } = this.getCoverMetrics();
      const { cx, gy } = this.getHeroAnchor();
      return {
        x: 0.5 + (cx - this.vw / 2 - this.panX) / drawnW,
        y: 0.5 + (gy + 2 - this.vh / 2 - this.panY) / drawnH,
      };
    }
    const item = ROOM_DECORATIONS.find((d) => d.id === id);
    return item ? { x: item.roomPos.x, y: item.roomPos.y } : { x: 0.5, y: 0.5 };
  }

  private getDecorationScreenPos(id: string): { x: number; y: number; s: number; depth: number } {
    const item = ROOM_DECORATIONS.find((d) => d.id === id);
    const norm = this.getDecorationNormPos(id);
    const mapped = this.roomToScreen(norm.x, norm.y);
    const s = Math.max(0.85, Math.min(1.55, mapped.coverScale));
    return { x: mapped.x, y: mapped.y, s, depth: item?.roomPos.depth ?? 3 };
  }

  private hitDecoration(px: number, py: number): string | null {
    if (this.st.mode !== 'room') return null;
    const placed = [...this.st.placedDecorations].sort((a, b) => {
      const da = ROOM_DECORATIONS.find((d) => d.id === a)?.roomPos.depth ?? 0;
      const db = ROOM_DECORATIONS.find((d) => d.id === b)?.roomPos.depth ?? 0;
      return db - da;
    });
    for (const id of placed) {
      const hit = DECO_HIT[id];
      if (!hit) continue;
      const pos = this.getDecorationScreenPos(id);
      const cx = pos.x + (hit.ox ?? 0) * pos.s;
      const cy = pos.y + (hit.oy ?? 0) * pos.s;
      if (Math.abs(px - cx) <= hit.hw * pos.s && Math.abs(py - cy) <= hit.hh * pos.s) return id;
    }
    return null;
  }

  private getHeroAnchor(): { cx: number; gy: number; sc: number } {
    const isPortraitMobile = this.vw < 720 && this.vh > this.vw;
    // Keep hero comfortably above bottom HUD/narration bar on tall mobile screens and big on laptop full-screen
    const floorNormY = this.st.mode === 'studio' ? 0.85 : isPortraitMobile ? 0.76 : 0.825;
    const { drawnH } = this.getCoverMetrics();
    const floorY = this.vh / 2 + (floorNormY - 0.5) * drawnH;
    const gy = Math.min(this.vh - 36, Math.max(this.vh * 0.62, floorY)) + this.panY;
    const { coverScale } = this.getCoverMetrics();
    // Keep the room hero locked to the background art so viewport resize does not change the proportion.
    const sc = this.st.mode === 'studio'
      ? Math.max(0.9, Math.min(1.85, Math.min(this.vw / 620, this.vh / 440) * 1.25))
      : coverScale * 1.14;
    return { cx: this.vw / 2 + this.panX, gy, sc };
  }

  private canHeroTravel() {
    return this.st.mode === 'exercise';
  }

  private isPatrolExercise(ex: ExerciseId = this.st.exercise) {
    return this.canHeroTravel() && (ex === 'walking' || ex === 'running');
  }

  private getHeroTravelBounds() {
    const { sc } = this.getHeroAnchor();
    const halfW = 54 * sc;
    const margin = 10;
    return {
      minX: halfW + margin,
      maxX: this.vw - halfW - margin,
    };
  }

  private clampHeroTravel() {
    if (!this.canHeroTravel()) {
      this.heroTravelX = 0;
      this.heroFacing = 1;
      return;
    }
    const { cx } = this.getHeroAnchor();
    const { minX, maxX } = this.getHeroTravelBounds();
    const heroX = Phaser.Math.Clamp(cx + this.heroTravelX, minX, maxX);
    this.heroTravelX = heroX - cx;
  }

  private getHeroWorldPos(): { x: number; y: number; sc: number; homeX: number } {
    const { cx, gy, sc } = this.getHeroAnchor();
    return { x: cx + this.heroTravelX, y: gy, sc, homeX: cx };
  }

  private layoutBackgroundAndHero() {
    if (!this.ready) return;
    const { coverScale } = this.getCoverMetrics();
    this.bgImage.setPosition(this.vw / 2 + this.panX, this.vh / 2 + this.panY);
    this.bgImage.setDisplaySize(REF_W * coverScale, REF_H * coverScale);
    this.clampHeroTravel();

    const { x, y, sc } = this.getHeroWorldPos();
    this.fig.setPosition(x, y);
    this.shadow.setPosition(x, y + 4);
    this.shadow.setSize(112 * sc, 18 * sc);
    this.syncNameBadge();
  }

  updateRoomState(next: KidsRoomSceneProps) {
    const prevEx = this.st.exercise;
    const prevMode = this.st.mode;
    this.st = {
      ...next,
      look: { ...next.look },
      placedDecorations: [...next.placedDecorations],
      decorationPositions: this.dragDecoId || this.placeAnim
        ? {
            ...(next.decorationPositions ?? {}),
            [(this.dragDecoId ?? this.placeAnim?.id)!]:
              this.st.decorationPositions?.[this.dragDecoId ?? this.placeAnim?.id ?? ''] ??
              next.decorationPositions?.[this.dragDecoId ?? this.placeAnim?.id ?? ''] ?? { x: 0.5, y: 0.5 },
          }
        : { ...(next.decorationPositions ?? {}) },
    };
    if (!this.ready) return;
    if (prevEx !== next.exercise) this.ph = 0;
    const keepSide =
      this.isPatrolExercise(next.exercise) ||
      (next.mode === 'exercise' && Math.abs(this.heroTravelX) > 1.5);
    this.target = keepSide ? 'side' : (EXERCISES.find((e) => e.id === next.exercise)?.view ?? 'front');
    if (prevMode !== next.mode) {
      this.bgImage.setTexture(this.backgroundTextureKey(next.mode));
      this.heroTravelX = 0;
      this.heroFacing = 1;
    }
    this.layoutBackgroundAndHero();
  }

  private syncNameBadge() {
    if (!this.ready) return;
    const trimmed = this.st.characterName.trim();
    const { x, y, sc } = this.getHeroWorldPos();
    if (this.st.mode === 'studio') {
      this.nameTag.setVisible(true);
      this.nameTag.setText(trimmed ? `✨ ${trimmed} ✨` : '✨ Design Your Hero! ✨');
      this.nameTag.setPosition(x, 38);
    } else {
      // Position a cute floating nameplate right under the hero's feet in the full-screen room
      const returningHome =
        this.canHeroTravel() && !this.isPatrolExercise() && Math.abs(this.heroTravelX) > 1.5;
      const badgeExercise = returningHome ? 'walking' : this.st.exercise;
      const exObj = EXERCISES.find((e) => e.id === badgeExercise);
      const suffix = badgeExercise !== 'standing' && exObj ? ` • ${exObj.icon} ${exObj.label}` : '';
      this.nameTag.setVisible(true);
      this.nameTag.setText(`⭐ ${trimmed || 'Hero'}${suffix}`);
      const tagX = Phaser.Math.Clamp(x, 78, this.vw - 78);
      this.nameTag.setPosition(tagX, Math.min(this.vh - 24, y + 22 * sc));
    }
    this.drawNameTagBorder();
  }

  private drawNameTagBorder() {
    this.nameTagBorder.clear();
    if (!this.nameTag.visible) return;
    const bounds = this.nameTag.getBounds();
    const x = bounds.x - 2;
    const y = bounds.y - 2;
    const w = bounds.width + 4;
    const h = bounds.height + 4;
    this.nameTagBorder.fillStyle(0xfffbeb, 0.96);
    this.nameTagBorder.fillRoundedRect(x, y, w, h, 10);
    this.nameTagBorder.lineStyle(3, 0xb45309, 1);
    this.nameTagBorder.strokeRoundedRect(x, y, w, h, 10);
  }

  private drawPlacementGuide() {
    this.placeGuide.clear();
    if (this.st.mode !== 'room' || !this.dragDecoId) return;

    const id = this.dragDecoId;
    const pos = this.getDecorationScreenPos(id);
    const box = getDecorationNormBox(id, this.getDecorationNormPos(id).x, this.getDecorationNormPos(id).y, this.getPlacementMetrics());
    const topLeft = this.roomToScreen(box.left, box.top);
    const bottomRight = this.roomToScreen(box.right, box.bottom);
    const x = topLeft.x;
    const y = topLeft.y;
    const w = Math.max(18, bottomRight.x - topLeft.x);
    const h = Math.max(18, bottomRight.y - topLeft.y);
    const valid = this.dragPlacementValid;
    const color = valid ? 0x22c55e : 0xfb7185;

    this.placeGuide.fillStyle(color, valid ? 0.1 : 0.16);
    this.placeGuide.fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 12);
    this.placeGuide.lineStyle(4, color, 0.95);
    this.placeGuide.strokeRoundedRect(x - 4, y - 4, w + 8, h + 8, 12);

    if (!valid) {
      this.placeGuide.fillStyle(0xffffff, 0.92);
      this.placeGuide.fillCircle(pos.x, y - 16, 11);
      this.placeGuide.lineStyle(3, 0xfb7185, 1);
      this.placeGuide.strokeCircle(pos.x, y - 16, 11);
      this.placeGuide.lineStyle(3, 0xfb7185, 1);
      this.placeGuide.beginPath();
      this.placeGuide.moveTo(pos.x - 5, y - 16);
      this.placeGuide.lineTo(pos.x + 5, y - 16);
      this.placeGuide.strokePath();
    }
  }

  private drawRoomDecorations(time: number) {
    this.decoBack.clear();
    this.decoFront.clear();
    this.drawPlacementGuide();
    if (this.st.mode !== 'room' || this.st.placedDecorations.length === 0) return;

    const placed = new Set(this.st.placedDecorations);

    for (const item of ROOM_DECORATIONS) {
      if (!placed.has(item.id)) continue;
      const pos = this.getDecorationScreenPos(item.id);
      const g = item.roomPos.depth >= 7 ? this.decoFront : this.decoBack;
      this.drawSingleDecoration(g, item.id, pos.x, pos.y, pos.s, time);
    }
  }

  private drawSingleDecoration(
    g: Phaser.GameObjects.Graphics,
    id: string,
    x: number,
    y: number,
    s: number,
    t: number
  ) {
    const sway = Math.sin(t * 2.2) * 2.4 * s;
    const pulse = 0.82 + Math.sin(t * 3) * 0.14;

    switch (id) {
      case 'rainbow-rug': {
        const cols = [0xfda4af, 0xfdba74, 0xfde047, 0x86efac, 0x93c5fd, 0xc4b5fd];
        cols.forEach((c, idx) => {
          g.fillStyle(c, 0.92);
          g.fillEllipse(x, y + 4 * s, (215 - idx * 25) * s, (52 - idx * 5.8) * s);
        });
        g.lineStyle(2.5 * s, 0xffffff, 0.85);
        g.strokeEllipse(x, y + 4 * s, 217 * s, 54 * s);
        break;
      }
      case 'soccer-mat': {
        g.fillStyle(0x16a34a, 0.94);
        g.fillRoundedRect(x - 64 * s, y - 16 * s, 128 * s, 40 * s, 12 * s);
        g.lineStyle(2 * s, 0xffffff, 0.85);
        g.strokeRoundedRect(x - 58 * s, y - 12 * s, 116 * s, 32 * s, 8 * s);
        g.strokeCircle(x, y + 4 * s, 10 * s);
        g.beginPath();
        g.moveTo(x, y - 12 * s);
        g.lineTo(x, y + 20 * s);
        g.strokePath();
        break;
      }
      case 'pyramid-poster': {
        g.fillStyle(0x78350f, 1);
        g.fillRoundedRect(x - 36 * s, y - 46 * s, 72 * s, 90 * s, 7 * s);
        g.fillStyle(0xfffbeb, 1);
        g.fillRoundedRect(x - 31 * s, y - 41 * s, 62 * s, 80 * s, 5 * s);
        g.fillStyle(0xfacc15, 1);
        g.fillRect(x - 24 * s, y + 16 * s, 48 * s, 12 * s);
        g.fillStyle(0x4ade80, 1);
        g.fillRect(x - 20 * s, y + 2 * s, 40 * s, 12 * s);
        g.fillStyle(0x38bdf8, 1);
        g.fillRect(x - 15 * s, y - 12 * s, 30 * s, 12 * s);
        g.fillStyle(0xfb923c, 1);
        g.fillRect(x - 10 * s, y - 24 * s, 20 * s, 10 * s);
        g.fillStyle(0xf43f5e, 1);
        g.fillTriangle(x, y - 36 * s, x - 7 * s, y - 26 * s, x + 7 * s, y - 26 * s);
        break;
      }
      case 'space-clock': {
        g.lineStyle(4 * s, 0xf59e0b, 0.85);
        g.strokeEllipse(x, y, 66 * s, 22 * s);
        g.fillStyle(0x38bdf8, 1);
        g.fillCircle(x, y, 22 * s);
        g.lineStyle(3 * s, 0x1e3a8a, 1);
        g.strokeCircle(x, y, 22 * s);
        g.fillStyle(0xffffff, 1);
        g.fillCircle(x, y, 17 * s);
        g.lineStyle(2.5 * s, 0x1e293b, 1);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x, y - 11 * s);
        g.moveTo(x, y);
        g.lineTo(x + 9 * s, y + 3 * s);
        g.strokePath();
        break;
      }
      case 'trophy-shelf': {
        g.fillStyle(0xf59e0b, 1);
        g.fillTriangle(x - 28 * s, y - 26 * s, x + 28 * s, y - 26 * s, x, y + 32 * s);
        g.lineStyle(2.5 * s, 0x92400e, 1);
        g.strokeTriangle(x - 28 * s, y - 26 * s, x + 28 * s, y - 26 * s, x, y + 32 * s);
        g.fillStyle(0xfef08a, 1);
        g.fillCircle(x, y - 6 * s, 10 * s);
        break;
      }
      case 'sunflower-pot': {
        g.fillStyle(0xd97706, 1);
        g.beginPath();
        g.moveTo(x - 16 * s, y);
        g.lineTo(x + 16 * s, y);
        g.lineTo(x + 12 * s, y + 26 * s);
        g.lineTo(x - 12 * s, y + 26 * s);
        g.closePath();
        g.fillPath();
        g.fillStyle(0xb45309, 1);
        g.fillRoundedRect(x - 19 * s, y - 5 * s, 38 * s, 7 * s, 3 * s);
        g.lineStyle(4 * s, 0x16a34a, 1);
        g.beginPath();
        g.moveTo(x, y - 5 * s);
        g.lineTo(x + sway, y - 34 * s);
        g.strokePath();
        const fx = x + sway;
        const fy = y - 36 * s;
        g.fillStyle(0xfacc15, 1);
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          g.fillCircle(fx + Math.cos(ang) * 11 * s, fy + Math.sin(ang) * 11 * s, 6 * s);
        }
        g.fillStyle(0x78350f, 1);
        g.fillCircle(fx, fy, 8 * s);
        break;
      }
      case 'star-lamp': {
        g.fillStyle(0xfef08a, 0.26 * pulse);
        g.fillCircle(x, y - 48 * s, 38 * s);
        g.lineStyle(4 * s, 0x94a3b8, 1);
        g.beginPath();
        g.moveTo(x, y + 18 * s);
        g.lineTo(x, y - 38 * s);
        g.strokePath();
        g.fillStyle(0x64748b, 1);
        g.fillEllipse(x, y + 20 * s, 32 * s, 10 * s);
        g.fillStyle(0xfde047, 1);
        g.fillCircle(x, y - 48 * s, 17 * s);
        g.lineStyle(2 * s, 0xca8a04, 1);
        g.strokeCircle(x, y - 48 * s, 17 * s);
        break;
      }
      case 'monstera-plant': {
        g.fillStyle(0xf8fafc, 1);
        g.fillRoundedRect(x - 15 * s, y, 30 * s, 24 * s, 6 * s);
        g.lineStyle(2 * s, 0x64748b, 1);
        g.strokeRoundedRect(x - 15 * s, y, 30 * s, 24 * s, 6 * s);
        g.fillStyle(0x22c55e, 1);
        g.fillEllipse(x - 11 * s + sway * 0.5, y - 14 * s, 18 * s, 26 * s);
        g.fillEllipse(x + 11 * s + sway * 0.5, y - 12 * s, 18 * s, 24 * s);
        g.fillStyle(0x16a34a, 1);
        g.fillEllipse(x + sway * 0.7, y - 22 * s, 16 * s, 28 * s);
        break;
      }
      case 'teddy-buddy': {
        g.fillStyle(0x0f172a, 0.16);
        g.fillEllipse(x, y + 24 * s, 46 * s, 12 * s);
        g.fillStyle(0xb45309, 1);
        g.fillCircle(x - 14 * s, y - 22 * s, 8 * s);
        g.fillCircle(x + 14 * s, y - 22 * s, 8 * s);
        g.fillCircle(x, y + 6 * s, 18 * s);
        g.fillCircle(x, y - 12 * s, 15 * s);
        g.fillStyle(0xfde68a, 1);
        g.fillCircle(x, y + 8 * s, 10 * s);
        g.fillCircle(x, y - 9 * s, 6 * s);
        g.fillStyle(0x1e293b, 1);
        g.fillCircle(x - 5 * s, y - 14 * s, 2.2 * s);
        g.fillCircle(x + 5 * s, y - 14 * s, 2.2 * s);
        g.fillCircle(x, y - 10 * s, 2.5 * s);
        break;
      }
      case 'sports-ball': {
        g.fillStyle(0x0f172a, 0.18);
        g.fillEllipse(x, y + 16 * s, 34 * s, 9 * s);
        g.fillStyle(0xf97316, 1);
        g.fillCircle(x, y, 16 * s);
        g.lineStyle(2 * s, 0x7c2d12, 1);
        g.strokeCircle(x, y, 16 * s);
        g.beginPath();
        g.moveTo(x - 15 * s, y);
        g.lineTo(x + 15 * s, y);
        g.moveTo(x, y - 15 * s);
        g.lineTo(x, y + 15 * s);
        g.strokePath();
        break;
      }
      case 'globe-stand': {
        g.fillStyle(0x78350f, 1);
        g.fillEllipse(x, y + 22 * s, 28 * s, 8 * s);
        g.lineStyle(3 * s, 0xb45309, 1);
        g.beginPath();
        g.moveTo(x, y + 20 * s);
        g.lineTo(x, y + 10 * s);
        g.strokePath();
        g.fillStyle(0x38bdf8, 1);
        g.fillCircle(x, y - 6 * s, 16 * s);
        g.fillStyle(0x4ade80, 1);
        g.fillCircle(x - 5 * s, y - 9 * s, 7 * s);
        g.fillCircle(x + 6 * s, y - 2 * s, 6 * s);
        g.lineStyle(2.2 * s, 0xd97706, 1);
        g.strokeCircle(x, y - 6 * s, 18 * s);
        break;
      }
      case 'kitty-cushion': {
        g.fillStyle(0x0f172a, 0.16);
        g.fillEllipse(x, y + 16 * s, 54 * s, 12 * s);
        g.fillStyle(0xf9a8d4, 1);
        g.fillTriangle(x - 18 * s, y - 6 * s, x - 22 * s, y - 24 * s, x - 6 * s, y - 14 * s);
        g.fillTriangle(x + 18 * s, y - 6 * s, x + 22 * s, y - 24 * s, x + 6 * s, y - 14 * s);
        g.fillEllipse(x, y + 2 * s, 48 * s, 30 * s);
        g.lineStyle(2 * s, 0xbe185d, 1);
        g.strokeEllipse(x, y + 2 * s, 48 * s, 30 * s);
        g.beginPath();
        g.moveTo(x - 12 * s, y);
        g.lineTo(x - 5 * s, y + 2 * s);
        g.moveTo(x + 5 * s, y + 2 * s);
        g.lineTo(x + 12 * s, y);
        g.strokePath();
        g.fillStyle(0xf43f5e, 1);
        g.fillCircle(x, y + 4 * s, 2.5 * s);
        break;
      }
    }
  }

  private updateHeroLocomotion(dt: number) {
    if (!this.canHeroTravel()) {
      this.heroTravelX = 0;
      this.heroFacing = 1;
      return;
    }

    const patrol = this.isPatrolExercise();
    const awayFromHome = Math.abs(this.heroTravelX) > 1.5;
    this.target = patrol || awayFromHome ? 'side' : (EXERCISES.find((e) => e.id === this.st.exercise)?.view ?? 'front');

    if (this.shown !== 'side' || this.turn < 1) return;

    const { cx, sc } = this.getHeroAnchor();
    const { minX, maxX } = this.getHeroTravelBounds();
    let heroX = cx + this.heroTravelX;

    if (patrol) {
      const speed = gaitInfo(this.st.look.body, this.st.exercise).speed * sc;
      heroX += this.heroFacing * speed * dt;
      if (heroX >= maxX) {
        heroX = maxX;
        this.heroFacing = -1;
      } else if (heroX <= minX) {
        heroX = minX;
        this.heroFacing = 1;
      }
    } else if (awayFromHome) {
      const homeSpeed = gaitInfo(this.st.look.body, 'walking').speed * sc * 0.82;
      const dir: 1 | -1 = cx >= heroX ? 1 : -1;
      this.heroFacing = dir;
      heroX += dir * homeSpeed * dt;
      if ((dir === 1 && heroX >= cx) || (dir === -1 && heroX <= cx)) {
        heroX = cx;
      }
    }

    heroX = Phaser.Math.Clamp(heroX, minX, maxX);
    this.heroTravelX = heroX - cx;
    if (!patrol && Math.abs(this.heroTravelX) <= 1.5) {
      this.heroTravelX = 0;
      this.heroFacing = 1;
    }
  }

  update(_t: number, delta: number) {
    if (!this.ready) return;
    const dt = Math.min(delta / 1000, 0.05);
    this.elapsed += dt;
    const look = this.st.look;
    const ex = this.st.exercise;
    const returningHome =
      this.canHeroTravel() && !this.isPatrolExercise() && Math.abs(this.heroTravelX) > 1.5;
    const gaitEx: ExerciseId = returningHome ? 'walking' : ex;
    const gi = gaitInfo(look.body, gaitEx);

    this.updateHeroLocomotion(dt);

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

    if (this.placeAnim) {
      this.placeAnim.elapsed += dt;
      if (this.placeAnim.elapsed >= this.placeAnim.duration) this.finishPlaceAnim();
    }

    const { x, y, sc } = this.getHeroWorldPos();
    this.fig.setPosition(x, y);
    this.shadow.setPosition(x, y + 4);
    this.syncNameBadge();

    this.drawRoomDecorations(this.elapsed);

    const showEx: ExerciseId =
      this.shown === 'front' ? 'standing' : returningHome || ex === 'standing' ? 'walking' : ex;
    const prims = buildFigure(look, showEx, this.ph);
    this.fig.clear();
    const face = this.shown === 'side' ? this.heroFacing : 1;
    this.fig.setScale(sc * Math.max(0.02, this.turn) * face, sc);
    drawPrims(this.fig, prims);
    this.shadow.setScale(Math.max(0.2, this.turn), 1);
  }

  playMealDish(batch: MealBatchAnim) {
    if (!this.ready) {
      this.pendingMeals.push(batch);
      return;
    }
    this.runMealAnim(batch);
  }

  playNotice(notice: FloatingNoticeEvent) {
    if (!this.ready) {
      this.pendingNotices.push(notice);
      return;
    }
    this.runNoticeAnim(notice);
  }

  private runMealAnim(batch: MealBatchAnim) {
    const { x: cx, y: gy, sc } = this.getHeroWorldPos();
    const tx = cx;
    const ty = gy - 120 * sc;
    const startX = Math.min(this.vw - 90, cx + 210);
    const startY = Math.max(110, ty + 20);

    const plate = this.add.ellipse(startX, startY + 12, 132, 46, 0xffffff, 0.96).setDepth(33);
    plate.setStrokeStyle(4, 0x38bdf8, 1);
    this.tweens.add({
      targets: plate,
      scale: 1.16,
      alpha: 0,
      delay: batch.foods.length * 95 + 220,
      duration: 320,
      onComplete: () => plate.destroy(),
    });

    batch.foods.forEach((food, idx) => {
      const key = `food-${food.id}`;
      if (!this.textures.exists(key)) return;
      const angleOffset = (idx - (batch.foods.length - 1) / 2) * 26;
      const img = this.add
        .image(startX + angleOffset * 0.8, startY - Math.abs(angleOffset) * 0.25, key)
        .setDisplaySize(56, 56)
        .setDepth(36 + idx);

      this.tweens.add({
        targets: img,
        x: tx + (idx % 2 === 0 ? -8 : 8),
        y: ty,
        scale: 0.24,
        angle: idx % 2 === 0 ? -24 : 24,
        delay: idx * 95,
        duration: 440,
        ease: 'Cubic.easeInOut',
        onComplete: () => {
          img.destroy();
          if (idx === batch.foods.length - 1) {
            const lines: { text: string; color: string }[] = [
              { text: `${'⭐'.repeat(batch.stars)} Diet!`, color: '#eab308' },
              {
                text: `${batch.heartDelta >= 0 ? '+' : ''}${batch.heartDelta} ❤️ Hearts`,
                color: batch.heartDelta >= 0 ? '#16a34a' : '#dc2626',
              },
            ];
            if (batch.coinsEarned > 0) {
              lines.push({ text: `+${batch.coinsEarned} 🪙 Coins`, color: '#d97706' });
            }
            this.spawnFloatingLines(lines);
          }
        },
      });
    });
  }

  private runNoticeAnim(notice: FloatingNoticeEvent) {
    this.spawnFloatingLines(notice.lines);
  }

  private spawnFloatingLines(lines: { text: string; color: string }[]) {
    const { x: cx, y: gy, sc } = this.getHeroWorldPos();
    const tx = cx;
    const ty = Math.max(90, gy - 165 * sc);
    lines.forEach((l, i) => {
      const txt = this.add
        .text(tx, ty - i * 28, l.text, {
          fontFamily: '"Fredoka", "Nunito", sans-serif',
          fontSize: '20px',
          fontStyle: 'bold',
          color: l.color,
          stroke: '#ffffff',
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setDepth(50);

      this.tweens.add({
        targets: txt,
        y: txt.y - 52,
        alpha: 0,
        delay: i * 85,
        duration: 1300,
        ease: 'Quad.easeOut',
        onComplete: () => txt.destroy(),
      });
    });
  }
}
