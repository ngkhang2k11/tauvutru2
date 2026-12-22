import {
  GRID_COLS,
  GRID_ROWS,
  isCellWalkable,
  isPositionClear,
} from './physics';
import { CELL_SIZE, PLAYER_RADIUS } from './types';

export interface PathPoint {
  x: number;
  y: number;
}

// --- Cached clearance grid for ultra-fast BFS pathfinding ---
// Match exact PLAYER_RADIUS so BFS never routes bots or zombies through slits narrower than their hitbox!
const PATH_CLEAR_RADIUS = PLAYER_RADIUS;
let cachedClearGrid: Uint8Array | null = null;
let sharedVisited: Int32Array | null = null;
let sharedParent: Int32Array | null = null;
let sharedQueue: Int32Array | null = null;
let visitedStamp = 1;
const MAX_PATH_CACHE = 400;
const cachedPaths = new Map<string, PathPoint[]>();

function getClearGrid(): Uint8Array {
  if (!cachedClearGrid) {
    const size = GRID_COLS * GRID_ROWS;
    const grid = new Uint8Array(size);
    for (let row = 0; row < GRID_ROWS; row++) {
      const cy = row * CELL_SIZE + CELL_SIZE / 2;
      const base = row * GRID_COLS;
      for (let col = 0; col < GRID_COLS; col++) {
        if (!isCellWalkable(col, row)) continue;
        const cx = col * CELL_SIZE + CELL_SIZE / 2;
        if (isPositionClear(cx, cy, PATH_CLEAR_RADIUS)) {
          grid[base + col] = 1;
        }
      }
    }
    cachedClearGrid = grid;
  }
  return cachedClearGrid;
}

function nearestClearCell(col: number, row: number, grid: Uint8Array): number {
  const c0 = Math.max(0, Math.min(GRID_COLS - 1, col));
  const r0 = Math.max(0, Math.min(GRID_ROWS - 1, row));
  const idx0 = r0 * GRID_COLS + c0;
  if (grid[idx0] === 1) return idx0;
  for (let rad = 1; rad <= 8; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const nc = c0 + dc;
        const nr = r0 + dr;
        if (nc < 0 || nr < 0 || nc >= GRID_COLS || nr >= GRID_ROWS) continue;
        const idx = nr * GRID_COLS + nc;
        if (grid[idx] === 1) return idx;
      }
    }
  }
  return -1;
}

/**
 * Finds a walkable path avoiding walls and solid furniture using BFS on the
 * exact ship collision grid, then downsamples straight runs into smooth waypoints.
 */
export function findShipPath(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number
): PathPoint[] {
  const grid = getClearGrid();
  const totalCells = GRID_COLS * GRID_ROWS;
  if (!sharedVisited || !sharedParent || !sharedQueue) {
    sharedVisited = new Int32Array(totalCells);
    sharedParent = new Int32Array(totalCells);
    sharedQueue = new Int32Array(totalCells);
  }

  const startIdx = nearestClearCell(
    Math.floor(startX / CELL_SIZE),
    Math.floor(startY / CELL_SIZE),
    grid
  );
  const goalIdx = nearestClearCell(
    Math.floor(goalX / CELL_SIZE),
    Math.floor(goalY / CELL_SIZE),
    grid
  );
  if (startIdx === -1 || goalIdx === -1) return [];
  if (startIdx === goalIdx) return [{ x: goalX, y: goalY }];

  const cacheKey = `${startIdx}:${goalIdx}`;
  const hit = cachedPaths.get(cacheKey);
  if (hit) {
    // Refresh LRU order
    cachedPaths.delete(cacheKey);
    cachedPaths.set(cacheKey, hit);
    const out = hit.map((pt) => ({ x: pt.x, y: pt.y }));
    if (out.length > 0) {
      out[out.length - 1] = { x: goalX, y: goalY };
    }
    return out;
  }

  visitedStamp++;
  if (visitedStamp > 0x70000000) {
    sharedVisited.fill(0);
    visitedStamp = 1;
  }
  const stamp = visitedStamp;
  const visited = sharedVisited;
  const parent = sharedParent;
  const queue = sharedQueue;

  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  visited[startIdx] = stamp;
  parent[startIdx] = -1;

  let found = false;
  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const row = (cur / GRID_COLS) | 0;
    const col = cur - row * GRID_COLS;

    if (col + 1 < GRID_COLS) {
      const n = cur + 1;
      if (grid[n] === 1 && visited[n] !== stamp) {
        visited[n] = stamp;
        parent[n] = cur;
        queue[tail++] = n;
      }
    }
    if (col - 1 >= 0) {
      const n = cur - 1;
      if (grid[n] === 1 && visited[n] !== stamp) {
        visited[n] = stamp;
        parent[n] = cur;
        queue[tail++] = n;
      }
    }
    if (row + 1 < GRID_ROWS) {
      const n = cur + GRID_COLS;
      if (grid[n] === 1 && visited[n] !== stamp) {
        visited[n] = stamp;
        parent[n] = cur;
        queue[tail++] = n;
      }
    }
    if (row - 1 >= 0) {
      const n = cur - GRID_COLS;
      if (grid[n] === 1 && visited[n] !== stamp) {
        visited[n] = stamp;
        parent[n] = cur;
        queue[tail++] = n;
      }
    }
  }

  if (!found) return [];

  const reversed: PathPoint[] = [];
  let cur = goalIdx;
  let prevDirX = 0;
  let prevDirY = 0;
  let stepCounter = 0;

  while (cur !== -1 && cur !== startIdx) {
    const prev = parent[cur];
    const row = (cur / GRID_COLS) | 0;
    const col = cur - row * GRID_COLS;
    const px = col * CELL_SIZE + CELL_SIZE / 2;
    const py = row * CELL_SIZE + CELL_SIZE / 2;

    if (prev !== -1) {
      const prow = (prev / GRID_COLS) | 0;
      const pcol = prev - prow * GRID_COLS;
      const dx = col - pcol;
      const dy = row - prow;
      if (reversed.length === 0 || dx !== prevDirX || dy !== prevDirY || stepCounter >= 5) {
        reversed.push({ x: px, y: py });
        prevDirX = dx;
        prevDirY = dy;
        stepCounter = 0;
      } else {
        stepCounter++;
      }
    } else {
      reversed.push({ x: px, y: py });
    }
    cur = prev;
  }

  reversed.reverse();
  if (cachedPaths.size >= MAX_PATH_CACHE) {
    const oldestKey = cachedPaths.keys().next().value;
    if (oldestKey !== undefined) cachedPaths.delete(oldestKey);
  }
  cachedPaths.set(cacheKey, reversed.map((pt) => ({ x: pt.x, y: pt.y })));
  if (reversed.length > 0) {
    reversed[reversed.length - 1] = { x: goalX, y: goalY };
  }
  return reversed;
}
