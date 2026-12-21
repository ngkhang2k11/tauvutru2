import { getRoomAtPoint, isPositionClear, moveWithCollision } from './physics';
import { ROOMS } from './shipLayout';
import type {
  IncomingAsteroid,
  OutbreakState,
  PlayerState,
  PlayerVitals,
  RoomId,
  RoomMissionType,
  ShipHazardState,
  ShipResources,
  VirusNest,
  ZombieState,
} from './types';

export const HITS_PER_SHIELD_LAYER = 2;
export const MAX_SHIELD_LAYERS = 3;
export const INITIAL_SHIELD_LAYERS = 0; // Start with 0 — must refine crystals from asteroid ore first
export const ASTEROID_INTERVAL_SEC = 28;
export const ASTEROID_TRAVEL_SEC = 18;
export const INITIAL_ASTEROID_DELAY_MS = 55000; // Give players & AI time to gather & refine materials
export const SUPPLY_SHIP_COOLDOWN_MS = 20000;
export const MAX_RESOURCE_STACK = 99;

// --- Virus Outbreak & Survival Vitals constants ---
export const OUTBREAK_CHANCE_ON_IMPACT = 0.65; // 65% chance when an unshielded asteroid hits hull
export const MAX_ACTIVE_NESTS = 3;
export const MAX_ACTIVE_ZOMBIES = 8;
export const NEST_MAX_HP = 3;
export const NEST_FIRST_ZOMBIE_DELAY_MS = 5000;
export const NEST_SPAWN_INTERVAL_MS = 14000;
export const ZOMBIE_RADIUS = 17;
export const ZOMBIE_SPEED = 112;
export const ZOMBIE_ATTACK_RANGE = 44;
export const ZOMBIE_ATTACK_DAMAGE = 12;
export const ZOMBIE_ATTACK_COOLDOWN_MS = 1400;
export const SPRAY_RANGE = 125;
export const MAX_ANTIVIRUS_CHARGES = 6;
export const INITIAL_ANTIVIRUS_CHARGES = 0;
export const MEDBAY_RESPAWN_POINT = { x: 1470, y: 2430 };

export function createInitialResources(): ShipResources {
  return {
    rawOre: 0,
    crystals: 0,
    engineOil: 0,
    supplyCrates: 0,
    rations: 0,
    medkits: 0,
  };
}

export function createInitialVitals(): PlayerVitals {
  return {
    hp: 100,
    hunger: 92,
    stamina: 100,
    antivirusCharges: INITIAL_ANTIVIRUS_CHARGES,
  };
}

export function createInitialOutbreak(): OutbreakState {
  return {
    active: false,
    nests: [],
    zombies: [],
    eradicatedNests: 0,
    zombiesDefeated: 0,
  };
}

export function createInitialHazards(now: number): ShipHazardState {
  return {
    shieldLayers: INITIAL_SHIELD_LAYERS,
    maxShieldLayers: MAX_SHIELD_LAYERS,
    shieldHitsLeft: INITIAL_SHIELD_LAYERS * HITS_PER_SHIELD_LAYER,
    hitsPerLayer: HITS_PER_SHIELD_LAYER,
    blockedCount: 0,
    impactCount: 0,
    defeatedCount: 0,
    asteroids: [],
    nextAsteroidAt: now + INITIAL_ASTEROID_DELAY_MS,
    crewScore: 0,
    oxygenLevel: 92,
    ammoCount: 0,
    resources: createInitialResources(),
    supplyShipReadyAt: now,
    missionCooldowns: {},
    outbreak: createInitialOutbreak(),
  };
}

/** Ensures resources object always exists even when upgrading older snapshots. */
export function getShipResources(state: ShipHazardState): ShipResources {
  return state.resources ?? createInitialResources();
}

/**
 * Checks whether the ship has the required gathered/refined materials (or supply ship readiness)
 * to execute a mission. Returns clear Vietnamese guidance telling players where to get missing items.
 */
export function checkMissionResourceCost(
  state: ShipHazardState,
  missionType: RoomMissionType,
  now: number
): { ok: boolean; reason?: string; costLabel?: string } {
  const res = getShipResources(state);
  switch (missionType) {
    case 'receive_supply':
      if (now < (state.supplyShipReadyAt ?? 0)) {
        const waitSec = Math.ceil((state.supplyShipReadyAt - now) / 1000);
        return {
          ok: false,
          reason: `Tàu tiếp tế kế tiếp sẽ tới sau ${waitSec} giây.`,
          costLabel: `Đợi ${waitSec}s`,
        };
      }
      return { ok: true };
    case 'refine_ore':
      if (res.rawOre < 1) {
        return {
          ok: false,
          reason: 'Thiếu Quặng thô! Hãy tới Phòng thu thập thiên thạch khoan quặng trước.',
          costLabel: 'Cần 1 Quặng thô',
        };
      }
      return { ok: true, costLabel: 'Cần 1 Quặng thô' };
    case 'recharge_shield':
      if (res.crystals < 1) {
        return {
          ok: false,
          reason: 'Thiếu Tinh thể! Hãy thu thập thiên thạch rồi điều chế tại Phòng điều chế.',
          costLabel: 'Cần 1 Tinh thể',
        };
      }
      return { ok: true, costLabel: 'Cần 1 Tinh thể' };
    case 'craft_antivirus':
      if (res.crystals < 1) {
        return {
          ok: false,
          reason: 'Thiếu Tinh thể! Hãy thu thập thiên thạch rồi điều chế tại Phòng điều chế.',
          costLabel: 'Cần 1 Tinh thể',
        };
      }
      return { ok: true, costLabel: 'Cần 1 Tinh thể' };
    case 'reactor_boost':
    case 'turbine_tune':
      if (res.engineOil < 1) {
        return {
          ok: false,
          reason: 'Thiếu Dầu động cơ! Hãy điều chế quặng thiên thạch tại Phòng điều chế.',
          costLabel: 'Cần 1 Dầu động cơ',
        };
      }
      return { ok: true, costLabel: 'Cần 1 Dầu động cơ' };
    case 'ammo_reload':
      if (res.supplyCrates < 1 && res.rawOre < 1) {
        return {
          ok: false,
          reason: 'Thiếu Kiện tiếp tế hoặc Quặng thô! Hãy nhận hàng tiếp tế hoặc khoan thiên thạch.',
          costLabel: 'Cần 1 Tiếp tế / Quặng',
        };
      }
      return { ok: true, costLabel: 'Cần 1 Tiếp tế / Quặng' };
    case 'sort_cargo':
      if (res.supplyCrates < 1) {
        return {
          ok: false,
          reason: 'Chưa có Kiện tiếp tế! Hãy tới Phòng nhận hàng tàu tiếp tế để nhận hàng trước.',
          costLabel: 'Cần 1 Kiện tiếp tế',
        };
      }
      return { ok: true, costLabel: 'Cần 1 Kiện tiếp tế' };
    case 'cook':
      if (res.rations < 1) {
        return {
          ok: false,
          reason: 'Thiếu Lương thực! Hãy nhận tại Phòng tiếp tế hoặc thu hoạch Nhà kính.',
          costLabel: 'Cần 1 Lương thực',
        };
      }
      return { ok: true, costLabel: 'Cần 1 Lương thực' };
    case 'heal':
      if (res.medkits < 1) {
        return {
          ok: false,
          reason: 'Thiếu Bộ y tế! Hãy nhận hàng tại Phòng nhận hàng tàu tiếp tế trước.',
          costLabel: 'Cần 1 Bộ y tế',
        };
      }
      return { ok: true, costLabel: 'Cần 1 Bộ y tế' };
    case 'shoot_asteroids':
      if (state.ammoCount < 1) {
        return {
          ok: false,
          reason: 'Hết Đạn phòng thủ! Hãy điều chế quặng hoặc nạp đạn từ Tiếp tế/Quặng tại Phòng vũ khí.',
          costLabel: 'Cần 1 Đạn',
        };
      }
      return { ok: true, costLabel: 'Cần 1 Đạn' };
    default:
      return { ok: true };
  }
}

/**
 * Applies material consumption/production to ShipHazardState for a completed mission.
 * Assumes checkMissionResourceCost(state, missionType, now).ok is true.
 */
export function applyMissionResourceDelta(
  state: ShipHazardState,
  missionType: RoomMissionType,
  now: number
): ShipHazardState {
  const clampR = (v: number) => Math.max(0, Math.min(MAX_RESOURCE_STACK, v));
  const res: ShipResources = { ...getShipResources(state) };
  let ammoCount = state.ammoCount;
  let supplyShipReadyAt = state.supplyShipReadyAt ?? now;

  switch (missionType) {
    case 'collect_asteroid':
      res.rawOre = clampR(res.rawOre + 3);
      break;
    case 'refine_ore':
      res.rawOre = clampR(res.rawOre - 1);
      res.crystals = clampR(res.crystals + 2);
      res.engineOil = clampR(res.engineOil + 2);
      ammoCount = clampR(ammoCount + 6);
      break;
    case 'receive_supply':
      res.supplyCrates = clampR(res.supplyCrates + 2);
      res.rations = clampR(res.rations + 2);
      res.medkits = clampR(res.medkits + 2);
      supplyShipReadyAt = now + SUPPLY_SHIP_COOLDOWN_MS;
      break;
    case 'hydro_harvest':
      res.rations = clampR(res.rations + 1);
      break;
    case 'recharge_shield':
    case 'craft_antivirus':
      res.crystals = clampR(res.crystals - 1);
      break;
    case 'reactor_boost':
    case 'turbine_tune':
      res.engineOil = clampR(res.engineOil - 1);
      break;
    case 'ammo_reload':
      if (res.supplyCrates >= 1) {
        res.supplyCrates = clampR(res.supplyCrates - 1);
      } else {
        res.rawOre = clampR(res.rawOre - 1);
      }
      ammoCount = clampR(ammoCount + 12);
      break;
    case 'sort_cargo':
      res.supplyCrates = clampR(res.supplyCrates - 1);
      res.rations = clampR(res.rations + 1);
      res.medkits = clampR(res.medkits + 1);
      ammoCount = clampR(ammoCount + 8);
      break;
    case 'cook':
      res.rations = clampR(res.rations - 1);
      break;
    case 'heal':
      res.medkits = clampR(res.medkits - 1);
      break;
    case 'shoot_asteroids':
      ammoCount = clampR(ammoCount - 1);
      break;
    default:
      break;
  }

  return {
    ...state,
    ammoCount,
    resources: res,
    supplyShipReadyAt,
  };
}

/** Derive active shield layer count from exact hit points remaining (ceil(hits / 2)). */
export function computeShieldLayers(hitsLeft: number, hitsPerLayer = HITS_PER_SHIELD_LAYER): number {
  if (hitsLeft <= 0) return 0;
  return Math.ceil(hitsLeft / hitsPerLayer);
}

/** Add +1 full shield layer (= +2 asteroid blocks), capped at maxShieldLayers * hitsPerLayer. */
export function rechargeShieldLayer(state: ShipHazardState): ShipHazardState {
  const maxHits = state.maxShieldLayers * state.hitsPerLayer;
  const nextHits = Math.min(maxHits, state.shieldHitsLeft + state.hitsPerLayer);
  return {
    ...state,
    shieldHitsLeft: nextHits,
    shieldLayers: computeShieldLayers(nextHits, state.hitsPerLayer),
  };
}

export function spawnIncomingAsteroid(
  state: ShipHazardState,
  now: number,
  rng: () => number = Math.random
): { state: ShipHazardState; asteroid: IncomingAsteroid } {
  const sizes: IncomingAsteroid['size'][] = ['small', 'medium', 'large'];
  const size = sizes[Math.floor(rng() * sizes.length)];
  const code = Math.floor(100 + rng() * 899);
  const asteroid: IncomingAsteroid = {
    id: `ast_${now}_${code}`,
    label: `Thiên thạch #${code}`,
    size,
    lane: Number(((rng() - 0.5) * 1.6).toFixed(2)),
    spawnedAt: now,
    impactAt: now + ASTEROID_TRAVEL_SEC * 1000,
  };
  return {
    asteroid,
    state: {
      ...state,
      asteroids: [...state.asteroids, asteroid],
      nextAsteroidAt: now + ASTEROID_INTERVAL_SEC * 1000,
    },
  };
}

export interface HazardTickResult {
  state: ShipHazardState;
  spawned: IncomingAsteroid[];
  blocked: IncomingAsteroid[];
  impacted: IncomingAsteroid[];
}

/**
 * Pure server-authoritative tick:
 * - Spawns new incoming asteroid when schedule hits
 * - Resolves arriving asteroids against shields (EACH shield layer absorbs EXACTLY 2 hits!)
 * - Reports unshielded impacts so caller spawns 5–6 new repair faults & rolls for virus outbreak
 */
export function advanceShipHazards(
  state: ShipHazardState,
  now: number,
  rng: () => number = Math.random
): HazardTickResult {
  let next: ShipHazardState = state;
  const spawned: IncomingAsteroid[] = [];
  const blocked: IncomingAsteroid[] = [];
  const impacted: IncomingAsteroid[] = [];

  if (now >= next.nextAsteroidAt && next.asteroids.length < 4) {
    const res = spawnIncomingAsteroid(next, now, rng);
    next = res.state;
    spawned.push(res.asteroid);
  }

  const stillFlying: IncomingAsteroid[] = [];
  let shieldHitsLeft = next.shieldHitsLeft;
  let blockedCount = next.blockedCount;
  let impactCount = next.impactCount;

  for (const ast of next.asteroids) {
    if (now >= ast.impactAt) {
      if (shieldHitsLeft > 0) {
        shieldHitsLeft -= 1;
        blockedCount += 1;
        blocked.push(ast);
      } else {
        impactCount += 1;
        impacted.push(ast);
      }
    } else {
      stillFlying.push(ast);
    }
  }

  next = {
    ...next,
    asteroids: stillFlying,
    shieldHitsLeft,
    shieldLayers: computeShieldLayers(shieldHitsLeft, next.hitsPerLayer),
    blockedCount,
    impactCount,
  };

  return { state: next, spawned, blocked, impacted };
}

/** Removes the closest incoming asteroid (used when Turret shoots or Helm evades). */
export function defeatNearestAsteroid(state: ShipHazardState): {
  state: ShipHazardState;
  defeated: IncomingAsteroid | null;
} {
  if (state.asteroids.length === 0) {
    return { state, defeated: null };
  }
  const sorted = [...state.asteroids].sort((a, b) => a.impactAt - b.impactAt);
  const target = sorted[0];
  return {
    defeated: target,
    state: {
      ...state,
      asteroids: state.asteroids.filter((a) => a.id !== target.id),
      defeatedCount: state.defeatedCount + 1,
      crewScore: state.crewScore + 80,
    },
  };
}

// --- Outbreak / Virus Nest / Zombie Pure Logic ---

/** Finds a guaranteed walkable clear point inside a room (avoiding props & walls). */
export function pickNestSpawnPoint(
  excludedRooms: Set<RoomId>,
  rng: () => number = Math.random
): { roomId: RoomId; x: number; y: number } {
  const candidates = ROOMS.filter((r) => r.id !== 'medbay' && !excludedRooms.has(r.id));
  const pool = candidates.length > 0 ? candidates : ROOMS.filter((r) => r.id !== 'medbay');
  const room = pool[Math.floor(rng() * pool.length)] ?? ROOMS[0];

  // Try random spots inside the room first
  for (let i = 0; i < 24; i++) {
    const px = room.x + 65 + rng() * Math.max(40, room.w - 130);
    const py = room.y + 65 + rng() * Math.max(40, room.h - 130);
    if (isPositionClear(px, py, 24)) {
      return { roomId: room.id, x: Math.round(px), y: Math.round(py) };
    }
  }
  // Reliable fallback: room waypoint
  if (isPositionClear(room.waypointX, room.waypointY, 18)) {
    return { roomId: room.id, x: room.waypointX, y: room.waypointY };
  }
  return { roomId: room.id, x: Math.round(room.x + room.w / 2), y: Math.round(room.y + room.h / 2) };
}

/**
 * Rolls for a viral outbreak nest when an unshielded asteroid hits Tàu K-8.
 * Returns spawned nest (or null if chance did not trigger or max nests reached).
 */
export function maybeSpawnOutbreakNest(
  state: ShipHazardState,
  now: number,
  options?: { force?: boolean; chance?: number; rng?: () => number }
): { state: ShipHazardState; spawnedNest: VirusNest | null } {
  const rng = options?.rng ?? Math.random;
  const chance = options?.chance ?? OUTBREAK_CHANCE_ON_IMPACT;
  const outbreak = state.outbreak ?? createInitialOutbreak();

  if (outbreak.nests.length >= MAX_ACTIVE_NESTS) {
    return { state, spawnedNest: null };
  }
  if (!options?.force && rng() >= chance) {
    return { state, spawnedNest: null };
  }

  const occupiedRooms = new Set<RoomId>(outbreak.nests.map((n) => n.roomId));
  const loc = pickNestSpawnPoint(occupiedRooms, rng);
  const nestId = `nest_${now}_${Math.floor(rng() * 999)}`;

  const nest: VirusNest = {
    id: nestId,
    roomId: loc.roomId,
    x: loc.x,
    y: loc.y,
    hp: NEST_MAX_HP,
    maxHp: NEST_MAX_HP,
    spawnedAt: now,
    nextSpawnAt: now + NEST_FIRST_ZOMBIE_DELAY_MS,
    revealed: false, // Players scan at map_room / comms / bio_lab OR find it directly
  };

  // Summon 1 initial zombie right next to the nest so players immediately feel the threat
  const initialZombies: ZombieState[] = [...outbreak.zombies];
  if (initialZombies.length < MAX_ACTIVE_ZOMBIES) {
    const zPos = moveWithCollision(loc.x, loc.y, 28, 20, ZOMBIE_RADIUS);
    initialZombies.push({
      id: `zmb_${now}_${Math.floor(rng() * 999)}`,
      nestId,
      roomId: getRoomAtPoint(zPos.x, zPos.y) ?? loc.roomId,
      x: Math.round(zPos.x),
      y: Math.round(zPos.y),
      facing: 0,
      hp: 1,
      maxHp: 1,
      lastAttackAt: 0,
    });
  }

  return {
    spawnedNest: nest,
    state: {
      ...state,
      outbreak: {
        ...outbreak,
        active: true,
        nests: [...outbreak.nests, nest],
        zombies: initialZombies,
      },
    },
  };
}

/** Reveals exact room locations of all active virus nests (comms / map_room / bio_lab). */
export function revealAllNests(state: ShipHazardState): {
  state: ShipHazardState;
  revealedCount: number;
} {
  const outbreak = state.outbreak ?? createInitialOutbreak();
  let revealedCount = 0;
  const nests = outbreak.nests.map((n) => {
    if (!n.revealed) {
      revealedCount += 1;
      return { ...n, revealed: true };
    }
    return n;
  });
  return {
    revealedCount,
    state: {
      ...state,
      outbreak: { ...outbreak, nests },
    },
  };
}

export interface ZombieAttackEvent {
  playerId: string;
  zombieId: string;
  damage: number;
}

/**
 * Advances active virus nests (periodic zombie summoning) and zombie chase AI
 * using wall-sliding collision (`moveWithCollision`) so zombies stay on ship floors.
 */
export function tickOutbreakAndZombies(
  state: ShipHazardState,
  players: PlayerState[],
  now: number,
  dtSec: number,
  rng: () => number = Math.random
): { state: ShipHazardState; attacks: ZombieAttackEvent[]; newlySpawnedZombies: number } {
  const outbreak = state.outbreak ?? createInitialOutbreak();
  if (!outbreak.active && outbreak.nests.length === 0 && outbreak.zombies.length === 0) {
    return { state, attacks: [], newlySpawnedZombies: 0 };
  }

  let newlySpawnedZombies = 0;
  const zombies: ZombieState[] = outbreak.zombies.map((z) => ({ ...z }));
  const nests: VirusNest[] = outbreak.nests.map((n) => {
    if (now >= n.nextSpawnAt && zombies.length < MAX_ACTIVE_ZOMBIES) {
      const ang = rng() * Math.PI * 2;
      const pos = moveWithCollision(n.x, n.y, Math.cos(ang) * 34, Math.sin(ang) * 34, ZOMBIE_RADIUS);
      zombies.push({
        id: `zmb_${now}_${Math.floor(rng() * 9999)}`,
        nestId: n.id,
        roomId: getRoomAtPoint(pos.x, pos.y) ?? n.roomId,
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        facing: ang,
        hp: 1,
        maxHp: 1,
        lastAttackAt: 0,
      });
      newlySpawnedZombies += 1;
      return { ...n, nextSpawnAt: now + NEST_SPAWN_INTERVAL_MS };
    }
    return n;
  });

  const attacks: ZombieAttackEvent[] = [];
  const step = Math.min(dtSec, 1.5) * ZOMBIE_SPEED;

  for (let i = 0; i < zombies.length; i++) {
    const z = zombies[i];
    // Find nearest living player on the ship
    let target: PlayerState | null = null;
    let bestDist = Infinity;
    for (const p of players) {
      const hp = p.vitals?.hp ?? 100;
      if (hp <= 0) continue;
      const d = Math.hypot(p.x - z.x, p.y - z.y);
      if (d < bestDist) {
        bestDist = d;
        target = p;
      }
    }

    if (target && bestDist <= 820) {
      const dx = target.x - z.x;
      const dy = target.y - z.y;
      z.facing = Math.atan2(dy, dx);

      if (bestDist <= ZOMBIE_ATTACK_RANGE) {
        if (now - z.lastAttackAt >= ZOMBIE_ATTACK_COOLDOWN_MS) {
          z.lastAttackAt = now;
          attacks.push({ playerId: target.id, zombieId: z.id, damage: ZOMBIE_ATTACK_DAMAGE });
        }
      } else if (step > 0) {
        const nx = (dx / bestDist) * Math.min(step, bestDist - 24);
        const ny = (dy / bestDist) * Math.min(step, bestDist - 24);
        const moved = moveWithCollision(z.x, z.y, nx, ny, ZOMBIE_RADIUS);
        z.x = Math.round(moved.x);
        z.y = Math.round(moved.y);
        z.roomId = getRoomAtPoint(z.x, z.y);
      }
    } else if (step > 0 && rng() < 0.35) {
      // Gentle wander around its current room/corridor
      const ang = z.facing + (rng() - 0.5) * 1.1;
      z.facing = ang;
      const moved = moveWithCollision(z.x, z.y, Math.cos(ang) * step * 0.35, Math.sin(ang) * step * 0.35, ZOMBIE_RADIUS);
      z.x = Math.round(moved.x);
      z.y = Math.round(moved.y);
      z.roomId = getRoomAtPoint(z.x, z.y);
    }
  }

  return {
    attacks,
    newlySpawnedZombies,
    state: {
      ...state,
      outbreak: {
        ...outbreak,
        active: nests.length > 0 || zombies.length > 0,
        nests,
        zombies,
      },
    },
  };
}

export type SprayResult =
  | { ok: false; reason: 'out_of_range' | 'not_found' }
  | {
      ok: true;
      state: ShipHazardState;
      outcome: 'zombie_killed' | 'nest_damaged' | 'nest_destroyed';
      outbreakCleared: boolean;
      roomId?: RoomId;
    };

/**
 * Applies 1 charge of antivirus spray from actor position onto a target nest or zombie.
 * Destroying a nest removes all remaining zombies spawned by that nest.
 */
export function applyAntivirusSpray(
  state: ShipHazardState,
  actorX: number,
  actorY: number,
  targetKind: 'nest' | 'zombie',
  targetId: string,
  maxRange = SPRAY_RANGE
): SprayResult {
  const outbreak = state.outbreak ?? createInitialOutbreak();

  if (targetKind === 'zombie') {
    const z = outbreak.zombies.find((item) => item.id === targetId);
    if (!z) return { ok: false, reason: 'not_found' };
    if (Math.hypot(actorX - z.x, actorY - z.y) > maxRange) {
      return { ok: false, reason: 'out_of_range' };
    }
    const zombies = outbreak.zombies.filter((item) => item.id !== targetId);
    const active = outbreak.nests.length > 0 || zombies.length > 0;
    return {
      ok: true,
      outcome: 'zombie_killed',
      outbreakCleared: outbreak.active && !active,
      roomId: z.roomId ?? undefined,
      state: {
        ...state,
        crewScore: state.crewScore + 50,
        outbreak: {
          ...outbreak,
          active,
          zombies,
          zombiesDefeated: outbreak.zombiesDefeated + 1,
        },
      },
    };
  }

  // targetKind === 'nest'
  const nest = outbreak.nests.find((item) => item.id === targetId);
  if (!nest) return { ok: false, reason: 'not_found' };
  if (Math.hypot(actorX - nest.x, actorY - nest.y) > maxRange) {
    return { ok: false, reason: 'out_of_range' };
  }

  const nextHp = nest.hp - 1;
  if (nextHp <= 0) {
    const nests = outbreak.nests.filter((item) => item.id !== targetId);
    const zombies = outbreak.zombies.filter((item) => item.nestId !== targetId);
    const removedZombies = outbreak.zombies.length - zombies.length;
    const active = nests.length > 0 || zombies.length > 0;
    return {
      ok: true,
      outcome: 'nest_destroyed',
      outbreakCleared: outbreak.active && !active,
      roomId: nest.roomId,
      state: {
        ...state,
        crewScore: state.crewScore + 180,
        outbreak: {
          ...outbreak,
          active,
          nests,
          zombies,
          eradicatedNests: outbreak.eradicatedNests + 1,
          zombiesDefeated: outbreak.zombiesDefeated + removedZombies,
        },
      },
    };
  }

  // Damaged but still active — also auto-reveals the nest for the crew
  const nests = outbreak.nests.map((item) =>
    item.id === targetId ? { ...item, hp: nextHp, revealed: true } : item
  );
  return {
    ok: true,
    outcome: 'nest_damaged',
    outbreakCleared: false,
    roomId: nest.roomId,
    state: {
      ...state,
      crewScore: state.crewScore + 35,
      outbreak: {
        ...outbreak,
        nests,
      },
    },
  };
}

/** Gentle survival drift per tick (called every ~1s on server). */
export function tickPlayerVitals(
  vitals: PlayerVitals,
  oxygenLevel: number,
  isMoving: boolean,
  dtSec: number
): { vitals: PlayerVitals; needsRespawn: boolean } {
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  const hungerDrain = (isMoving ? 0.52 : 0.34) * dtSec;
  const staminaDelta = (isMoving ? -0.65 : 1.8) * dtSec;

  const hunger = clamp(vitals.hunger - hungerDrain);
  const stamina = clamp(vitals.stamina + staminaDelta);
  let hp = vitals.hp;

  // Starvation or dangerously low ship oxygen slowly drains HP
  if (hunger <= 0) {
    hp -= 1.8 * dtSec;
  }
  if (oxygenLevel < 25) {
    hp -= 2.2 * dtSec;
  } else if (oxygenLevel < 45) {
    hp -= 0.7 * dtSec;
  } else if (hunger >= 60 && stamina >= 40 && hp < 100) {
    // Gentle passive recovery when well-fed & breathing clean air
    hp += 0.35 * dtSec;
  }

  hp = clamp(hp);
  if (hp <= 0) {
    return {
      needsRespawn: true,
      vitals: {
        hp: 75,
        hunger: 65,
        stamina: 75,
        antivirusCharges: vitals.antivirusCharges,
      },
    };
  }

  return {
    needsRespawn: false,
    vitals: {
      hp: Math.round(hp * 10) / 10,
      hunger: Math.round(hunger * 10) / 10,
      stamina: Math.round(stamina * 10) / 10,
      antivirusCharges: vitals.antivirusCharges,
    },
  };
}

/** Applies personal survival stat refills when a player completes any infinite room mission. */
export function applyMissionRewardsToVitals(
  vitals: PlayerVitals,
  missionType: RoomMissionType
): PlayerVitals {
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  const clampSpray = (v: number) => Math.max(0, Math.min(MAX_ANTIVIRUS_CHARGES, v));
  let { hp, hunger, stamina, antivirusCharges } = vitals;

  switch (missionType) {
    case 'cook':
      hunger = clamp(hunger + 42);
      hp = clamp(hp + 15);
      stamina = clamp(stamina + 15);
      break;
    case 'heal':
      hp = clamp(hp + 45);
      antivirusCharges = clampSpray(antivirusCharges + 1);
      break;
    case 'oxygen_garden':
      stamina = clamp(stamina + 20);
      hp = clamp(hp + 10);
      break;
    case 'sanitize':
      hp = clamp(hp + 15);
      stamina = clamp(stamina + 10);
      break;
    case 'rest_briefing':
      stamina = clamp(stamina + 45);
      hp = clamp(hp + 20);
      break;
    case 'lounge_coffee':
      stamina = clamp(stamina + 35);
      hunger = clamp(hunger + 18);
      break;
    case 'power_balance':
      stamina = clamp(stamina + 10);
      break;
    case 'craft_antivirus':
      antivirusCharges = clampSpray(antivirusCharges + 3);
      break;
    case 'sort_cargo':
      hunger = clamp(hunger + 20);
      antivirusCharges = clampSpray(antivirusCharges + 1);
      break;
    case 'hydro_harvest':
      hunger = clamp(hunger + 32);
      hp = clamp(hp + 10);
      break;
    case 'gym_workout':
      stamina = clamp(stamina + 50);
      hp = clamp(hp + 22);
      break;
    default:
      break;
  }

  return { hp, hunger, stamina, antivirusCharges };
}
