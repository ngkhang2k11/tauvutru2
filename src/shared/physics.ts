import { CORRIDORS, DOORWAYS, PROPS, ROOMS, SPAWN_POINTS } from './shipLayout';
import {
  CELL_SIZE,
  PLAYER_RADIUS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type Rect,
  type RoomId,
} from './types';

export const GRID_COLS = Math.ceil(WORLD_WIDTH / CELL_SIZE);
export const GRID_ROWS = Math.ceil(WORLD_HEIGHT / CELL_SIZE);

const WALKABLE_RECTS: Rect[] = [
  ...ROOMS.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h })),
  ...CORRIDORS.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h })),
  ...DOORWAYS.map((d) => ({ x: d.x, y: d.y, w: d.w, h: d.h })),
];

let cachedGrid: Uint8Array | null = null;

function buildWalkableGrid(): Uint8Array {
  const grid = new Uint8Array(GRID_COLS * GRID_ROWS);
  // 1. Mark union of rooms, corridors, and doorways as walkable
  for (const r of WALKABLE_RECTS) {
    const minC = Math.max(0, Math.floor(r.x / CELL_SIZE));
    const maxC = Math.min(GRID_COLS - 1, Math.floor((r.x + r.w - 1) / CELL_SIZE));
    const minR = Math.max(0, Math.floor(r.y / CELL_SIZE));
    const maxR = Math.min(GRID_ROWS - 1, Math.floor((r.y + r.h - 1) / CELL_SIZE));
    for (let row = minR; row <= maxR; row++) {
      const base = row * GRID_COLS;
      for (let col = minC; col <= maxC; col++) {
        grid[base + col] = 1;
      }
    }
  }
  return grid;
}

export function getWalkableGrid(): Uint8Array {
  if (!cachedGrid) {
    cachedGrid = buildWalkableGrid();
  }
  return cachedGrid;
}

export function isCellWalkable(col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= GRID_COLS || row >= GRID_ROWS) return false;
  return getWalkableGrid()[row * GRID_COLS + col] === 1;
}

/**
 * Returns true if a circle at (x, y) overlaps any doorway belonging to a closed room.
 */
export function isBlockedByClosedDoor(
  x: number,
  y: number,
  radius: number,
  closedRooms?: ReadonlySet<RoomId> | null
): boolean {
  if (!closedRooms || closedRooms.size === 0) return false;
  for (const d of DOORWAYS) {
    if (!closedRooms.has(d.roomId)) continue;
    const closestX = Math.max(d.x, Math.min(x, d.x + d.w));
    const closestY = Math.max(d.y, Math.min(y, d.y + d.h));
    const dx = x - closestX;
    const dy = y - closestY;
    if (dx * dx + dy * dy < radius * radius) {
      return true;
    }
  }
  return false;
}

export const BOARDING_BRIDGE = {
  /** Walkable X bounds along the steel boarding bridge spanning space north of east_spine */
  minX: Math.round(5018 * 1.18),
  maxX: Math.round(5132 * 1.18),
  /** Far end (other ship's hatch) to near overlap inside top of east_spine */
  minY: Math.round(128 * 1.18) - Math.round(260 * 1.18) + Math.round(18 * 1.18),
  maxY: Math.round(260 * 1.18),
  /** Center X of the bridge */
  centerX: Math.round(5075 * 1.18),
  /** Crossing threshold near the far end where player steps onto the docked ship */
  crossY: Math.round(128 * 1.18) - Math.round(260 * 1.18) + Math.round(42 * 1.18),
  /** Landing position just inside the far airlock door after crossing */
  landingY: Math.round(128 * 1.18) - Math.round(260 * 1.18) + Math.round(88 * 1.18),
} as const;

export function isPointOnBoardingBridge(x: number, y: number, margin = 0): boolean {
  return (
    x >= BOARDING_BRIDGE.minX + margin &&
    x <= BOARDING_BRIDGE.maxX - margin &&
    y >= BOARDING_BRIDGE.minY + margin &&
    y <= BOARDING_BRIDGE.maxY
  );
}

/**
 * Returns true if a projectile at (x, y) is in open walkable ship space (or open boarding bridge),
 * stopping cleanly at ship walls and sealed hull boundaries.
 */
export function isProjectileWalkable(x: number, y: number, allowBoardingBridge = false): boolean {
  if (allowBoardingBridge && isPointOnBoardingBridge(x, y, 0)) {
    return true;
  }
  const col = Math.floor(x / CELL_SIZE);
  const row = Math.floor(y / CELL_SIZE);
  return isCellWalkable(col, row);
}

/**
 * Returns true if the straight line segment from (x1, y1) to (x2, y2) does not cross any ship wall.
 */
export function hasWallFreeLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  allowBoardingBridge = false
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist <= 1) return true;
  const step = 12;
  const count = Math.ceil(dist / step);
  for (let i = 1; i < count; i++) {
    const t = i / count;
    if (!isProjectileWalkable(x1 + dx * t, y1 + dy * t, allowBoardingBridge)) {
      return false;
    }
  }
  return true;
}

/**
 * Returns true if a circle of `radius` centered at (x, y) lies entirely
 * inside the walkable union of rooms, corridors, and doorways (or the open boarding bridge),
 * AND does not collide with any solid prop or closed door.
 */
export function isPositionClear(
  x: number,
  y: number,
  radius = PLAYER_RADIUS,
  closedRooms?: ReadonlySet<RoomId> | null,
  allowBoardingBridge = false
): boolean {
  if (allowBoardingBridge && isPointOnBoardingBridge(x, y, Math.min(radius * 0.7, 14))) {
    return true;
  }
  if (x < radius || y < radius || x > WORLD_WIDTH - radius || y > WORLD_HEIGHT - radius) {
    return false;
  }

  // Sample 8 perimeter points + center against the walkability grid
  const samples = [
    [0, 0],
    [radius, 0],
    [-radius, 0],
    [0, radius],
    [0, -radius],
    [radius * 0.72, radius * 0.72],
    [-radius * 0.72, radius * 0.72],
    [radius * 0.72, -radius * 0.72],
    [-radius * 0.72, -radius * 0.72],
  ];
  for (const [dx, dy] of samples) {
    const sx = x + dx;
    const sy = y + dy;
    if (allowBoardingBridge && isPointOnBoardingBridge(sx, sy, 0)) continue;
    const col = Math.floor(sx / CELL_SIZE);
    const row = Math.floor(sy / CELL_SIZE);
    if (!isCellWalkable(col, row)) return false;
  }

  // Closed door check (only applied when actor is alive / not ghost)
  if (isBlockedByClosedDoor(x, y, radius, closedRooms)) {
    return false;
  }

  // Circle vs solid props AABB check
  for (const p of PROPS) {
    if (!p.solid) continue;
    const closestX = Math.max(p.x, Math.min(x, p.x + p.w));
    const closestY = Math.max(p.y, Math.min(y, p.y + p.h));
    const dx = x - closestX;
    const dy = y - closestY;
    if (dx * dx + dy * dy < radius * radius) {
      return false;
    }
  }

  return true;
}

/**
 * Resolves movement with smooth wall sliding (separate X and Y checks + micro-substeps).
 */
export function moveWithCollision(
  x: number,
  y: number,
  dx: number,
  dy: number,
  radius = PLAYER_RADIUS,
  closedRooms?: ReadonlySet<RoomId> | null,
  allowBoardingBridge = false
): { x: number; y: number } {
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return { x, y };

  const maxStep = 8;
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const stepX = dx / steps;
  const stepY = dy / steps;

  let curX = x;
  let curY = y;

  for (let i = 0; i < steps; i++) {
    const tryX = curX + stepX;
    if (isPositionClear(tryX, curY, radius, closedRooms, allowBoardingBridge)) {
      curX = tryX;
    }
    const tryY = curY + stepY;
    if (isPositionClear(curX, tryY, radius, closedRooms, allowBoardingBridge)) {
      curY = tryY;
    }
  }

  return { x: curX, y: curY };
}

/**
 * Clamps arbitrary incoming coordinates (e.g. from network) into valid ship space.
 */
export function clampToWalkable(
  x: number,
  y: number,
  fallbackX = SPAWN_POINTS[0].x,
  fallbackY = SPAWN_POINTS[0].y,
  allowBoardingBridge = false
): { x: number; y: number } {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { x: fallbackX, y: fallbackY };
  }
  if (allowBoardingBridge && isPointOnBoardingBridge(x, y, Math.min(PLAYER_RADIUS * 0.7, 14))) {
    return { x, y };
  }
  const cx = Math.max(PLAYER_RADIUS, Math.min(WORLD_WIDTH - PLAYER_RADIUS, x));
  const cy = Math.max(PLAYER_RADIUS, Math.min(WORLD_HEIGHT - PLAYER_RADIUS, y));
  if (isPositionClear(cx, cy, PLAYER_RADIUS, null, allowBoardingBridge)) {
    return { x: cx, y: cy };
  }
  // Search small radial ring for nearest clear spot
  for (let r = 20; r <= 120; r += 20) {
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      const tx = cx + Math.cos(ang) * r;
      const ty = cy + Math.sin(ang) * r;
      if (isPositionClear(tx, ty, PLAYER_RADIUS, null, allowBoardingBridge)) {
        return { x: tx, y: ty };
      }
    }
  }
  return { x: fallbackX, y: fallbackY };
}

/**
 * Returns which of the 21 rooms contains point (x, y), or null if in a corridor.
 */
export function getRoomAtPoint(x: number, y: number): RoomId | null {
  for (const r of ROOMS) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return r.id;
    }
  }
  return null;
}

export function getLocationLabel(x: number, y: number): string {
  const rid = getRoomAtPoint(x, y);
  if (rid) {
    const r = ROOMS.find((rm) => rm.id === rid);
    if (r) return r.name;
  }
  for (const c of CORRIDORS) {
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
      return c.label ?? 'Hành lang';
    }
  }
  return 'Hành lang nối';
}

export function sanitizePlayerName(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Phi hành gia';
}

export function sanitizeChatText(raw: string): string {
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 140);
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}
