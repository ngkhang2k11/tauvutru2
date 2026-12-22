import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GRID_COLS,
  GRID_ROWS,
  clampToWalkable,
  getRoomAtPoint,
  isBlockedByClosedDoor,
  isPositionClear,
  moveWithCollision,
  normalizeRoomCode,
  sanitizeChatText,
  sanitizePlayerName,
} from './physics';
import { ROOM_MISSIONS } from './missions';
import { findShipPath } from './pathfinding';
import { REPAIR_STATIONS } from './repairs';
import { DOORWAYS, PROPS, ROOMS, SPAWN_POINTS } from './shipLayout';
import { CELL_SIZE, PLAYER_RADIUS, type RoomId } from './types';

test('ship contains all 31 requested unique rooms', () => {
  assert.equal(ROOMS.length, 31);
  const ids = new Set(ROOMS.map((r) => r.id));
  assert.equal(ids.size, 31);
  const expectedIds = [
    'dining',
    'lounge',
    'dorm',
    'medbay',
    'restroom',
    'helm',
    'turret',
    'aux_engine_1',
    'aux_engine_2',
    'aux_engine_3',
    'main_engine',
    'shields',
    'zen_oxygen',
    'electrical',
    'armory',
    'map_room',
    'bio_lab',
    'cargo_bay',
    'hydroponics',
    'gym',
    'comms',
    'asteroid_collector',
    'supply_dock',
    'ore_refinery',
    'observatory',
    'sleep_bay',
    'robotics_bay',
    'navigation_archive',
    'water_plant',
    'shuttle_bay',
    'career_hall',
  ];
  for (const id of expectedIds) {
    assert.equal(ids.has(id as never), true, `Missing room ${id}`);
  }
});

test('lounge has exactly 4 doorways and every other room has exactly 1 doorway', () => {
  const counts = new Map<string, number>();
  for (const r of ROOMS) counts.set(r.id, 0);
  for (const d of DOORWAYS) {
    counts.set(d.roomId, (counts.get(d.roomId) ?? 0) + 1);
  }
  for (const r of ROOMS) {
    const expected = r.id === 'lounge' ? 4 : 1;
    assert.equal(
      counts.get(r.id),
      expected,
      `Room ${r.id} (${r.name}) has ${counts.get(r.id)} doors, expected ${expected}`
    );
  }
  assert.equal(DOORWAYS.length, 34);
});

test('all 4 doorways of lounge are clear and walkable at their centers', () => {
  const loungeDoors = DOORWAYS.filter((d) => d.roomId === 'lounge');
  assert.equal(loungeDoors.length, 4);
  for (const d of loungeDoors) {
    const cx = d.x + d.w / 2;
    const cy = d.y + d.h / 2;
    assert.equal(isPositionClear(cx, cy, PLAYER_RADIUS), true, `Lounge door ${d.id} center (${cx},${cy}) is blocked`);
  }
});

test('no rooms overlap each other', () => {
  for (let i = 0; i < ROOMS.length; i++) {
    for (let j = i + 1; j < ROOMS.length; j++) {
      const a = ROOMS[i];
      const b = ROOMS[j];
      const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      assert.equal(overlap, false, `Rooms ${a.id} and ${b.id} overlap`);
    }
  }
});

test('all 16 spawn points are clear and walkable', () => {
  assert.equal(SPAWN_POINTS.length, 16);
  for (let i = 0; i < SPAWN_POINTS.length; i++) {
    const sp = SPAWN_POINTS[i];
    assert.equal(isPositionClear(sp.x, sp.y, PLAYER_RADIUS), true, `Spawn ${i} (${sp.x},${sp.y}) is blocked`);
  }
});

test('every room waypoint is clear and detects its own room', () => {
  for (const r of ROOMS) {
    assert.equal(
      isPositionClear(r.waypointX, r.waypointY, PLAYER_RADIUS),
      true,
      `Waypoint for ${r.id} (${r.waypointX},${r.waypointY}) is blocked`
    );
    assert.equal(getRoomAtPoint(r.waypointX, r.waypointY), r.id, `Waypoint for ${r.id} not inside room bounds`);
  }
});

test('all 24 rooms are reachable by walking (BFS) from spawn point 0', () => {
  const start = SPAWN_POINTS[0];
  const sc = Math.floor(start.x / CELL_SIZE);
  const sr = Math.floor(start.y / CELL_SIZE);
  const visited = new Uint8Array(GRID_COLS * GRID_ROWS);
  const queue: number[] = [sr * GRID_COLS + sc];
  visited[sr * GRID_COLS + sc] = 1;

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const c = idx % GRID_COLS;
    const r = Math.floor(idx / GRID_COLS);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dc, dr] of dirs) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= GRID_COLS || nr >= GRID_ROWS) continue;
      const nidx = nr * GRID_COLS + nc;
      if (visited[nidx]) continue;
      const wx = nc * CELL_SIZE + CELL_SIZE / 2;
      const wy = nr * CELL_SIZE + CELL_SIZE / 2;
      if (isPositionClear(wx, wy, PLAYER_RADIUS)) {
        visited[nidx] = 1;
        queue.push(nidx);
      }
    }
  }

  for (const rm of ROOMS) {
    const wc = Math.floor(rm.waypointX / CELL_SIZE);
    const wr = Math.floor(rm.waypointY / CELL_SIZE);
    assert.equal(
      visited[wr * GRID_COLS + wc] === 1,
      true,
      `Room ${rm.id} (${rm.name}) is NOT reachable from spawn!`
    );
  }
});

test('collision prevents walking into void or outside ship', () => {
  const start = SPAWN_POINTS[0];
  const moved = moveWithCollision(start.x, start.y, 0, -5000, PLAYER_RADIUS);
  assert.equal(isPositionClear(moved.x, moved.y, PLAYER_RADIUS), true);
  assert.ok(moved.y > 100);
});

test('clampToWalkable recovers invalid coordinates', () => {
  const clamped = clampToWalkable(-500, NaN);
  assert.equal(isPositionClear(clamped.x, clamped.y, PLAYER_RADIUS), true);
  const clampedVoid = clampToWalkable(100, 100);
  assert.equal(isPositionClear(clampedVoid.x, clampedVoid.y, PLAYER_RADIUS), true);
});

test('sanitizers clean names, chat text, and room codes', () => {
  assert.equal(sanitizePlayerName('  <An>  '), 'An');
  assert.equal(sanitizePlayerName('   '), 'Phi hành gia');
  assert.equal(sanitizeChatText('Xin chào\x00 thế giới!'), 'Xin chào thế giới!');
  assert.equal(normalizeRoomCode('ab-12!cdef'), 'AB12CD');
});

test('closed room doors block doorway passage while open doors remain clear', () => {
  const medDoor = DOORWAYS.find((d) => d.roomId === 'medbay')!;
  const cx = medDoor.x + medDoor.w / 2;
  const cy = medDoor.y + medDoor.h / 2;
  const closed = new Set<RoomId>(['medbay']);

  assert.equal(isBlockedByClosedDoor(cx, cy, PLAYER_RADIUS, closed), true);
  assert.equal(isPositionClear(cx, cy, PLAYER_RADIUS, closed), false);
  assert.equal(isPositionClear(cx, cy, PLAYER_RADIUS, null), true);
});

test('all rooms have no narrow prop gaps and every mission & repair station is reachable at exact PLAYER_RADIUS', () => {
  const lounge = ROOMS.find((r) => r.id === 'lounge')!;
  for (const rm of ROOMS) {
    const rps = PROPS.filter(
      (p) => p.solid && p.x + p.w > rm.x && p.x < rm.x + rm.w && p.y + p.h > rm.y && p.y < rm.y + rm.h
    );
    for (let i = 0; i < rps.length; i++) {
      for (let j = i + 1; j < rps.length; j++) {
        const a = rps[i];
        const b = rps[j];
        const gx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
        const gy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
        const gap = Math.hypot(gx, gy);
        if (gap > 0) {
          assert.ok(
            gap >= PLAYER_RADIUS * 2 + 4,
            `Narrow gap (${gap.toFixed(1)}px) between ${a.id} and ${b.id} in ${rm.id}`
          );
        }
      }
    }
  }

  for (const m of ROOM_MISSIONS) {
    assert.equal(isPositionClear(m.x, m.y, PLAYER_RADIUS), true, `Mission ${m.id} blocked`);
    const path = findShipPath(lounge.waypointX, lounge.waypointY, m.x, m.y);
    assert.ok(path.length > 0, `Mission ${m.id} unreachable from lounge`);
  }

  for (const s of REPAIR_STATIONS) {
    assert.equal(isPositionClear(s.x, s.y, PLAYER_RADIUS), true, `Repair ${s.id} blocked`);
    const path = findShipPath(lounge.waypointX, lounge.waypointY, s.x, s.y);
    assert.ok(path.length > 0, `Repair ${s.id} unreachable from lounge`);
  }
});
