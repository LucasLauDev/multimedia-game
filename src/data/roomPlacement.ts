import { ROOM_DECORATIONS, type RoomDecoration } from './gameWorld.ts';

/** Normalized 0..1 rectangle on the kids-room background. Tweak these to retune zones. */
export interface NormRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacementMetrics {
  drawnW: number;
  drawnH: number;
  decoScale: number;
}

export interface NormPoint {
  x: number;
  y: number;
}

export interface NormBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Invisible placement zones for the static kids-room background.
 * Coordinates are normalized against the full background image.
 */
export const ROOM_PLACEMENT_ZONES = {
  floor: [{ id: 'open-floor', x: 0.03, y: 0.668, w: 0.94, h: 0.302 }] satisfies NormRect[],
  wall: [
    { id: 'left-wall', x: 0.025, y: 0.125, w: 0.435, h: 0.275 },
    { id: 'right-wall', x: 0.782, y: 0.125, w: 0.193, h: 0.275 },
  ] satisfies NormRect[],
  bed: [{ id: 'bed-top', x: 0.105, y: 0.528, w: 0.325, h: 0.138 }] satisfies NormRect[],
  sill: [{ id: 'window-sill', x: 0.500, y: 0.476, w: 0.258, h: 0.054 }] satisfies NormRect[],
  shelf: [{ id: 'cabinet-top', x: 0.808, y: 0.414, w: 0.146, h: 0.056 }] satisfies NormRect[],
  restricted: [
    { id: 'window', x: 0.505, y: 0.155, w: 0.248, h: 0.318 },
    { id: 'ceiling', x: 0, y: 0, w: 1, h: 0.115 },
  ] satisfies NormRect[],
};

/** Visual half-size of each decoration in the 800×460 room reference space. */
export const DECO_PLACE_BOUNDS: Record<string, { hw: number; hh: number; ox?: number; oy?: number }> = {
  'rainbow-rug': { hw: 110, hh: 28, oy: 4 },
  'soccer-mat': { hw: 66, hh: 22, oy: 4 },
  'pyramid-poster': { hw: 38, hh: 46 },
  'space-clock': { hw: 34, hh: 24 },
  'trophy-shelf': { hw: 30, hh: 32 },
  'sunflower-pot': { hw: 22, hh: 36, oy: -8 },
  'star-lamp': { hw: 24, hh: 46, oy: -18 },
  'monstera-plant': { hw: 24, hh: 32, oy: -6 },
  'teddy-buddy': { hw: 26, hh: 30 },
  'sports-ball': { hw: 18, hh: 18 },
  'globe-stand': { hw: 20, hh: 26 },
  'kitty-cushion': { hw: 28, hh: 24 },
};

const SNAP_RADIUS = 0.12;
const EDGE_SLACK = 0.006;

export const DEFAULT_PLACEMENT_METRICS: PlacementMetrics = {
  drawnW: 800,
  drawnH: 460,
  decoScale: 1,
};

export function getDecorationPlacement(id: string): RoomDecoration | undefined {
  return ROOM_DECORATIONS.find((item) => item.id === id);
}

export function getDecorationNormBox(
  id: string,
  nx: number,
  ny: number,
  metrics: PlacementMetrics = DEFAULT_PLACEMENT_METRICS
): NormBox {
  const bound = DECO_PLACE_BOUNDS[id] ?? { hw: 24, hh: 24 };
  const hw = ((bound.hw * metrics.decoScale) / metrics.drawnW);
  const hh = ((bound.hh * metrics.decoScale) / metrics.drawnH);
  const ox = ((bound.ox ?? 0) * metrics.decoScale) / metrics.drawnW;
  const oy = ((bound.oy ?? 0) * metrics.decoScale) / metrics.drawnH;
  const cx = nx + ox;
  const cy = ny + oy;
  return {
    left: cx - hw,
    top: cy - hh,
    right: cx + hw,
    bottom: cy + hh,
  };
}

function rectContainsBox(zone: NormRect, box: NormBox, slack = EDGE_SLACK): boolean {
  return (
    box.left >= zone.x - slack &&
    box.top >= zone.y - slack &&
    box.right <= zone.x + zone.w + slack &&
    box.bottom <= zone.y + zone.h + slack
  );
}

function boxesOverlap(a: NormBox, b: NormRect): boolean {
  return a.left < b.x + b.w && a.right > b.x && a.top < b.y + b.h && a.bottom > b.y;
}

function boxInsideAny(zones: NormRect[], box: NormBox): boolean {
  return zones.some((zone) => rectContainsBox(zone, box));
}

function pointInsideAny(zones: NormRect[], x: number, y: number, slack = EDGE_SLACK): boolean {
  return zones.some(
    (zone) =>
      x >= zone.x - slack &&
      x <= zone.x + zone.w + slack &&
      y >= zone.y - slack &&
      y <= zone.y + zone.h + slack
  );
}

function baseRestsOnSurface(box: NormBox): boolean {
  const cx = (box.left + box.right) / 2;
  return pointInsideAny(surfaceZones(), cx, box.bottom);
}

function overlapsRestricted(box: NormBox): boolean {
  return ROOM_PLACEMENT_ZONES.restricted.some((zone) => boxesOverlap(box, zone));
}

function footprintBox(box: NormBox): NormBox {
  const height = box.bottom - box.top;
  const footH = Math.min(height * 0.22, 0.038);
  return {
    left: box.left + (box.right - box.left) * 0.12,
    right: box.right - (box.right - box.left) * 0.12,
    top: box.bottom - footH,
    bottom: box.bottom,
  };
}

function usesFootprint(item: RoomDecoration): boolean {
  return item.category !== 'rugs' && item.category !== 'wall';
}

function surfaceZones(): NormRect[] {
  return [...ROOM_PLACEMENT_ZONES.bed, ...ROOM_PLACEMENT_ZONES.sill, ...ROOM_PLACEMENT_ZONES.shelf];
}

export function isPlacementValid(
  id: string,
  nx: number,
  ny: number,
  metrics: PlacementMetrics = DEFAULT_PLACEMENT_METRICS
): boolean {
  const item = getDecorationPlacement(id);
  if (!item) return false;

  const box = getDecorationNormBox(id, nx, ny, metrics);
  if (item.category === 'wall') {
    return boxInsideAny(ROOM_PLACEMENT_ZONES.wall, box) && !overlapsRestricted(box);
  }

  const placeBox = usesFootprint(item) ? footprintBox(box) : box;
  if (overlapsRestricted(placeBox)) return false;
  if (boxInsideAny(ROOM_PLACEMENT_ZONES.floor, placeBox)) return true;
  // Thin ledges such as the windowsill and cabinet top only need the item's base to land on them.
  if (usesFootprint(item) && baseRestsOnSurface(placeBox)) return true;
  if (boxInsideAny(surfaceZones(), placeBox)) return true;
  return false;
}

export function findNearestValidPlacement(
  id: string,
  nx: number,
  ny: number,
  metrics: PlacementMetrics = DEFAULT_PLACEMENT_METRICS
): NormPoint | null {
  if (isPlacementValid(id, nx, ny, metrics)) return { x: nx, y: ny };

  let best: NormPoint | null = null;
  let bestDist = SNAP_RADIUS;

  for (let radius = 0.01; radius <= SNAP_RADIUS + 0.0001; radius += 0.01) {
    for (let step = 0; step < 20; step++) {
      const angle = (step / 20) * Math.PI * 2;
      const x = nx + Math.cos(angle) * radius;
      const y = ny + Math.sin(angle) * radius * 0.85;
      if (!isPlacementValid(id, x, y, metrics)) continue;
      const dist = Math.hypot(x - nx, y - ny);
      if (dist <= bestDist) {
        bestDist = dist;
        best = { x, y };
      }
    }
    if (best) return best;
  }

  return best;
}

export function resolveDropPlacement(
  id: string,
  nx: number,
  ny: number,
  metrics: PlacementMetrics = DEFAULT_PLACEMENT_METRICS
): NormPoint | null {
  return findNearestValidPlacement(id, nx, ny, metrics);
}
