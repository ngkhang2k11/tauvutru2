import { createInitialDayClock } from './dayNight';
import { createInitialVoyageState } from './voyageSystems';
import { findShipPath } from './pathfinding';
import { getRoomAtPoint, isPositionClear, moveWithCollision } from './physics';
import { ROOMS } from './shipLayout';
import {
  SHIP_SCALE,
  type AcidPool,
  type GameMode,
  type HullBreach,
  type IncomingAsteroid,
  type OutbreakState,
  type PlayerState,
  type PlayerVitals,
  type RoomId,
  type RoomMissionType,
  type RoomSettings,
  type ShipDefense,
  type ShipHazardState,
  type ShipResources,
  type VirusNest,
  type ZombieState,
  type ZombieVariant,
} from './types';

export const HITS_PER_SHIELD_LAYER = 2;
export const MAX_SHIELD_LAYERS = 3;
export const INITIAL_SHIELD_LAYERS = 0; // Start with 0 — must refine crystals from asteroid ore first
export const ASTEROID_INTERVAL_SEC = 28;
export const ASTEROID_TRAVEL_SEC = 18;
export const INITIAL_ASTEROID_DELAY_MS = 55000; // Give players & AI time to gather & refine materials
export const SUPPLY_SHIP_COOLDOWN_MS = 20000;
export const MAX_RESOURCE_STACK = 99;

// --- Ship Electrical Power & Blackout constants ---
export const INITIAL_POWER_LEVEL = 100;
export const POWER_DRAIN_NO_OIL_PER_SEC = 2.0; // ~50s backup battery before blackout when engineOil === 0
export const POWER_RECHARGE_WITH_OIL_PER_SEC = 14; // Fast recovery once engineOil is refined
export const POWER_RESTORE_THRESHOLD = 15;
export const HULL_BREACH_O2_DRAIN_PER_SEC = 1.65;
export const HULL_BREACH_WELD_RANGE = 120;
export const MAX_ACTIVE_HULL_BREACHES = 8;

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
const _medbayRoom = ROOMS.find((r) => r.id === 'medbay');
export const MEDBAY_RESPAWN_POINT = _medbayRoom
  ? { x: _medbayRoom.waypointX, y: _medbayRoom.waypointY }
  : {
      x: Math.round(2070 * SHIP_SCALE),
      y: Math.round(1090 * SHIP_SCALE),
    };

// --- Zombie Mode (3-minute prep + 10-level outbreak) constants ---
export const ZOMBIE_PREP_DURATION_MS = 3 * 60 * 1000;
export const ZOMBIE_INITIAL_NEST_LEVEL = 5;
export const MAX_NEST_LEVEL = 10;
export const ZOMBIE_MAX_ACTIVE_NESTS = 10;
export const ZOMBIE_MAX_ACTIVE_ZOMBIES = 48;

export function getNestMaxHp(level: number): number {
  const lv = Math.max(1, Math.min(MAX_NEST_LEVEL, Math.round(level)));
  return 6 + lv * 4; // Lv1 = 10, Lv5 = 26, Lv10 = 46
}

export function getNestSpawnIntervalMs(level: number): number {
  const lv = Math.max(1, Math.min(MAX_NEST_LEVEL, Math.round(level)));
  return Math.max(3600, 12500 - lv * 850); // Lv1 = 11.65s, Lv5 = 8.25s, Lv10 = 4.0s
}

export function getNestLevelUpIntervalMs(level: number): number {
  const lv = Math.max(1, Math.min(MAX_NEST_LEVEL, Math.round(level)));
  return 40000 + lv * 1600; // Steady ramp toward Lv10 if left unchecked
}

export function getNestSpreadIntervalMs(level: number): number {
  const lv = Math.max(1, Math.min(MAX_NEST_LEVEL, Math.round(level)));
  return Math.max(16000, 52000 - lv * 3600); // Higher level spreads FASTER (Lv5 = 34s, Lv10 = 16s)
}

export function getNestSpawnBurstCount(level: number): number {
  const lv = Math.max(1, Math.min(MAX_NEST_LEVEL, Math.round(level)));
  if (lv >= 8) return 4;
  if (lv >= 5) return 3;
  if (lv >= 3) return 2;
  return 1;
}

export function getChildNestLevel(parentLevel: number): number {
  const lv = Math.max(1, Math.min(MAX_NEST_LEVEL, Math.round(parentLevel)));
  if (lv <= 1) return 1;
  return Math.max(1, Math.min(lv - 1, Math.floor(lv * 0.6)));
}

export function getZombieStatsForLevel(level: number): {
  level: number;
  maxHp: number;
  speed: number;
  damage: number;
} {
  const lv = Math.max(1, Math.min(MAX_NEST_LEVEL, Math.round(level)));
  return {
    level: lv,
    maxHp: 1 + Math.floor((lv - 1) / 2), // Lv1-2: 1, Lv3-4: 2, Lv5-6: 3, Lv7-8: 4, Lv9-10: 5
    speed: 98 + lv * 12, // Lv1: 110, Lv5: 158, Lv10: 218
    damage: Math.round(8 + lv * 2.2), // Lv1: 10, Lv5: 19, Lv10: 30
  };
}

function rollZombieVariant(level: number, rng: () => number): ZombieVariant {
  const r = rng();
  if (level >= 5) {
    if (r < 0.24) return 'runner';
    if (r < 0.44) return 'tank';
    if (r < 0.64) return 'spitter';
    return 'normal';
  }
  if (level >= 3) {
    if (r < 0.25) return 'runner';
    if (r < 0.4) return 'spitter';
    if (r < 0.5) return 'tank';
    return 'normal';
  }
  return r < 0.22 ? 'runner' : 'normal';
}

function scaleZombieForVariant(
  base: { level: number; maxHp: number; speed: number; damage: number },
  variant: ZombieVariant,
  settings?: RoomSettings
): { level: number; variant: ZombieVariant; maxHp: number; speed: number; damage: number } {
  const speedMul = settings?.zombieSpeedMul ?? 1;
  const diff = settings?.difficulty ?? 'normal';
  const hpMul = diff === 'easy' ? 0.85 : diff === 'hard' ? 1.25 : 1;
  const dmgMul = diff === 'easy' ? 0.75 : diff === 'hard' ? 1.35 : 1;
  let maxHp = base.maxHp;
  let speed = base.speed;
  let damage = base.damage;

  if (variant === 'runner') {
    maxHp = Math.max(1, Math.round(maxHp * 0.75));
    speed = Math.round(speed * 1.48);
    damage = Math.round(damage * 0.85);
  } else if (variant === 'tank') {
    maxHp = Math.max(4, Math.round(maxHp * 2.4));
    speed = Math.round(speed * 0.74);
    damage = Math.round(damage * 1.45);
  } else if (variant === 'spitter') {
    maxHp = Math.max(2, Math.round(maxHp * 1.1));
    speed = Math.round(speed * 0.92);
    damage = Math.round(damage * 0.9);
  }
  return {
    level: base.level,
    variant,
    maxHp: Math.max(1, Math.round(maxHp * hpMul)),
    speed: Math.max(60, Math.round(speed * speedMul)),
    damage: Math.max(4, Math.round(damage * dmgMul)),
  };
}

export const COOKED_MEALS_PER_BATCH = 3;
export const SPARE_PARTS_FROM_REFINE = 2;
export const SPARE_PARTS_FROM_ROBOTICS = 2;
export const SPARE_PARTS_FROM_CARGO = 1;

export function createInitialResources(): ShipResources {
  return {
    rawOre: 0,
    crystals: 0,
    engineOil: 0,
    supplyCrates: 0,
    rations: 0,
    medkits: 0,
    cookedMeals: 0,
    spareParts: 0,
  };
}

export const INITIAL_BLADDER = 92;
export const BLADDER_DRAIN_MOVE_PER_SEC = 0.14;
export const BLADDER_DRAIN_IDLE_PER_SEC = 0.08;
export const BLADDER_URGENT_THRESHOLD = 20;

export function getBladderValue(vitals?: PlayerVitals | null): number {
  return vitals?.bladder ?? 100;
}

export function getBladderSpeedMultiplier(vitals?: PlayerVitals | null): number {
  const b = getBladderValue(vitals);
  if (b <= 15) return 0.84;
  if (b <= 30) return 0.92;
  return 1;
}

export function createInitialVitals(): PlayerVitals {
  return {
    hp: 100,
    hunger: 92,
    stamina: 100,
    antivirusCharges: INITIAL_ANTIVIRUS_CHARGES,
    morale: 85,
    bladder: INITIAL_BLADDER,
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

export function createInitialHazards(
  now: number,
  gameMode: GameMode = 'classic',
  settings?: RoomSettings
): ShipHazardState {
  const isZombie = gameMode === 'zombie';
  const prepMs = settings?.zombiePrepSec ? settings.zombiePrepSec * 1000 : ZOMBIE_PREP_DURATION_MS;
  return {
    shieldLayers: INITIAL_SHIELD_LAYERS,
    maxShieldLayers: MAX_SHIELD_LAYERS,
    shieldHitsLeft: INITIAL_SHIELD_LAYERS * HITS_PER_SHIELD_LAYER,
    hitsPerLayer: HITS_PER_SHIELD_LAYER,
    blockedCount: 0,
    impactCount: 0,
    defeatedCount: 0,
    asteroids: [],
    nextAsteroidAt: now + (isZombie ? 75000 : INITIAL_ASTEROID_DELAY_MS),
    crewScore: 0,
    oxygenLevel: 92,
    powerLevel: INITIAL_POWER_LEVEL,
    powerOutage: false,
    ammoCount: 0,
    resources: createInitialResources(),
    supplyShipReadyAt: now,
    missionCooldowns: {},
    outbreak: isZombie
      ? {
          ...createInitialOutbreak(),
          prepEndsAt: now + prepMs,
          started: false,
          maxNestLevel: 0,
          acidPools: [],
          fogZones: [],
        }
      : { ...createInitialOutbreak(), acidPools: [], fogZones: [] },
    defenses: [],
    upgrades: { backupBattery: 0, moveSpeed: 0, oxygenRegen: 0, flashlightBoost: 0 },
    pings: [],
    hullBreaches: [],
    dayClock: createInitialDayClock(),
    voyage: createInitialVoyageState(now),
    ...(settings ? { settings } : {}),
  };
}

/** Ensures resources object always exists even when upgrading older snapshots. */
export function getShipResources(state: ShipHazardState): ShipResources {
  const base = state.resources ?? createInitialResources();
  return {
    ...base,
    cookedMeals: base.cookedMeals ?? 0,
    spareParts: base.spareParts ?? 0,
  };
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

  let powerLevel = state.powerLevel ?? INITIAL_POWER_LEVEL;
  let powerOutage = Boolean(state.powerOutage);

  switch (missionType) {
    case 'collect_asteroid':
      res.rawOre = clampR(res.rawOre + 3);
      break;
    case 'refine_ore':
      res.rawOre = clampR(res.rawOre - 1);
      res.crystals = clampR(res.crystals + 2);
      res.engineOil = clampR(res.engineOil + 2);
      res.spareParts = clampR((res.spareParts ?? 0) + SPARE_PARTS_FROM_REFINE);
      ammoCount = clampR(ammoCount + 6);
      break;
    case 'receive_supply':
      res.supplyCrates = clampR(res.supplyCrates + 2);
      res.rations = clampR(res.rations + 2);
      res.medkits = clampR(res.medkits + 2);
      supplyShipReadyAt = now + SUPPLY_SHIP_COOLDOWN_MS;
      break;
    case 'hydro_harvest':
      res.rations = clampR(res.rations + 2);
      break;
    case 'recharge_shield':
    case 'craft_antivirus':
      res.crystals = clampR(res.crystals - 1);
      break;
    case 'reactor_boost':
      res.engineOil = clampR(res.engineOil - 1);
      powerLevel = Math.min(100, powerLevel + 40);
      if (powerLevel >= POWER_RESTORE_THRESHOLD) powerOutage = false;
      break;
    case 'turbine_tune':
      res.engineOil = clampR(res.engineOil - 1);
      powerLevel = Math.min(100, powerLevel + 30);
      if (powerLevel >= POWER_RESTORE_THRESHOLD) powerOutage = false;
      break;
    case 'power_balance':
      powerLevel = Math.min(100, powerLevel + 25);
      if (powerLevel >= POWER_RESTORE_THRESHOLD) powerOutage = false;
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
      res.spareParts = clampR((res.spareParts ?? 0) + SPARE_PARTS_FROM_CARGO);
      ammoCount = clampR(ammoCount + 8);
      break;
    case 'cook':
      res.rations = clampR(res.rations - 1);
      res.cookedMeals = clampR((res.cookedMeals ?? 0) + COOKED_MEALS_PER_BATCH);
      break;
    case 'heal':
      res.medkits = clampR(res.medkits - 1);
      break;
    case 'shoot_asteroids':
      ammoCount = clampR(ammoCount - 1);
      break;
    case 'assemble_drone':
      res.supplyCrates = clampR(res.supplyCrates + 1);
      res.spareParts = clampR((res.spareParts ?? 0) + SPARE_PARTS_FROM_ROBOTICS);
      ammoCount = clampR(ammoCount + 3);
      break;
    case 'shuttle_prep':
      res.rawOre = clampR(res.rawOre + 2);
      res.crystals = clampR(res.crystals + 1);
      break;
    default:
      break;
  }

  return {
    ...state,
    powerLevel,
    powerOutage,
    ammoCount,
    resources: res,
    supplyShipReadyAt,
  };
}

/**
 * Advances ship electrical power based on engineOil stock.
 * When engineOil <= 0, backup battery drains to 0 and triggers a ship-wide blackout.
 * When engineOil >= 1, generators recharge and restore lights once above threshold.
 */
export function tickShipPower(
  state: ShipHazardState,
  dtSec: number
): { state: ShipHazardState; turnedOff: boolean; turnedOn: boolean } {
  const dt = Math.max(0, Math.min(5, dtSec));
  const curLevel = state.powerLevel ?? INITIAL_POWER_LEVEL;
  const wasOut = Boolean(state.powerOutage);
  const res = getShipResources(state);

  let nextLevel = curLevel;
  let nextOut = wasOut;

  if (res.engineOil <= 0) {
    const batLv = state.upgrades?.backupBattery ?? 0;
    const diff = state.settings?.difficulty ?? 'normal';
    const diffMul = diff === 'easy' ? 0.75 : diff === 'hard' ? 1.3 : 1;
    const drainMul = Math.max(0.28, (1 - batLv * 0.22) * diffMul);
    nextLevel = Math.max(0, Math.round((curLevel - POWER_DRAIN_NO_OIL_PER_SEC * drainMul * dt) * 10) / 10);
    if (nextLevel <= 0) {
      nextLevel = 0;
      nextOut = true;
    }
  } else {
    nextLevel = Math.min(100, Math.round((curLevel + POWER_RECHARGE_WITH_OIL_PER_SEC * dt) * 10) / 10);
    if (wasOut && nextLevel >= POWER_RESTORE_THRESHOLD) {
      nextOut = false;
    }
  }

  // Passive oxygen regen from ship upgrade minus rapid O2 drain from unsealed hull breaches!
  const o2RegenLv = state.upgrades?.oxygenRegen ?? 0;
  const breachCount = state.hullBreaches?.length ?? 0;
  const o2Delta = (o2RegenLv * 0.45 - breachCount * HULL_BREACH_O2_DRAIN_PER_SEC) * dt;
  const nextO2 = o2Delta !== 0
    ? Math.max(0, Math.min(100, Math.round((state.oxygenLevel + o2Delta) * 10) / 10))
    : state.oxygenLevel;

  if (nextLevel === curLevel && nextOut === wasOut && nextO2 === state.oxygenLevel) {
    return { state, turnedOff: false, turnedOn: false };
  }

  return {
    state: {
      ...state,
      oxygenLevel: nextO2,
      powerLevel: nextLevel,
      powerOutage: nextOut,
    },
    turnedOff: !wasOut && nextOut,
    turnedOn: wasOut && !nextOut,
  };
}

/** Spawns 3-4 walkable hull breaches in distinct rooms when an unshielded hit lands. */
export function spawnHullBreaches(
  state: ShipHazardState,
  now: number,
  count = 3,
  source: 'asteroid' | 'enemy_ship' = 'asteroid',
  rng: () => number = Math.random
): { state: ShipHazardState; spawned: HullBreach[] } {
  const existing = state.hullBreaches ?? [];
  if (existing.length >= MAX_ACTIVE_HULL_BREACHES) {
    return { state, spawned: [] };
  }
  const usedRooms = new Set<RoomId>(existing.map((b) => b.roomId));
  const pool = ROOMS.filter((r) => !usedRooms.has(r.id) && r.id !== 'lounge');
  const fallbackPool = pool.length > 0 ? pool : ROOMS;
  const want = Math.min(count, MAX_ACTIVE_HULL_BREACHES - existing.length);
  const spawned: HullBreach[] = [];

  for (let i = 0; i < want; i++) {
    const candidates = fallbackPool.filter((r) => !spawned.some((s) => s.roomId === r.id));
    const room = (candidates.length > 0 ? candidates : ROOMS)[
      Math.floor(rng() * (candidates.length > 0 ? candidates.length : ROOMS.length))
    ];
    let bx = room.waypointX;
    let by = room.waypointY;
    for (let attempt = 0; attempt < 8; attempt++) {
      const tx = room.x + 80 + rng() * Math.max(40, room.w - 160);
      const ty = room.y + 80 + rng() * Math.max(40, room.h - 160);
      if (isPositionClear(tx, ty, 20)) {
        bx = Math.round(tx);
        by = Math.round(ty);
        break;
      }
    }
    spawned.push({
      id: `br_${now}_${i}_${Math.floor(rng() * 9999)}`,
      roomId: room.id,
      x: bx,
      y: by,
      createdAt: now,
      source,
    });
  }

  return {
    spawned,
    state: {
      ...state,
      hullBreaches: [...existing, ...spawned],
    },
  };
}

/** Welds shut a hull breach when a player or AI stands within welding range. */
export function weldHullBreach(
  state: ShipHazardState,
  x: number,
  y: number,
  breachId: string,
  maxRange = HULL_BREACH_WELD_RANGE
): { ok: true; state: ShipHazardState; welded: HullBreach } | { ok: false; reason: string } {
  const existing = state.hullBreaches ?? [];
  const breach = existing.find((b) => b.id === breachId);
  if (!breach) return { ok: false, reason: 'Vết nứt đã được hàn xong.' };
  if (Math.hypot(breach.x - x, breach.y - y) > maxRange) {
    return { ok: false, reason: 'Hãy đứng gần vết nứt hơn để hàn!' };
  }
  return {
    ok: true,
    welded: breach,
    state: {
      ...state,
      hullBreaches: existing.filter((b) => b.id !== breachId),
      crewScore: state.crewScore + 65,
    },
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
    level: 1,
    spawnedAt: now,
    nextSpawnAt: now + NEST_FIRST_ZOMBIE_DELAY_MS,
    nextLevelUpAt: now + getNestLevelUpIntervalMs(1),
    nextSpreadAt: now + getNestSpreadIntervalMs(1),
    revealed: false, // Players scan at map_room / comms / bio_lab OR find it directly
  };

  // Summon 1 initial zombie right next to the nest so players immediately feel the threat
  const initialZombies: ZombieState[] = [...outbreak.zombies];
  if (initialZombies.length < MAX_ACTIVE_ZOMBIES) {
    const zPos = moveWithCollision(loc.x, loc.y, 28, 20, ZOMBIE_RADIUS);
    const zStats = getZombieStatsForLevel(1);
    initialZombies.push({
      id: `zmb_${now}_${Math.floor(rng() * 999)}`,
      nestId,
      roomId: getRoomAtPoint(zPos.x, zPos.y) ?? loc.roomId,
      x: Math.round(zPos.x),
      y: Math.round(zPos.y),
      facing: 0,
      hp: zStats.maxHp,
      maxHp: zStats.maxHp,
      level: zStats.level,
      speed: zStats.speed,
      damage: zStats.damage,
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
        maxNestLevel: Math.max(outbreak.maxNestLevel ?? 0, 1),
      },
    },
  };
}

/**
 * Spawns a leveled zombie outbreak nest (1..10) — used for Zombie Mode initial Lv.5
 * nest and when existing nests spread lower-level child nests.
 */
export function spawnZombieOutbreakNest(
  state: ShipHazardState,
  now: number,
  level: number,
  options?: {
    excludedRooms?: Set<RoomId>;
    revealed?: boolean;
    initialZombieBurst?: number;
    rng?: () => number;
  }
): { state: ShipHazardState; spawnedNest: VirusNest | null } {
  const rng = options?.rng ?? Math.random;
  const outbreak = state.outbreak ?? createInitialOutbreak();
  if (outbreak.nests.length >= ZOMBIE_MAX_ACTIVE_NESTS) {
    return { state, spawnedNest: null };
  }

  const lv = Math.max(1, Math.min(MAX_NEST_LEVEL, Math.round(level)));
  const excluded = new Set<RoomId>(outbreak.nests.map((n) => n.roomId));
  if (options?.excludedRooms) {
    for (const r of options.excludedRooms) excluded.add(r);
  }
  const loc = pickNestSpawnPoint(excluded, rng);
  const nestId = `nest_lv${lv}_${now}_${Math.floor(rng() * 9999)}`;
  const maxHp = getNestMaxHp(lv);

  const nest: VirusNest = {
    id: nestId,
    roomId: loc.roomId,
    x: loc.x,
    y: loc.y,
    hp: maxHp,
    maxHp,
    level: lv,
    spawnedAt: now,
    nextSpawnAt: now + Math.max(3000, getNestSpawnIntervalMs(lv) * 0.65),
    nextLevelUpAt: lv < MAX_NEST_LEVEL ? now + getNestLevelUpIntervalMs(lv) : undefined,
    nextSpreadAt: now + getNestSpreadIntervalMs(lv),
    revealed: options?.revealed ?? true,
  };

  const baseStats = getZombieStatsForLevel(lv);
  const burst = options?.initialZombieBurst ?? Math.min(6, Math.max(1, lv));
  const zombies: ZombieState[] = [...outbreak.zombies];
  for (let i = 0; i < burst && zombies.length < ZOMBIE_MAX_ACTIVE_ZOMBIES; i++) {
    const ang = (Math.PI * 2 * i) / Math.max(1, burst) + rng() * 0.4;
    const dist = 34 + rng() * 44;
    const zPos = moveWithCollision(loc.x, loc.y, Math.cos(ang) * dist, Math.sin(ang) * dist, ZOMBIE_RADIUS);
    const variant = i === 0 ? 'normal' : rollZombieVariant(lv, rng);
    const zStats = scaleZombieForVariant(baseStats, variant, state.settings);
    zombies.push({
      id: `zmb_lv${lv}_${now}_${i}_${Math.floor(rng() * 999)}`,
      nestId,
      roomId: getRoomAtPoint(zPos.x, zPos.y) ?? loc.roomId,
      x: Math.round(zPos.x),
      y: Math.round(zPos.y),
      facing: ang,
      hp: zStats.maxHp,
      maxHp: zStats.maxHp,
      level: zStats.level,
      variant: zStats.variant,
      speed: zStats.speed,
      damage: zStats.damage,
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
        started: true,
        nests: [...outbreak.nests, nest],
        zombies,
        maxNestLevel: Math.max(outbreak.maxNestLevel ?? 0, lv),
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
  fromAcid?: boolean;
}

export interface TurretShotEvent {
  defenseId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  killed: boolean;
}

/**
 * Advances active virus nests (prep trigger in zombie mode, level-up 1..10,
 * lower-level nest spreading, periodic zombie summoning) and zombie chase AI
 * using wall-sliding collision (`moveWithCollision`) so zombies stay on ship floors.
 * Also processes Zombie variants (runner, tank door-bashing, spitter acid pools),
 * room-wide disinfect fog zones, barricades, and auto-turrets.
 */
export function tickOutbreakAndZombies(
  state: ShipHazardState,
  players: PlayerState[],
  now: number,
  dtSec: number,
  rng: () => number = Math.random,
  gameMode: GameMode = 'classic',
  closedRooms?: ReadonlySet<RoomId>
): {
  state: ShipHazardState;
  attacks: ZombieAttackEvent[];
  newlySpawnedZombies: number;
  zombiePrepTriggered?: VirusNest | null;
  leveledUpNests: VirusNest[];
  spreadNests: VirusNest[];
  bashedRooms: RoomId[];
  brokenDefenses: ShipDefense[];
  turretShots: TurretShotEvent[];
} {
  let workingState = state;
  let outbreak = workingState.outbreak ?? createInitialOutbreak();
  let zombiePrepTriggered: VirusNest | null = null;
  const leveledUpNests: VirusNest[] = [];
  const spreadNests: VirusNest[] = [];
  const bashedRooms: RoomId[] = [];
  const brokenDefenses: ShipDefense[] = [];
  const turretShots: TurretShotEvent[] = [];

  // Zombie mode 3-minute prep countdown -> spawn initial Level-5 nest in a random room
  if (gameMode === 'zombie' && !outbreak.started && outbreak.prepEndsAt) {
    if (now < outbreak.prepEndsAt) {
      return {
        state: workingState,
        attacks: [],
        newlySpawnedZombies: 0,
        zombiePrepTriggered: null,
        leveledUpNests: [],
        spreadNests: [],
        bashedRooms: [],
        brokenDefenses: [],
        turretShots: [],
      };
    }
    const excluded = new Set<RoomId>(['lounge', 'medbay']);
    const spawned = spawnZombieOutbreakNest(workingState, now, ZOMBIE_INITIAL_NEST_LEVEL, {
      excludedRooms: excluded,
      revealed: true,
      initialZombieBurst: 9,
      rng,
    });
    workingState = spawned.state;
    outbreak = workingState.outbreak;
    zombiePrepTriggered = spawned.spawnedNest;
  }

  if (!outbreak.active && outbreak.nests.length === 0 && outbreak.zombies.length === 0) {
    return {
      state: workingState,
      attacks: [],
      newlySpawnedZombies: 0,
      zombiePrepTriggered,
      leveledUpNests,
      spreadNests,
      bashedRooms,
      brokenDefenses,
      turretShots,
    };
  }

  const isZombieMode = gameMode === 'zombie';
  const maxZombiesCap = isZombieMode ? ZOMBIE_MAX_ACTIVE_ZOMBIES : MAX_ACTIVE_ZOMBIES;
  const maxNestsCap = isZombieMode ? ZOMBIE_MAX_ACTIVE_NESTS : MAX_ACTIVE_NESTS;

  let newlySpawnedZombies = 0;
  const zombies: ZombieState[] = outbreak.zombies.map((z) => ({ ...z }));
  const nextNests: VirusNest[] = [];
  const pendingSpreads: { childLevel: number; parentRoomId: RoomId }[] = [];

  for (const rawNest of outbreak.nests) {
    let n: VirusNest = { ...rawNest, level: Math.max(1, Math.min(MAX_NEST_LEVEL, rawNest.level ?? 1)) };

    // Level up over time in zombie mode (up to Level 10!)
    if (isZombieMode && n.level < MAX_NEST_LEVEL && n.nextLevelUpAt && now >= n.nextLevelUpAt) {
      const nextLv = n.level + 1;
      const oldMax = n.maxHp;
      const newMax = getNestMaxHp(nextLv);
      n = {
        ...n,
        level: nextLv,
        maxHp: newMax,
        hp: Math.min(newMax, n.hp + (newMax - oldMax)),
        nextLevelUpAt: nextLv < MAX_NEST_LEVEL ? now + getNestLevelUpIntervalMs(nextLv) : undefined,
      };
      leveledUpNests.push(n);
    }

    // Spawn zombies (faster & stronger & more zombies per wave at higher level)
    if (now >= n.nextSpawnAt && zombies.length < maxZombiesCap) {
      const burst = isZombieMode ? getNestSpawnBurstCount(n.level) : 1;
      const baseStats = getZombieStatsForLevel(n.level);
      for (let k = 0; k < burst && zombies.length < maxZombiesCap; k++) {
        const ang = rng() * Math.PI * 2;
        const pos = moveWithCollision(n.x, n.y, Math.cos(ang) * (32 + rng() * 20), Math.sin(ang) * (32 + rng() * 20), ZOMBIE_RADIUS);
        const variant = rollZombieVariant(n.level, rng);
        const zStats = scaleZombieForVariant(baseStats, variant, workingState.settings);
        zombies.push({
          id: `zmb_${now}_${k}_${Math.floor(rng() * 9999)}`,
          nestId: n.id,
          roomId: getRoomAtPoint(pos.x, pos.y) ?? n.roomId,
          x: Math.round(pos.x),
          y: Math.round(pos.y),
          facing: ang,
          hp: zStats.maxHp,
          maxHp: zStats.maxHp,
          level: zStats.level,
          variant: zStats.variant,
          speed: zStats.speed,
          damage: zStats.damage,
          lastAttackAt: 0,
        });
        newlySpawnedZombies += 1;
      }
      n = {
        ...n,
        nextSpawnAt: now + (isZombieMode ? getNestSpawnIntervalMs(n.level) : NEST_SPAWN_INTERVAL_MS),
      };
    }

    // Spread a lower-level child nest to another room (higher level spreads faster!)
    if (
      isZombieMode &&
      n.nextSpreadAt &&
      now >= n.nextSpreadAt &&
      outbreak.nests.length + pendingSpreads.length < maxNestsCap
    ) {
      pendingSpreads.push({ childLevel: getChildNestLevel(n.level), parentRoomId: n.roomId });
      n = { ...n, nextSpreadAt: now + getNestSpreadIntervalMs(n.level) };
    }

    nextNests.push(n);
  }

  // Materialize pending spread nests
  let maxNestLevel = outbreak.maxNestLevel ?? 0;
  for (const n of nextNests) {
    if (n.level > maxNestLevel) maxNestLevel = n.level;
  }

  const occupied = new Set<RoomId>(nextNests.map((n) => n.roomId));
  for (const req of pendingSpreads) {
    if (nextNests.length >= maxNestsCap) break;
    const loc = pickNestSpawnPoint(occupied, rng);
    occupied.add(loc.roomId);
    const lv = req.childLevel;
    const maxHp = getNestMaxHp(lv);
    const childNest: VirusNest = {
      id: `nest_lv${lv}_${now}_${Math.floor(rng() * 9999)}`,
      roomId: loc.roomId,
      x: loc.x,
      y: loc.y,
      hp: maxHp,
      maxHp,
      level: lv,
      spawnedAt: now,
      nextSpawnAt: now + Math.max(4000, getNestSpawnIntervalMs(lv) * 0.75),
      nextLevelUpAt: lv < MAX_NEST_LEVEL ? now + getNestLevelUpIntervalMs(lv) : undefined,
      nextSpreadAt: now + getNestSpreadIntervalMs(lv),
      revealed: true,
    };
    nextNests.push(childNest);
    spreadNests.push(childNest);
    if (lv > maxNestLevel) maxNestLevel = lv;

    const baseStats = getZombieStatsForLevel(lv);
    const initialCount = Math.min(2, lv);
    for (let i = 0; i < initialCount && zombies.length < maxZombiesCap; i++) {
      const ang = rng() * Math.PI * 2;
      const pos = moveWithCollision(loc.x, loc.y, Math.cos(ang) * 32, Math.sin(ang) * 32, ZOMBIE_RADIUS);
      const variant = rollZombieVariant(lv, rng);
      const zStats = scaleZombieForVariant(baseStats, variant, workingState.settings);
      zombies.push({
        id: `zmb_sp_${now}_${i}_${Math.floor(rng() * 9999)}`,
        nestId: childNest.id,
        roomId: getRoomAtPoint(pos.x, pos.y) ?? loc.roomId,
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        facing: ang,
        hp: zStats.maxHp,
        maxHp: zStats.maxHp,
        level: zStats.level,
        variant: zStats.variant,
        speed: zStats.speed,
        damage: zStats.damage,
        lastAttackAt: 0,
      });
      newlySpawnedZombies += 1;
    }
  }

  const attacks: ZombieAttackEvent[] = [];
  const chaseRange = isZombieMode ? 1450 : 820;

  // Prune expired fog zones & acid pools
  const fogZones = (outbreak.fogZones ?? []).filter((f) => f.expiresAt > now);
  const fogRoomSet = new Set<RoomId>(fogZones.map((f) => f.roomId));
  let acidPools: AcidPool[] = (outbreak.acidPools ?? []).filter((a) => a.expiresAt > now);

  // Clone defenses for mutation
  let defenses: ShipDefense[] = (workingState.defenses ?? []).map((d) => ({ ...d }));
  let zombiesDefeatedDelta = 0;
  let scoreDelta = 0;

  const moveAlongWaypoints = (z: ZombieState, step: number): number => {
    const wps = z.waypoints;
    if (!wps || wps.length === 0) return 0;

    // Advance past reached waypoints
    while (wps.length > 0 && Math.hypot(wps[0].x - z.x, wps[0].y - z.y) <= 28) {
      wps.shift();
    }
    if (wps.length === 0) return 0;

    const wp = wps[0];
    const dx = wp.x - z.x;
    const dy = wp.y - z.y;
    const d = Math.hypot(dx, dy);
    if (d <= 0.1) return 0;

    z.facing = Math.atan2(dy, dx);
    const moveLen = Math.min(step, d);
    const startX = z.x;
    const startY = z.y;
    const moved = moveWithCollision(z.x, z.y, (dx / d) * moveLen, (dy / d) * moveLen, ZOMBIE_RADIUS);
    z.x = Math.round(moved.x);
    z.y = Math.round(moved.y);
    z.roomId = getRoomAtPoint(z.x, z.y);
    return Math.hypot(z.x - startX, z.y - startY);
  };

  for (let i = 0; i < zombies.length; i++) {
    const z = zombies[i];
    if (z.waypoints) {
      z.waypoints = z.waypoints.map((p) => ({ x: p.x, y: p.y }));
    }
    const zSpeed = z.speed ?? ZOMBIE_SPEED;
    const zDamage = z.damage ?? ZOMBIE_ATTACK_DAMAGE;
    const inFog = Boolean(z.roomId && fogRoomSet.has(z.roomId));
    const nearBarricade = defenses.find(
      (d) => d.kind === 'barricade' && d.hp > 0 && Math.hypot(d.x - z.x, d.y - z.y) <= 72
    );
    const fogMul = inFog ? 0.42 : 1;
    const barMul = nearBarricade ? 0.25 : 1;
    const step = Math.min(dtSec, 1.5) * zSpeed * fogMul * barMul;

    // Tank zombies can bash down closed doors
    if (
      z.variant === 'tank' &&
      closedRooms &&
      closedRooms.size > 0 &&
      z.roomId &&
      closedRooms.has(z.roomId) &&
      now - (z.lastDoorBashAt ?? 0) >= 6000
    ) {
      z.lastDoorBashAt = now;
      if (!bashedRooms.includes(z.roomId)) bashedRooms.push(z.roomId);
    }

    // Barricade takes hits from nearby zombie
    if (nearBarricade && now - z.lastAttackAt >= ZOMBIE_ATTACK_COOLDOWN_MS) {
      z.lastAttackAt = now;
      nearBarricade.hp = Math.max(0, nearBarricade.hp - (z.variant === 'tank' ? 2 : 1));
      if (nearBarricade.hp <= 0) {
        brokenDefenses.push({ ...nearBarricade });
      }
      continue;
    }

    // Find nearest living player on the ship
    let target: PlayerState | null = null;
    let bestDist = Infinity;
    for (const p of players) {
      if (p.isDead) continue;
      const hp = p.vitals?.hp ?? 100;
      if (hp <= 0) continue;
      const d = Math.hypot(p.x - z.x, p.y - z.y);
      if (d < bestDist) {
        bestDist = d;
        target = p;
      }
    }

    // Spitter zombies spit acid pools when reasonably close to a target
    if (
      z.variant === 'spitter' &&
      target &&
      bestDist <= 280 &&
      acidPools.length < 14 &&
      now - (z.lastSpitAt ?? 0) >= 8500
    ) {
      z.lastSpitAt = now;
      acidPools.push({
        id: `acid_${now}_${Math.floor(rng() * 9999)}`,
        x: Math.round(target.x + (rng() - 0.5) * 32),
        y: Math.round(target.y + (rng() - 0.5) * 32),
        radius: 56,
        expiresAt: now + 14_000,
      });
    }

    if (target && bestDist <= chaseRange) {
      const dx = target.x - z.x;
      const dy = target.y - z.y;
      z.facing = Math.atan2(dy, dx);

      if (bestDist <= ZOMBIE_ATTACK_RANGE) {
        z.stuckTicks = 0;
        if (now - z.lastAttackAt >= ZOMBIE_ATTACK_COOLDOWN_MS) {
          z.lastAttackAt = now;
          attacks.push({ playerId: target.id, zombieId: z.id, damage: zDamage });
        }
      } else if (step > 0) {
        const sameRoom = Boolean(z.roomId && target.roomId && z.roomId === target.roomId);
        const stuck = (z.stuckTicks ?? 0) >= 1;
        const needsPath = !sameRoom || stuck;

        if (needsPath) {
          const shouldRepath =
            !z.waypoints ||
            z.waypoints.length === 0 ||
            now >= (z.nextRepathAt ?? 0) ||
            z.targetRoomId !== target.roomId;
          if (shouldRepath) {
            const path = findShipPath(z.x, z.y, target.x, target.y);
            z.waypoints = path.length > 0 ? path : [];
            z.targetRoomId = target.roomId ?? null;
            z.nextRepathAt = now + 2200 + Math.floor(rng() * 1100);
          }

          if (z.waypoints && z.waypoints.length > 0) {
            const movedDist = moveAlongWaypoints(z, step);
            if (movedDist < step * 0.2) {
              z.stuckTicks = (z.stuckTicks ?? 0) + 1;
              z.waypoints = [];
              z.nextRepathAt = 0;
            } else {
              z.stuckTicks = 0;
            }
            continue;
          }
        }

        // Direct chase in same room (falls back to BFS next tick if blocked)
        const startX = z.x;
        const startY = z.y;
        const nx = (dx / bestDist) * Math.min(step, bestDist - 24);
        const ny = (dy / bestDist) * Math.min(step, bestDist - 24);
        const moved = moveWithCollision(z.x, z.y, nx, ny, ZOMBIE_RADIUS);
        z.x = Math.round(moved.x);
        z.y = Math.round(moved.y);
        z.roomId = getRoomAtPoint(z.x, z.y);

        const movedDist = Math.hypot(z.x - startX, z.y - startY);
        if (movedDist < step * 0.25) {
          z.stuckTicks = (z.stuckTicks ?? 0) + 1;
          z.nextRepathAt = 0;
          const path = findShipPath(z.x, z.y, target.x, target.y);
          if (path.length > 0) {
            z.waypoints = path;
            z.targetRoomId = target.roomId ?? null;
            z.nextRepathAt = now + 2500;
          }
        } else {
          z.stuckTicks = 0;
          if (sameRoom) z.waypoints = [];
        }
      }
    } else if (step > 0) {
      // Smart roaming: pick a different random room and travel through doorways & corridors
      if (!z.waypoints || z.waypoints.length === 0 || (z.stuckTicks ?? 0) >= 2) {
        const candidates = ROOMS.filter((r) => r.id !== z.roomId);
        if (candidates.length > 0) {
          const dest = candidates[Math.floor(rng() * candidates.length)];
          const path = findShipPath(z.x, z.y, dest.waypointX, dest.waypointY);
          if (path.length > 0) {
            z.waypoints = path;
            z.targetRoomId = dest.id;
            z.nextRepathAt = now + 8000;
            z.stuckTicks = 0;
          }
        }
      }

      if (z.waypoints && z.waypoints.length > 0) {
        const movedDist = moveAlongWaypoints(z, step * 0.8);
        if (movedDist < step * 0.15) {
          z.stuckTicks = (z.stuckTicks ?? 0) + 1;
          z.waypoints = [];
        } else {
          z.stuckTicks = 0;
        }
      } else {
        // Fallback gentle drift if path couldn't be computed
        const ang = z.facing + (rng() - 0.5) * 1.4;
        z.facing = ang;
        const moved = moveWithCollision(
          z.x,
          z.y,
          Math.cos(ang) * step * 0.45,
          Math.sin(ang) * step * 0.45,
          ZOMBIE_RADIUS
        );
        z.x = Math.round(moved.x);
        z.y = Math.round(moved.y);
        z.roomId = getRoomAtPoint(z.x, z.y);
      }
    }
  }

  // Remove broken barricades/turrets
  defenses = defenses.filter((d) => d.hp > 0);

  // Auto-turrets fire at nearest zombie in range
  for (const def of defenses) {
    if (def.kind !== 'turret') continue;
    if (now - (def.lastFiredAt ?? 0) < 1100) continue;
    let bestIdx = -1;
    let bestDist = 340;
    for (let zi = 0; zi < zombies.length; zi++) {
      const d = Math.hypot(zombies[zi].x - def.x, zombies[zi].y - def.y);
      if (d <= bestDist) {
        bestDist = d;
        bestIdx = zi;
      }
    }
    if (bestIdx >= 0) {
      def.lastFiredAt = now;
      const targetZ = zombies[bestIdx];
      targetZ.hp -= 1;
      const killed = targetZ.hp <= 0;
      turretShots.push({
        defenseId: def.id,
        fromX: def.x,
        fromY: def.y,
        toX: targetZ.x,
        toY: targetZ.y,
        killed,
      });
      if (killed) {
        zombiesDefeatedDelta += 1;
        scoreDelta += 35 + (targetZ.level ?? 1) * 5;
        zombies.splice(bestIdx, 1);
      }
    }
  }

  // Acid pool damage ticks against players standing in acid
  for (const p of players) {
    if (p.isDead) continue;
    const hitPool = acidPools.find((pool) => Math.hypot(p.x - pool.x, p.y - pool.y) <= pool.radius);
    if (hitPool) {
      attacks.push({ playerId: p.id, zombieId: hitPool.id, damage: 4, fromAcid: true });
    }
  }

  return {
    attacks,
    newlySpawnedZombies,
    zombiePrepTriggered,
    leveledUpNests,
    spreadNests,
    bashedRooms,
    brokenDefenses,
    turretShots,
    state: {
      ...workingState,
      crewScore: workingState.crewScore + scoreDelta,
      defenses,
      outbreak: {
        ...outbreak,
        active: nextNests.length > 0 || zombies.length > 0,
        nests: nextNests,
        zombies,
        zombiesDefeated: outbreak.zombiesDefeated + zombiesDefeatedDelta,
        maxNestLevel,
        acidPools,
        fogZones,
      },
    },
  };
}

export type SprayResult =
  | { ok: false; reason: 'out_of_range' | 'not_found' }
  | {
      ok: true;
      state: ShipHazardState;
      outcome: 'zombie_damaged' | 'zombie_killed' | 'nest_damaged' | 'nest_destroyed';
      outbreakCleared: boolean;
      roomId?: RoomId;
    };

/**
 * Applies weapon/antivirus damage from actor position onto a target nest or zombie.
 * Supports multi-HP zombies (Lv.3+) and variable weapon damage (`laser_rifle` = 2 dmg).
 * Destroying a nest removes all remaining zombies spawned by that nest.
 */
export function applyAntivirusSpray(
  state: ShipHazardState,
  actorX: number,
  actorY: number,
  targetKind: 'nest' | 'zombie',
  targetId: string,
  maxRange = SPRAY_RANGE,
  damage = 1
): SprayResult {
  const outbreak = state.outbreak ?? createInitialOutbreak();
  const safeDamage = Math.max(1, Math.round(damage));

  if (targetKind === 'zombie') {
    const z = outbreak.zombies.find((item) => item.id === targetId);
    if (!z) return { ok: false, reason: 'not_found' };
    if (Math.hypot(actorX - z.x, actorY - z.y) > maxRange) {
      return { ok: false, reason: 'out_of_range' };
    }
    const nextHp = z.hp - safeDamage;
    if (nextHp > 0) {
      const zombies = outbreak.zombies.map((item) =>
        item.id === targetId ? { ...item, hp: nextHp } : item
      );
      return {
        ok: true,
        outcome: 'zombie_damaged',
        outbreakCleared: false,
        roomId: z.roomId ?? undefined,
        state: {
          ...state,
          crewScore: state.crewScore + 15,
          outbreak: { ...outbreak, zombies },
        },
      };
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
        crewScore: state.crewScore + 45 + (z.level ?? 1) * 10,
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

  const nextHp = nest.hp - safeDamage;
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
        crewScore: state.crewScore + 150 + (nest.level ?? 1) * 35,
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
  dtSec: number,
  bladderDrainMul = 1
): { vitals: PlayerVitals; needsRespawn: boolean } {
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  const hungerDrain = (isMoving ? 0.52 : 0.34) * dtSec;
  const bladderDrain =
    (isMoving ? BLADDER_DRAIN_MOVE_PER_SEC : BLADDER_DRAIN_IDLE_PER_SEC) *
    dtSec *
    Math.max(0.2, Math.min(1.5, bladderDrainMul));
  const bladder = clamp((vitals.bladder ?? INITIAL_BLADDER) - bladderDrain);
  const staminaDelta = (isMoving ? -0.65 : 1.8) * dtSec - (bladder <= 15 ? 0.4 * dtSec : 0);

  const hunger = clamp(vitals.hunger - hungerDrain);
  const stamina = clamp(vitals.stamina + staminaDelta);
  let hp = vitals.hp;
  let morale = vitals.morale;

  // Starvation or dangerously low ship oxygen slowly drains HP
  if (hunger <= 0) {
    hp -= 1.8 * dtSec;
  }
  if (bladder <= 15 && typeof morale === 'number') {
    morale = clamp(morale - 0.25 * dtSec);
  }
  if (bladder <= 0) {
    hp -= 0.5 * dtSec;
  }
  if (oxygenLevel < 25) {
    hp -= 2.2 * dtSec;
  } else if (oxygenLevel < 45) {
    hp -= 0.7 * dtSec;
  } else if (hunger >= 60 && stamina >= 40 && bladder >= 20 && hp < 100) {
    // Gentle passive recovery when well-fed, comfortable & breathing clean air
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
        bladder: 85,
        antivirusCharges: vitals.antivirusCharges,
      },
    };
  }

  return {
    needsRespawn: false,
    vitals: {
      ...vitals,
      hp: Math.round(hp * 10) / 10,
      hunger: Math.round(hunger * 10) / 10,
      stamina: Math.round(stamina * 10) / 10,
      bladder: Math.round(bladder * 10) / 10,
      ...(typeof morale === 'number' ? { morale: Math.round(morale * 10) / 10 } : {}),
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
  let bladder = vitals.bladder ?? INITIAL_BLADDER;

  switch (missionType) {
    case 'cook':
      // Chef earns a small tasting boost; actual meals are added to Canteen stock (cookedMeals)
      hunger = clamp(hunger + 12);
      stamina = clamp(stamina + 10);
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
      bladder = 100;
      break;
    case 'rest_briefing':
      stamina = clamp(stamina + 45);
      hp = clamp(hp + 20);
      break;
    case 'lounge_coffee':
      // Resting in lounge restores stamina/morale only — no free food out of thin air!
      stamina = clamp(stamina + 25);
      break;
    case 'power_balance':
      stamina = clamp(stamina + 10);
      break;
    case 'craft_antivirus':
      antivirusCharges = clampSpray(antivirusCharges + 3);
      break;
    case 'sort_cargo':
      // Unpacked items go directly into shared ship stock
      stamina = clamp(stamina + 5);
      break;
    case 'hydro_harvest':
      // Raw veggies go into rations stockpile for the Chef to cook into meals
      hp = clamp(hp + 10);
      break;
    case 'gym_workout':
      stamina = clamp(stamina + 50);
      hp = clamp(hp + 22);
      break;
    default:
      break;
  }

  return { ...vitals, hp, hunger, stamina, bladder, antivirusCharges };
}
