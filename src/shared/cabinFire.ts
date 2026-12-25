import { getRoomById, ROOMS } from './shipLayout';
import type { CabinFireEntry, PlayerState, RoomId, ShipHazardState } from './types';

export const MAX_ACTIVE_FIRES = 6;
export const FIRE_SPREAD_INTERVAL_MS = 28_000;
export const FIRE_EXTINGUISH_RANGE = 165;
export const FIRE_VENT_OXYGEN_COST = 8;

const ADJACENT_FIRE_ROOMS: Partial<Record<RoomId, RoomId[]>> = {
  main_engine: ['electrical', 'aux_engine_1', 'aux_engine_2'],
  electrical: ['main_engine', 'medbay', 'lounge', 'cargo_bay'],
  aux_engine_1: ['main_engine', 'aux_engine_2', 'ore_refinery'],
  aux_engine_2: ['main_engine', 'aux_engine_1', 'aux_engine_3'],
  aux_engine_3: ['aux_engine_2', 'robotics_bay'],
  ore_refinery: ['aux_engine_1', 'asteroid_collector', 'cargo_bay'],
  cargo_bay: ['supply_dock', 'ore_refinery', 'electrical'],
  supply_dock: ['cargo_bay', 'dining'],
  dining: ['lounge', 'supply_dock', 'hydroponics'],
  lounge: ['dining', 'electrical', 'helm', 'comms'],
  helm: ['lounge', 'navigation_archive', 'shields'],
  shields: ['helm', 'turret', 'armory'],
  turret: ['shields', 'armory', 'observatory'],
  armory: ['shields', 'turret', 'bio_lab'],
  medbay: ['electrical', 'bio_lab', 'dorm'],
  bio_lab: ['medbay', 'armory', 'water_plant'],
  hydroponics: ['dining', 'zen_oxygen', 'water_plant'],
  zen_oxygen: ['hydroponics', 'sleep_bay'],
  dorm: ['medbay', 'sleep_bay', 'gym'],
  sleep_bay: ['dorm', 'zen_oxygen'],
};

const FIRE_ROOMS_POOL: RoomId[] = [
  'main_engine',
  'electrical',
  'ore_refinery',
  'dining',
  'cargo_bay',
  'aux_engine_1',
  'aux_engine_2',
  'armory',
  'robotics_bay',
];

export function spawnCabinFire(
  hazards: ShipHazardState,
  now: number,
  preferredRoomId?: RoomId,
  rng: () => number = Math.random
): CabinFireEntry | null {
  const fires = hazards.fires ? [...hazards.fires] : [];
  if (fires.length >= MAX_ACTIVE_FIRES) return null;

  const occupied = new Set(fires.map((f) => f.roomId));
  let chosen: RoomId | undefined =
    preferredRoomId && !occupied.has(preferredRoomId) ? preferredRoomId : undefined;
  if (!chosen) {
    const candidates = FIRE_ROOMS_POOL.filter((r) => !occupied.has(r));
    if (candidates.length === 0) {
      const fallback = ROOMS.filter((r) => !occupied.has(r.id));
      if (fallback.length === 0) return null;
      chosen = fallback[Math.floor(rng() * fallback.length)].id;
    } else {
      chosen = candidates[Math.floor(rng() * candidates.length)];
    }
  }

  const room = getRoomById(chosen);
  if (!room) return null;
  const jitterX = Math.round((rng() - 0.5) * 90);
  const jitterY = Math.round((rng() - 0.5) * 70);
  const fire: CabinFireEntry = {
    id: `fire_${chosen}_${now}_${Math.floor(rng() * 999)}`,
    roomId: chosen,
    x: room.waypointX + jitterX,
    y: room.waypointY + jitterY,
    intensity: 1,
    startedAt: now,
    nextSpreadAt: now + FIRE_SPREAD_INTERVAL_MS,
  };
  fires.push(fire);
  hazards.fires = fires;
  return fire;
}

export function extinguishCabinFire(
  hazards: ShipHazardState,
  opts: { fireId?: string; roomId?: RoomId; playerX?: number; playerY?: number; maxRange?: number }
): CabinFireEntry | null {
  const fires = hazards.fires ?? [];
  if (fires.length === 0) return null;
  const maxRange = opts.maxRange ?? FIRE_EXTINGUISH_RANGE;
  let targetIdx = -1;
  if (opts.fireId) {
    targetIdx = fires.findIndex((f) => f.id === opts.fireId);
  }
  if (targetIdx < 0 && opts.roomId) {
    targetIdx = fires.findIndex((f) => f.roomId === opts.roomId);
  }
  if (targetIdx < 0 && typeof opts.playerX === 'number' && typeof opts.playerY === 'number') {
    let bestD = maxRange;
    for (let i = 0; i < fires.length; i++) {
      const d = Math.hypot(fires[i].x - opts.playerX, fires[i].y - opts.playerY);
      if (d <= bestD) {
        bestD = d;
        targetIdx = i;
      }
    }
  }
  if (targetIdx < 0) return null;
  const [removed] = fires.splice(targetIdx, 1);
  hazards.fires = [...fires];
  return removed;
}

export function ventRoomToSuppressFire(
  hazards: ShipHazardState,
  roomId: RoomId
): { ok: boolean; clearedCount: number; oxygenCost: number; reason?: string } {
  const fires = hazards.fires ?? [];
  const inRoom = fires.filter((f) => f.roomId === roomId);
  if (inRoom.length === 0) {
    return { ok: false, clearedCount: 0, oxygenCost: 0, reason: 'Phòng này không có cháy.' };
  }
  if (hazards.oxygenLevel < FIRE_VENT_OXYGEN_COST + 10) {
    return { ok: false, clearedCount: 0, oxygenCost: 0, reason: 'Ô xi quá thấp để xả khí dập lửa!' };
  }
  hazards.fires = fires.filter((f) => f.roomId !== roomId);
  hazards.oxygenLevel = Math.max(0, Math.round((hazards.oxygenLevel - FIRE_VENT_OXYGEN_COST) * 10) / 10);
  return { ok: true, clearedCount: inRoom.length, oxygenCost: FIRE_VENT_OXYGEN_COST };
}

export function tickCabinFires(
  hazards: ShipHazardState,
  players: Iterable<PlayerState>,
  now: number,
  dtSec: number,
  rng: () => number = Math.random
): { spreadFires: CabinFireEntry[]; burnedPlayerIds: string[]; o2Drained: number } {
  const spreadFires: CabinFireEntry[] = [];
  const burnedPlayerIds: string[] = [];
  const fires = hazards.fires;
  if (!fires || fires.length === 0) {
    return { spreadFires, burnedPlayerIds, o2Drained: 0 };
  }

  // Drain oxygen gently based on total fire intensity
  const totalIntensity = fires.reduce((sum, f) => sum + f.intensity, 0);
  const o2Drained = Math.min(hazards.oxygenLevel, totalIntensity * 0.22 * dtSec);
  hazards.oxygenLevel = Math.max(0, Math.round((hazards.oxygenLevel - o2Drained) * 10) / 10);

  // Escalate & spread fires to adjacent rooms if left unchecked
  const occupiedRooms = new Set(fires.map((f) => f.roomId));
  const currentList = [...fires];
  for (const fire of currentList) {
    if (now < fire.nextSpreadAt) continue;
    fire.nextSpreadAt = now + FIRE_SPREAD_INTERVAL_MS;
    if (fire.intensity < 3) {
      fire.intensity += 1;
    } else if (fires.length < MAX_ACTIVE_FIRES) {
      const neighbors = (ADJACENT_FIRE_ROOMS[fire.roomId] ?? []).filter((r) => !occupiedRooms.has(r));
      if (neighbors.length > 0) {
        const nextRoomId = neighbors[Math.floor(rng() * neighbors.length)];
        const spawned = spawnCabinFire(hazards, now, nextRoomId, rng);
        if (spawned) {
          occupiedRooms.add(nextRoomId);
          spreadFires.push(spawned);
        }
      }
    }
  }

  // Burn players standing directly on top of flames
  for (const p of players) {
    if (p.isDead || p.isDowned || p.shipId === 'enemy') continue;
    const hit = fires.some((f) => Math.hypot(p.x - f.x, p.y - f.y) <= 58 + f.intensity * 10);
    if (hit && p.vitals) {
      p.vitals.hp = Math.max(0, Math.round((p.vitals.hp - 4.5 * dtSec) * 10) / 10);
      burnedPlayerIds.push(p.id);
    }
  }

  return { spreadFires, burnedPlayerIds, o2Drained };
}
