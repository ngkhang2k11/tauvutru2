import { findShipPath } from './pathfinding';
import {
  BOARDING_BRIDGE,
  clampToWalkable,
  getRoomAtPoint,
  hasWallFreeLineOfSight,
  isPointOnBoardingBridge,
  isPositionClear,
  isProjectileWalkable,
  moveWithCollision,
} from './physics';
import { getRoomById } from './shipLayout';
import {
  awardRankPoints,
  buildBattleReport,
  bumpCounterRaidThreat,
  getRankForPoints,
  recordBattleContribution,
} from './crewProgress';
import {
  BRIDGE_CAPTURE_SECONDS,
  K8_BRIG_ZONE,
  MINE_BLAST_RADIUS,
  MINE_DAMAGE_HP,
  MINE_TRIGGER_RADIUS,
  addPrisonerToBrig,
  canEnemyShipSurrender,
  createDeployable,
  findBestCoverSpot,
  getWeaponStatsFromUpgrades,
  initializeBossFeatures,
  isEnemyRoomLockedByBlastDoor,
  isLineObscuredBySmoke,
  isNearBrigZone,
  isPointInsideCover,
  spawnRandomBoardingWeather,
} from './tacticalBoarding';
import {
  PLAYER_RADIUS,
  SHIP_SCALE,
  type BoardingProjectile,
  type BoardingState,
  type EnemyCrewRole,
  type EnemyCrewUnit,
  type EnemyShipState,
  type PlayerState,
  type RoomId,
  type ShipHazardState,
  type ShipResources,
  type ShipSide,
} from './types';

const S = (n: number) => Math.round(n * SHIP_SCALE);

/** Every AI and player has exactly 10 HP in close-quarters boarding combat. */
export const MAX_BOARDING_HP = 10;
export const HP_PER_PIP = 10; // Maps 10 HP <-> 100 vitals.hp cleanly

/**
 * Ship Entry/Exit Airlock Hatch (Cửa ra/vào tàu).
 * Positioned at the North end of east_spine — short walk from both Helm (Buồng lái) and Armory (Phòng vũ khí).
 */
export const SHIP_AIRLOCK = {
  /** Frame rectangle for rendering the heavy outer blast door */
  doorX: S(4990),
  doorY: S(128),
  doorW: S(170),
  doorH: S(108),
  /** Walkable spawn/portal center inside the top of east_spine */
  portalX: S(5075),
  portalY: S(286),
  /** Distance from portal where player can toggle/cross the airlock */
  interactRange: 230,
};

export const AIRLOCK_BRIDGE_LENGTH = S(260);
export const ENEMY_MEDBAY_REVIVE_SEC = 3.2;
export const ENEMY_REPAIR_DURATION_SEC = 7.5;
export const ENEMY_CARRY_RANGE = 115;
export const ENEMY_TREAT_RANGE = 135;
export const BOARDING_FIRE_RANGE = 420;
export const NANO_SHIELD_COOLDOWN_MS = 8000;

export const ENEMY_LOOT_ROOMS: Partial<
  Record<RoomId, { label: string; loot: Partial<ShipResources> & { ammo?: number; credits?: number } }>
> = {
  cargo_bay: { label: 'Kho hàng', loot: { rawOre: 3, supplyCrates: 2, spareParts: 2, credits: 35 } },
  armory: { label: 'Phòng vũ khí', loot: { ammo: 10, spareParts: 1, credits: 25 } },
  supply_dock: { label: 'Bến tiếp tế', loot: { supplyCrates: 2, rations: 4, medkits: 2, credits: 30 } },
  ore_refinery: { label: 'Lò điều chế', loot: { crystals: 3, engineOil: 3, spareParts: 2 } },
  medbay: { label: 'Phòng khám', loot: { medkits: 3, credits: 20 } },
  dining: { label: 'Phòng ăn', loot: { rations: 5, cookedMeals: 2 } },
  bio_lab: { label: 'Kháng virus', loot: { crystals: 2, medkits: 1, credits: 25 } },
  shuttle_bay: { label: 'Con thoi', loot: { engineOil: 2, spareParts: 2, credits: 40 } },
};

export const ENEMY_SABOTAGE_ROOMS: Partial<Record<RoomId, { label: string; hullDmg: number }>> = {
  main_engine: { label: 'Động cơ chính', hullDmg: 26 },
  electrical: { label: 'Phòng điện', hullDmg: 20 },
  shields: { label: 'Lá chắn', hullDmg: 22 },
  helm: { label: 'Buồng lái', hullDmg: 24 },
  turret: { label: 'Ụ pháo', hullDmg: 16 },
  zen_oxygen: { label: 'Lõi ô xi', hullDmg: 18 },
  aux_engine_1: { label: 'ĐC phụ 1', hullDmg: 12 },
  aux_engine_2: { label: 'ĐC phụ 2', hullDmg: 12 },
  aux_engine_3: { label: 'ĐC phụ 3', hullDmg: 12 },
  comms: { label: 'Liên lạc', hullDmg: 14 },
  water_plant: { label: 'Lọc nước', hullDmg: 12 },
};

const ENEMY_NAMES = [
  'Hắc Ưng',
  'Xích Quỷ',
  'Hỏa Lang',
  'Lưỡi Kiếm',
  'Tử Thần',
  'Báo Đen',
  'Sắt Đỏ',
  'Độc Nhãn',
  'Pháo Thủ Đỏ',
  'Bác Sĩ Đỏ',
  'Kỹ Sư Đỏ',
  'Thuyền Trưởng Địch',
];

const ENEMY_ROLES: EnemyCrewRole[] = [
  'counter_boarder',
  'counter_boarder',
  'engineer',
  'medic',
  'defender',
  'defender',
  'engineer',
  'medic',
  'defender',
  'defender',
  'defender',
  'defender',
];

const ENEMY_SPAWN_ROOMS: RoomId[] = [
  'armory',
  'helm',
  'lounge',
  'center_spine' as RoomId,
  'shields',
  'turret',
  'main_engine',
  'electrical',
  'medbay',
  'medbay',
  'cargo_bay',
  'helm',
];

export function createInitialBoardingState(): BoardingState {
  return {
    active: false,
    airlockOpen: false,
    phase: 'idle',
    startedAt: 0,
    enemyShip: null,
    projectiles: [],
    lootCollected: {},
    sabotageCount: 0,
    enemiesDownedCount: 0,
    alliesExtractedCount: 0,
  };
}

export function ensureBoardingState(hazards: ShipHazardState): BoardingState {
  if (!hazards.boarding) {
    hazards.boarding = createInitialBoardingState();
  }
  return hazards.boarding;
}

export function isNearAirlock(x: number, y: number): boolean {
  return (
    Math.hypot(x - SHIP_AIRLOCK.portalX, y - SHIP_AIRLOCK.portalY) <= SHIP_AIRLOCK.interactRange ||
    isPointOnBoardingBridge(x, y, 0)
  );
}

/** Ensures every unit's discrete 5 HP value is initialized in [0, 5]. */
export function getUnitHp5(p: Pick<PlayerState, 'hp5' | 'vitals' | 'isDowned' | 'isDead'>): number {
  if (p.isDead || p.isDowned) return 0;
  if (typeof p.hp5 === 'number' && Number.isFinite(p.hp5) && p.hp5 > 0) {
    return Math.max(1, Math.min(MAX_BOARDING_HP, Math.round(p.hp5)));
  }
  const rawHp = p.vitals?.hp ?? 100;
  return Math.max(1, Math.min(MAX_BOARDING_HP, Math.ceil(rawHp / HP_PER_PIP)));
}

export function syncVitalsFromHp5(p: PlayerState, hp5: number): void {
  const clamped = Math.max(0, Math.min(MAX_BOARDING_HP, Math.round(hp5)));
  p.hp5 = clamped;
  p.maxHp5 = MAX_BOARDING_HP;
  const cur = p.vitals ?? { hp: 100, hunger: 100, stamina: 100, antivirusCharges: 3 };
  p.vitals = { ...cur, hp: clamped * HP_PER_PIP };
}

/**
 * Splits friendly living AI between:
 * - `stay_behind`: ~40% (minimum 2–3, always prioritizing at least 1 doctor & 1 engineer/electrician) staying on Tàu K-8
 *   to keep repairing faults and caring for the ship during battle!
 * - `boarder`: remaining AI who follow the player across the airlock onto the enemy warship.
 */
export function assignFriendlyBoardingSquad(players: Iterable<PlayerState>): {
  stayBehindIds: string[];
  boarderIds: string[];
  promotedDoctorId?: string;
} {
  const livingBots: PlayerState[] = [];
  for (const p of players) {
    p.team = 'ally';
    p.shipId = 'k8';
    p.maxHp5 = MAX_BOARDING_HP;
    if (!p.isDead && !p.isDowned) {
      syncVitalsFromHp5(p, MAX_BOARDING_HP);
    } else {
      p.hp5 = 0;
    }
    if (!p.isBot) {
      p.boardingRole = 'boarder';
      continue;
    }
    if (!p.isDead) {
      livingBots.push(p);
    }
  }

  // Guarantee at least 1 living friendly AI serves as Doctor when war breaks out!
  let promotedDoctorId: string | undefined;
  const hasAiDoctor = livingBots.some((b) => b.job === 'doctor');
  if (!hasAiDoctor && livingBots.length > 0) {
    const candidate =
      livingBots.find(
        (b) =>
          b.job !== 'electrician' &&
          b.job !== 'mechanic' &&
          b.job !== 'zen_keeper' &&
          b.job !== 'shield_operator'
      ) ?? livingBots[0];
    candidate.job = 'doctor';
    promotedDoctorId = candidate.id;
  }

  const stayBehindCount =
    livingBots.length <= 2
      ? Math.min(1, livingBots.length)
      : livingBots.length <= 6
        ? Math.min(2, Math.max(1, livingBots.length - 3))
        : Math.min(
            Math.max(1, livingBots.length - 2),
            Math.max(2, Math.ceil(livingBots.length * 0.35))
          );
  // Prioritize keeping 1 doctor + technical crew on Tàu K-8!
  const sorted = [...livingBots].sort((a, b) => {
    const score = (bot: PlayerState) => {
      if (bot.job === 'doctor') return 100;
      if (bot.job === 'electrician' || bot.job === 'mechanic') return 80;
      if (bot.job === 'zen_keeper' || bot.job === 'shield_operator') return 65;
      if (bot.job === 'patroller' || bot.job === 'asteroid_breaker') return 10;
      return 35;
    };
    return score(b) - score(a);
  });

  const stayBehindIds: string[] = [];
  const boarderIds: string[] = [];
  let boarderSeq = 0;
  sorted.forEach((bot, idx) => {
    if (idx < stayBehindCount) {
      bot.boardingRole = 'stay_behind';
      bot.squadRole = 'caretaker';
      stayBehindIds.push(bot.id);
    } else {
      bot.boardingRole = 'boarder';
      // Guarantee Assault + Combat Medic even on smaller squads (0: assault, 1: medic, 2-3: assault, 4: medic, 5: guard, 6+: assault)
      bot.squadRole =
        boarderSeq === 1 || boarderSeq === 4
          ? 'medic'
          : boarderSeq === 5
            ? 'guard'
            : 'assault';
      boarderSeq++;
      boarderIds.push(bot.id);
    }
  });

  return { stayBehindIds, boarderIds, promotedDoctorId };
}

export function createEnemyShipCrew(desiredCount = 10): EnemyCrewUnit[] {
  const count = Math.max(6, Math.min(12, desiredCount));
  const crew: EnemyCrewUnit[] = [];
  for (let i = 0; i < count; i++) {
    const roomIdRaw = ENEMY_SPAWN_ROOMS[i % ENEMY_SPAWN_ROOMS.length];
    const room = getRoomById(roomIdRaw === ('center_spine' as RoomId) ? 'lounge' : roomIdRaw);
    const baseX = room ? room.waypointX : S(2770);
    const baseY = room ? room.waypointY : S(1540);
    const jx = baseX + ((i % 3) - 1) * 44;
    const jy = baseY + (Math.floor(i / 3) % 2 === 0 ? -24 : 24);
    const pos = clampToWalkable(jx, jy, baseX, baseY);
    crew.push({
      id: `enemy_${i + 1}`,
      name: ENEMY_NAMES[i % ENEMY_NAMES.length],
      colorId: i === count - 1 ? 'crimson' : i % 2 === 0 ? 'scarlet' : 'coral',
      role: ENEMY_ROLES[i % ENEMY_ROLES.length],
      shipId: 'enemy',
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      facing: Math.PI,
      roomId: getRoomAtPoint(pos.x, pos.y),
      isMoving: false,
      hp5: MAX_BOARDING_HP,
      maxHp5: MAX_BOARDING_HP,
      isDowned: false,
      carrierIds: [],
      carryingTargetId: null,
      targetRoomId: null,
      fireCd: 0.7 + Math.random() * 0.6,
      treatProgress: 0,
      repathAt: 0,
    });
  }
  if (crew.length > 0 && !crew.some((c) => c.role === 'medic')) {
    crew[0].role = 'medic';
  }
  if (crew.length > 1 && !crew.some((c) => c.role === 'engineer')) {
    crew[1].role = 'engineer';
  }
  return crew;
}

export const SURPRISE_AMBUSH_SHIP_NAMES = [
  'Tàu Đột Kích Hắc Ưng',
  'Chiến Hạm Phục Kích Xích Quỷ',
  'Bóng Ma Cướp Biển V-7',
  'Khu Trục Hạm Hỏa Lang',
  'Tàu Sát Thủ Đỏ K-9',
] as const;

const HOSTAGE_NAMES = [
  'Kỹ sư Minh',
  'Bác sĩ Lan',
  'Hoa tiêu Khôi',
  'Nhà khoa học An',
  'Thợ máy Bình',
];

const K8_RAID_CRITICAL_ROOMS: RoomId[] = ['electrical', 'main_engine', 'helm', 'shields'];

/** Fair delay before an enemy ship spontaneously ambushes K-8 (shorter when threat is high). */
export function getNextSurpriseAmbushDelayMs(
  counterRaidThreat = 0,
  isFirst = false,
  rng: () => number = Math.random
): number {
  const threatReduction = Math.min(55_000, Math.max(0, counterRaidThreat) * 550);
  if (isFirst) {
    return Math.round(90_000 + rng() * 35_000 - threatReduction * 0.35);
  }
  return Math.max(75_000, Math.round(145_000 + rng() * 55_000 - threatReduction));
}

export function createBoardingObjectives(
  hazards: ShipHazardState,
  isCounterRaid: boolean,
  isBoss: boolean,
  rng: () => number = Math.random
): NonNullable<BoardingState['objectives']> {
  const mainEngine = getRoomById('main_engine');
  const hostageRooms: RoomId[] = ['cargo_bay', 'medbay', 'armory'];
  const hRoomId = hostageRooms[Math.floor(rng() * hostageRooms.length)] ?? 'cargo_bay';
  const hRoom = getRoomById(hRoomId);
  const hostageName = HOSTAGE_NAMES[Math.floor(rng() * HOSTAGE_NAMES.length)] ?? 'Con tin K-8';

  const hasPrisoners = (hazards.prisoners?.length ?? 0) > 0;
  const k8RaidTarget: 'brig' | RoomId | null = isCounterRaid
    ? hasPrisoners
      ? 'brig'
      : K8_RAID_CRITICAL_ROOMS[Math.floor(rng() * K8_RAID_CRITICAL_ROOMS.length)] ?? 'electrical'
    : null;

  return {
    coreSabotage: {
      roomId: 'main_engine',
      x: mainEngine?.waypointX ?? S(560),
      y: mainEngine?.waypointY ?? S(1420),
      progressSec: 0,
      durationSec: isBoss ? 6 : 5,
      completed: false,
      rewardCredits: isBoss ? 150 : 90,
    },
    hostageRescue: {
      name: hostageName,
      roomId: hRoomId,
      x: (hRoom?.waypointX ?? S(2740)) + 48,
      y: (hRoom?.waypointY ?? S(2450)) - 20,
      progressSec: 0,
      durationSec: 4,
      rescued: false,
      rewardCredits: isBoss ? 120 : 80,
    },
    captainDowned: false,
    captainCaptured: false,
    k8RaidTarget,
    k8RaidProgressSec: 0,
    k8RaidDurationSec: hasPrisoners ? 7 : 8,
  };
}

export function dockEnemyShip(
  hazards: ShipHazardState,
  players: Iterable<PlayerState>,
  now: number,
  shipName = 'Chiến hạm Xích Quỷ',
  maxHullHp = 100,
  isBoss = false,
  isCounterRaid = false,
  isSurpriseAmbush = false
): { boarding: BoardingState; stayBehindIds: string[]; boarderIds: string[]; promotedDoctorId?: string } {
  const { stayBehindIds, boarderIds, promotedDoctorId } = assignFriendlyBoardingSquad(players);
  const crewCount = isBoss ? 12 : isCounterRaid ? 7 : Math.max(8, Math.min(12, boarderIds.length + 5));
  const crew = createEnemyShipCrew(crewCount);
  if (crew.length > 0 && !crew.some((c) => c.isCommander)) {
    const captain = crew[crew.length - 1];
    captain.isCommander = true;
    captain.name = isBoss ? 'Đại Đô Đốc Địch' : 'Thuyền Trưởng Địch';
    captain.colorId = 'crimson';
  }
  if (isCounterRaid) {
    // Counter-raid / surprise ambush squad pushes directly onto K-8!
    crew.forEach((en, idx) => {
      if (idx < 4) {
        en.role = 'counter_boarder';
        en.shipId = 'k8';
        en.x = SHIP_AIRLOCK.portalX + (idx % 2 === 0 ? -36 : 36);
        en.y = SHIP_AIRLOCK.portalY + 75 + Math.floor(idx / 2) * 44;
        en.roomId = getRoomAtPoint(en.x, en.y);
      }
    });
  }
  const enemyShip: EnemyShipState = {
    name: shipName,
    hullHp: isBoss ? Math.max(maxHullHp, 240) : maxHullHp,
    maxHullHp: isBoss ? Math.max(maxHullHp, 240) : maxHullHp,
    oxygenLevel: 100,
    powerLevel: 100,
    sabotagedRooms: [],
    lootedRooms: [],
    crew,
    repairProgress: {},
    isBoss,
    surrendered: false,
  };
  const boarding: BoardingState = {
    active: true,
    airlockOpen: isCounterRaid, // Counter-raid / surprise ambush breaches the airlock open!
    phase: isCounterRaid ? 'engaged' : 'prep',
    startedAt: now,
    enemyShip,
    projectiles: [],
    lootCollected: {},
    sabotageCount: 0,
    enemiesDownedCount: 0,
    alliesExtractedCount: 0,
    lastActionAt: now,
    deployables: [],
    bridgeCaptureProgress: 0,
    weather: null,
    nextWeatherAt: now + 20000,
    lastShotAt: {},
    magAmmo: {},
    reloadingUntil: {},
    isBossBattle: isBoss,
    isCounterRaid,
    isSurpriseAmbush,
    objectives: createBoardingObjectives(hazards, isCounterRaid, isBoss),
    battleStats: {},
    lastBattleReport: hazards.boarding?.lastBattleReport ?? null,
  };
  if (isBoss) {
    initializeBossFeatures(boarding);
  }
  hazards.boarding = boarding;
  return { boarding, stayBehindIds, boarderIds, promotedDoctorId };
}

export function getPlayerAttackProfile(player: Pick<PlayerState, 'inventory'>): {
  dmg: number;
  range: number;
  speed: number;
  color: string;
  spread?: number[];
} {
  const inv = player.inventory ?? [];
  if (inv.some((it) => it.type === 'laser_rifle' && it.durability > 0)) {
    return { dmg: 1, range: 430, speed: 780, color: '#38bdf8' };
  }
  if (inv.some((it) => it.type === 'plasma_sprayer' && it.durability > 0)) {
    return { dmg: 1, range: 260, speed: 620, color: '#a3e635', spread: [-0.12, 0, 0.12] };
  }
  return { dmg: 1, range: 165, speed: 520, color: '#7dd3fc' };
}

export function firePlayerBoardingAttack(
  boarding: BoardingState,
  player: PlayerState,
  angle: number | undefined,
  idGen: () => string,
  now = Date.now(),
  intelActive = false
): boolean {
  if (!boarding.active || !boarding.enemyShip || player.isDead || player.isDowned) return false;
  const upg = getWeaponStatsFromUpgrades(player.armoryUpgrades);
  if (!boarding.lastShotAt) boarding.lastShotAt = {};
  if (!boarding.magAmmo) boarding.magAmmo = {};
  if (!boarding.reloadingUntil) boarding.reloadingUntil = {};

  // Check reload & cooldown only if caller passes a live timestamp (> 0)
  const reloadUntil = boarding.reloadingUntil[player.id] ?? 0;
  if (reloadUntil > 0 && now < reloadUntil) return false;
  if (reloadUntil > 0 && now >= reloadUntil) {
    boarding.reloadingUntil[player.id] = 0;
    boarding.magAmmo[player.id] = upg.magSize;
  }
  const lastShot = boarding.lastShotAt[player.id] ?? 0;
  if (lastShot > 0 && now > lastShot && now - lastShot < upg.fireCdMs) return false;

  const curMag = boarding.magAmmo[player.id] ?? upg.magSize;
  if (curMag <= 0) {
    boarding.reloadingUntil[player.id] = now + upg.reloadMs;
    return false;
  }

  const shipId: ShipSide = player.shipId ?? 'k8';
  let aim = typeof angle === 'number' && Number.isFinite(angle) ? angle : player.facing;

  // Gentle auto-aim toward closest living enemy or turret on the same ship if player pressed Space without explicit angle
  if (typeof angle !== 'number') {
    let bestD = BOARDING_FIRE_RANGE;
    for (const en of boarding.enemyShip.crew) {
      if (en.isDowned || en.inBrig || en.shipId !== shipId) continue;
      const d = Math.hypot(en.x - player.x, en.y - player.y);
      if (d < bestD) {
        bestD = d;
        aim = Math.atan2(en.y - player.y, en.x - player.x);
      }
    }
    if (boarding.autoTurrets && shipId === 'enemy') {
      for (const tur of boarding.autoTurrets) {
        if (tur.destroyed) continue;
        const d = Math.hypot(tur.x - player.x, tur.y - player.y);
        if (d < bestD) {
          bestD = d;
          aim = Math.atan2(tur.y - player.y, tur.x - player.x);
        }
      }
    }
  }
  player.facing = aim;
  const profile = getPlayerAttackProfile(player);
  const angles = profile.spread ? profile.spread.map((off) => aim + off) : [aim];
  const rankBonus = getRankForPoints(player.rankPoints ?? 0).damageBonus;
  const dmg = profile.dmg + upg.bonusDmg + rankBonus + (intelActive && Math.random() < 0.25 ? 1 : 0);
  const spd = profile.speed * upg.speedMul;
  const pierce = upg.pierceChance > 0 && Math.random() < upg.pierceChance;
  for (const a of angles) {
    boarding.projectiles.push({
      id: idGen(),
      shipId,
      team: 'ally',
      ownerId: player.id,
      x: player.x + Math.cos(a) * 24,
      y: player.y + Math.sin(a) * 24,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      color: pierce ? '#fde047' : profile.color,
      dmg,
      life: Math.max(0.25, profile.range / spd),
      ...(pierce ? { pierceShield: true } : {}),
    });
  }
  boarding.lastShotAt[player.id] = now;
  const nextMag = curMag - 1;
  boarding.magAmmo[player.id] = nextMag;
  if (nextMag <= 0) {
    boarding.reloadingUntil[player.id] = now + upg.reloadMs;
  }
  if (boarding.phase !== 'surrendered') {
    boarding.phase = 'engaged';
  }
  return true;
}

export function applySabotageToEnemyRoom(
  boarding: BoardingState,
  roomId: RoomId
): { ok: boolean; reason?: string; hullDmg?: number; label?: string } {
  if (!boarding.active || !boarding.enemyShip) return { ok: false, reason: 'Chưa cập mạn tàu địch.' };
  const meta = ENEMY_SABOTAGE_ROOMS[roomId];
  if (!meta) return { ok: false, reason: 'Phòng này không có thiết bị trọng yếu để đánh phá.' };
  const lockedDoor = isEnemyRoomLockedByBlastDoor(boarding, roomId);
  if (lockedDoor) {
    return {
      ok: false,
      reason: `🔒 ${lockedDoor.label} còn khóa thép (${lockedDoor.hp}/${lockedDoor.maxHp} HP) — bắn phá cửa trước!`,
    };
  }
  if (boarding.enemyShip.sabotagedRooms.includes(roomId)) {
    return { ok: false, reason: `${meta.label} đã bị đánh phá rồi!` };
  }
  boarding.enemyShip.sabotagedRooms.push(roomId);
  boarding.enemyShip.repairProgress[roomId] = 0;
  boarding.enemyShip.hullHp = Math.max(0, boarding.enemyShip.hullHp - meta.hullDmg);
  if (roomId === 'zen_oxygen') {
    boarding.enemyShip.oxygenLevel = Math.max(20, boarding.enemyShip.oxygenLevel - 35);
  }
  if (roomId === 'electrical' || roomId === 'main_engine') {
    boarding.enemyShip.powerLevel = Math.max(20, boarding.enemyShip.powerLevel - 35);
  }
  boarding.sabotageCount += 1;
  boarding.phase = 'engaged';
  return { ok: true, hullDmg: meta.hullDmg, label: meta.label };
}

export function applyLootFromEnemyRoom(
  hazards: ShipHazardState,
  boarding: BoardingState,
  roomId: RoomId
): { ok: boolean; reason?: string; label?: string; loot?: Partial<ShipResources> & { ammo?: number; credits?: number } } {
  if (!boarding.active || !boarding.enemyShip) return { ok: false, reason: 'Chưa cập mạn tàu địch.' };
  const meta = ENEMY_LOOT_ROOMS[roomId];
  if (!meta) return { ok: false, reason: 'Phòng này không có kho đồ để cướp.' };
  if (boarding.enemyShip.lootedRooms.includes(roomId)) {
    return { ok: false, reason: `Đã cướp sạch ${meta.label} rồi!` };
  }
  boarding.enemyShip.lootedRooms.push(roomId);
  const res = hazards.resources;
  const l = meta.loot;
  res.rawOre = Math.min(99, res.rawOre + (l.rawOre ?? 0));
  res.crystals = Math.min(99, res.crystals + (l.crystals ?? 0));
  res.engineOil = Math.min(99, res.engineOil + (l.engineOil ?? 0));
  res.supplyCrates = Math.min(99, res.supplyCrates + (l.supplyCrates ?? 0));
  res.rations = Math.min(99, res.rations + (l.rations ?? 0));
  res.medkits = Math.min(99, res.medkits + (l.medkits ?? 0));
  res.cookedMeals = Math.min(99, (res.cookedMeals ?? 0) + (l.cookedMeals ?? 0));
  res.spareParts = Math.min(99, (res.spareParts ?? 0) + (l.spareParts ?? 0));
  if (l.ammo) {
    hazards.ammoCount = Math.min(99, hazards.ammoCount + l.ammo);
  }
  boarding.lootCollected = {
    rawOre: (boarding.lootCollected.rawOre ?? 0) + (l.rawOre ?? 0),
    crystals: (boarding.lootCollected.crystals ?? 0) + (l.crystals ?? 0),
    engineOil: (boarding.lootCollected.engineOil ?? 0) + (l.engineOil ?? 0),
    supplyCrates: (boarding.lootCollected.supplyCrates ?? 0) + (l.supplyCrates ?? 0),
    rations: (boarding.lootCollected.rations ?? 0) + (l.rations ?? 0),
    medkits: (boarding.lootCollected.medkits ?? 0) + (l.medkits ?? 0),
    spareParts: (boarding.lootCollected.spareParts ?? 0) + (l.spareParts ?? 0),
    ammo: (boarding.lootCollected.ammo ?? 0) + (l.ammo ?? 0),
    credits: (boarding.lootCollected.credits ?? 0) + (l.credits ?? 0),
  };
  boarding.phase = 'engaged';
  return { ok: true, label: meta.label, loot: l };
}

/**
 * Returns true if coordinates lie on the boarding bridge outside the main ship walkability grid.
 */
export function isStrandedOnBridge(x: number, y: number): boolean {
  return isPointOnBoardingBridge(x, y, 0) && !isPositionClear(x, y, PLAYER_RADIUS, null, false);
}

/**
 * Safely pulls any players standing on the boarding bridge outside the hull back inside K-8's airlock floor.
 */
export function rescueStrandedBridgePlayers(players: Iterable<PlayerState>): PlayerState[] {
  const rescued: PlayerState[] = [];
  for (const p of players) {
    if (!isStrandedOnBridge(p.x, p.y)) continue;
    const land = getShipAirlockLanding((Math.random() - 0.5) * 44, 18 + Math.random() * 28);
    p.x = land.x;
    p.y = land.y;
    p.vx = 0;
    p.vy = 0;
    p.isMoving = false;
    p.roomId = getRoomAtPoint(land.x, land.y);
    rescued.push(p);
  }
  return rescued;
}

/**
 * Retreats cleanly from boarding:
 * - Closes the airlock door
 * - Returns ALL friendly crew (including players & boarder AI) back to Tàu K-8
 * - Pulls anyone standing on the boarding bridge safely inside K-8's airlock floor
 * - Automatically extracts ALL injured/downed teammates directly into Tàu K-8's Medbay so doctors/AI can heal them!
 */
export function retreatFromBoarding(
  boarding: BoardingState,
  players: Iterable<PlayerState>,
  now: number
): { extractedDowned: PlayerState[]; returnedPlayers: PlayerState[]; victory: boolean } {
  const medbay = getRoomById('medbay');
  const extractedDowned: PlayerState[] = [];
  const returnedPlayers: PlayerState[] = [];
  const enemy = boarding.enemyShip;
  const enemiesLiving = enemy ? enemy.crew.filter((c) => !c.isDowned).length : 0;
  const victory = Boolean(enemy && (enemy.hullHp <= 0 || enemiesLiving === 0 || boarding.sabotageCount >= 3));

  let medOffset = 0;
  for (const p of players) {
    const wasOnEnemy = p.shipId === 'enemy';
    const wasOnBridge = isStrandedOnBridge(p.x, p.y);
    p.shipId = 'k8';
    p.boardingRole = undefined;
    if (p.isDowned && !p.isDead) {
      // Collect EVERY injured/downed teammate directly to K-8 Medbay for treatment!
      const tx = (medbay?.waypointX ?? S(2100)) + (medOffset % 3 - 1) * 40;
      const ty = (medbay?.waypointY ?? S(1220)) + Math.floor(medOffset / 3) * 38;
      medOffset++;
      const clamped = clampToWalkable(tx, ty, medbay?.waypointX, medbay?.waypointY);
      p.x = clamped.x;
      p.y = clamped.y;
      p.roomId = getRoomAtPoint(clamped.x, clamped.y);
      p.carrierIds = [];
      p.isMoving = false;
      extractedDowned.push(p);
      returnedPlayers.push(p);
    } else if (wasOnEnemy || wasOnBridge) {
      const clamped = clampToWalkable(
        SHIP_AIRLOCK.portalX + (Math.random() - 0.5) * 60,
        SHIP_AIRLOCK.portalY + 45 + Math.random() * 50,
        SHIP_AIRLOCK.portalX,
        SHIP_AIRLOCK.portalY
      );
      p.x = clamped.x;
      p.y = clamped.y;
      p.vx = 0;
      p.vy = 0;
      p.roomId = getRoomAtPoint(clamped.x, clamped.y);
      p.isMoving = false;
      returnedPlayers.push(p);
    }
  }

  boarding.alliesExtractedCount = extractedDowned.length;
  boarding.active = false;
  boarding.airlockOpen = false;
  boarding.phase = victory ? 'victory' : 'retreated';
  boarding.projectiles = [];
  boarding.lastActionAt = now;
  buildBattleReport(
    boarding,
    victory ? 'victory' : 'retreated',
    now,
    () => `rep_${now}_${Math.floor(Math.random() * 10000)}`,
    0
  );
  boarding.lastSummary = victory
    ? `Thắng lợi! Phá ${boarding.sabotageCount} trạm · Hạ ${boarding.enemiesDownedCount} địch · Thu ${extractedDowned.length} đồng đội bị thương về Y tế.`
    : `Đã rút về Tàu K-8! Thu ${extractedDowned.length} đồng đội bị thương về Phòng khám chữa trị.`;
  boarding.enemyShip = null;

  return { extractedDowned, returnedPlayers, victory };
}

/**
 * Only the attacking ship may retreat; defending against a counter-raid or surprise ambush cannot retreat.
 */
export function canRetreatFromBoarding(boarding: BoardingState | null | undefined): boolean {
  return Boolean(boarding?.active && !boarding.isCounterRaid && !boarding.isSurpriseAmbush);
}

/**
 * Evaluates whether the attacking enemy AI squad has taken too many casualties
 * or is too heavily outnumbered to keep pushing relentlessly onto Tàu K-8.
 */
export function shouldEnemyAttackersRetreat(
  boarding: BoardingState,
  allAllies: Iterable<PlayerState>
): {
  shouldRetreat: boolean;
  livingEnemies: number;
  initialEnemies: number;
  livingOnK8: number;
  livingAllies: number;
} {
  const enemy = boarding.enemyShip;
  if (!boarding.active || !enemy || enemy.surrendered) {
    return { shouldRetreat: false, livingEnemies: 0, initialEnemies: 0, livingOnK8: 0, livingAllies: 0 };
  }
  const initialEnemies = enemy.crew.length;
  const living = enemy.crew.filter((c) => !c.isDowned && !c.inBrig);
  const livingEnemies = living.length;
  const livingOnK8 = living.filter((c) => c.shipId === 'k8').length;
  const allies = Array.from(allAllies).filter((a) => !a.isDead && !a.isDowned);
  const livingAllies = allies.length;
  const livingK8Allies = allies.filter((a) => (a.shipId ?? 'k8') === 'k8').length;
  const hullRatio = enemy.hullHp / Math.max(1, enemy.maxHullHp);
  const losses = Math.max(0, initialEnemies - livingEnemies);

  if (livingEnemies === 0) {
    return { shouldRetreat: false, livingEnemies, initialEnemies, livingOnK8, livingAllies };
  }

  const severelyDepleted = initialEnemies >= 3 && livingEnemies <= Math.max(1, Math.floor(initialEnemies * 0.35));
  const outnumberedFinalFew = livingEnemies <= 2 && livingAllies >= livingEnemies + 2;
  const counterRaidBroken =
    Boolean(boarding.isCounterRaid) &&
    (hullRatio <= 0.3 ||
      (livingOnK8 > 0 && livingOnK8 <= 2 && livingK8Allies >= livingOnK8 + 2) ||
      (losses >= 3 && livingEnemies <= Math.ceil(initialEnemies * 0.5)));

  return {
    shouldRetreat: Boolean(boarding.enemyRetreating || severelyDepleted || outnumberedFinalFew || counterRaidBroken),
    livingEnemies,
    initialEnemies,
    livingOnK8,
    livingAllies,
  };
}

/**
 * Starts a physical evacuation ('retreating') instead of instantly teleporting teammates back to K-8.
 * If no allies remain on the enemy ship, finalizes the retreat immediately.
 */
export function beginBoardingRetreat(
  boarding: BoardingState,
  players: Iterable<PlayerState>,
  now: number
): {
  ok: boolean;
  reason?: string;
  started?: boolean;
  immediateResult?: { extractedDowned: PlayerState[]; returnedPlayers: PlayerState[]; victory: boolean };
  remainingOnEnemyCount: number;
  downedOnEnemyCount: number;
} {
  if (!canRetreatFromBoarding(boarding)) {
    return {
      ok: false,
      reason: 'Bên đang bị tấn công không thể rút lui!',
      remainingOnEnemyCount: 0,
      downedOnEnemyCount: 0,
    };
  }
  const allPlayers = Array.from(players);
  const onEnemy = allPlayers.filter((p) => !p.isDead && p.shipId === 'enemy');
  const downedOnEnemy = onEnemy.filter((p) => p.isDowned);
  if (onEnemy.length === 0) {
    const immediateResult = retreatFromBoarding(boarding, allPlayers, now);
    return {
      ok: true,
      immediateResult,
      remainingOnEnemyCount: 0,
      downedOnEnemyCount: 0,
    };
  }
  if (boarding.phase !== 'retreating') {
    boarding.phase = 'retreating';
    boarding.retreatStartedAt = now;
  }
  boarding.airlockOpen = true;
  boarding.lastActionAt = now;
  return {
    ok: true,
    started: true,
    remainingOnEnemyCount: onEnemy.length,
    downedOnEnemyCount: downedOnEnemy.length,
  };
}

/**
 * Returns a perpendicular dodge vector if an incoming opposing projectile on the same ship is heading close.
 */
function computeProjectileDodgeVector(
  projectiles: BoardingState['projectiles'],
  shipId: ShipSide,
  incomingTeam: 'ally' | 'enemy',
  x: number,
  y: number
): { dx: number; dy: number } | null {
  for (const pr of projectiles) {
    if (pr.shipId !== shipId || pr.team !== incomingTeam) continue;
    const rx = x - pr.x;
    const ry = y - pr.y;
    const dist = Math.hypot(rx, ry);
    if (dist > 170 || dist < 6) continue;
    const spd = Math.hypot(pr.vx, pr.vy);
    if (spd < 10) continue;
    const dot = (rx * pr.vx + ry * pr.vy) / (dist * spd);
    if (dot < 0.72) continue; // not aimed near this unit
    // Perpendicular sidestep away from the projectile line
    const cross = pr.vx * ry - pr.vy * rx;
    const sign = cross >= 0 ? 1 : -1;
    return {
      dx: (-pr.vy / spd) * sign * 95,
      dy: (pr.vx / spd) * sign * 95,
    };
  }
  return null;
}

/**
 * Keeps squadmates spaced out in a firing line instead of bunching onto one spot.
 */
function computeSquadSeparation(
  mates: { id: string; x: number; y: number; shipId?: ShipSide; isDowned?: boolean }[],
  selfId: string,
  shipId: ShipSide,
  x: number,
  y: number
): { dx: number; dy: number } {
  let sx = 0;
  let sy = 0;
  for (const m of mates) {
    if (m.id === selfId || m.isDowned || (m.shipId ?? 'k8') !== shipId) continue;
    const dx = x - m.x;
    const dy = y - m.y;
    const d = Math.hypot(dx, dy);
    if (d > 1 && d < 54) {
      const push = (54 - d) / 54;
      sx += (dx / d) * push * 42;
      sy += (dy / d) * push * 42;
    }
  }
  return { dx: sx, dy: sy };
}

/**
 * Walkable landing position strictly inside the ship's airlock floor so newly crossed
 * units never spawn stranded outside the BFS walkability grid on the boarding bridge.
 */
function getShipAirlockLanding(offsetX = 0, offsetY = 12): { x: number; y: number } {
  return clampToWalkable(
    SHIP_AIRLOCK.portalX + offsetX,
    SHIP_AIRLOCK.portalY + offsetY,
    SHIP_AIRLOCK.portalX,
    SHIP_AIRLOCK.portalY
  );
}

/**
 * Picks a clear, walkable spot around an anchor (e.g., player or target) so AI avoids
 * aiming into walls/corners when flanking or following the player.
 */
function resolveClearOffsetSpot(
  anchorX: number,
  anchorY: number,
  preferredAngle: number,
  distance: number
): { x: number; y: number } {
  const angleOffsets = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, -(3 * Math.PI) / 4, Math.PI];
  for (const off of angleOffsets) {
    const a = preferredAngle + off;
    const tx = anchorX + Math.cos(a) * distance;
    const ty = anchorY + Math.sin(a) * distance;
    if (isPositionClear(tx, ty, PLAYER_RADIUS, null, false)) {
      return { x: tx, y: ty };
    }
  }
  return clampToWalkable(anchorX, anchorY, anchorX, anchorY, false);
}

function stepUnitToward(
  u: { x: number; y: number; vx: number; vy: number; facing: number; isMoving: boolean; roomId: RoomId | null; repathAt: number; waypoints?: { x: number; y: number }[] },
  goalX: number,
  goalY: number,
  speed: number,
  dtSec: number,
  now: number,
  allowBridge = false
): void {
  const dist = Math.hypot(goalX - u.x, goalY - u.y);
  if (dist <= (allowBridge ? 4 : 20)) {
    u.vx = 0;
    u.vy = 0;
    u.isMoving = false;
    return;
  }

  // Safety guard: if a unit is currently on the boarding bridge outside the main ship grid
  // and isn't actively crossing out toward the far end, bring it cleanly inside the airlock floor first.
  const onBridgeOutsideGrid =
    isPointOnBoardingBridge(u.x, u.y, 0) && !isPositionClear(u.x, u.y, PLAYER_RADIUS, null, false);
  if (onBridgeOutsideGrid && !allowBridge) {
    const entryX = BOARDING_BRIDGE.centerX;
    const entryY = SHIP_AIRLOCK.portalY;
    const edx = entryX - u.x;
    const edy = entryY - u.y;
    const ed = Math.hypot(edx, edy);
    if (ed > 2) {
      const step = Math.min(ed, speed * dtSec);
      const moved = moveWithCollision(u.x, u.y, (edx / ed) * step, (edy / ed) * step, PLAYER_RADIUS, null, true);
      u.vx = (edx / ed) * speed;
      u.vy = (edy / ed) * speed;
      u.facing = Math.atan2(edy, edx);
      u.isMoving = Math.hypot(moved.x - u.x, moved.y - u.y) > 0.3;
      u.x = moved.x;
      u.y = moved.y;
      u.roomId = getRoomAtPoint(moved.x, moved.y);
      u.waypoints = undefined;
      u.repathAt = 0;
      return;
    }
  }

  // Direct straight line along the open boarding bridge (outside main ship BFS grid)
  if (allowBridge && (isPointOnBoardingBridge(u.x, u.y, 0) || isPointOnBoardingBridge(goalX, goalY, 0))) {
    const dx = goalX - u.x;
    const dy = goalY - u.y;
    const d = Math.hypot(dx, dy);
    if (d <= 2) {
      u.isMoving = false;
      return;
    }
    const step = Math.min(d, speed * dtSec);
    const moved = moveWithCollision(u.x, u.y, (dx / d) * step, (dy / d) * step, PLAYER_RADIUS, null, true);
    u.vx = (dx / d) * speed;
    u.vy = (dy / d) * speed;
    u.facing = Math.atan2(dy, dx);
    u.isMoving = Math.hypot(moved.x - u.x, moved.y - u.y) > 0.3;
    u.x = moved.x;
    u.y = moved.y;
    u.roomId = getRoomAtPoint(moved.x, moved.y);
    return;
  }

  if (!u.waypoints || u.waypoints.length === 0 || now >= u.repathAt) {
    const path = findShipPath(u.x, u.y, goalX, goalY);
    u.waypoints = path.length > 0 ? path : [{ x: goalX, y: goalY }];
    u.repathAt = now + 1150 + Math.random() * 400;
  }
  while (u.waypoints.length > 1 && Math.hypot(u.waypoints[0].x - u.x, u.waypoints[0].y - u.y) <= 32) {
    u.waypoints.shift();
  }
  const wp = u.waypoints[0] ?? { x: goalX, y: goalY };
  const dx = wp.x - u.x;
  const dy = wp.y - u.y;
  const d = Math.hypot(dx, dy);
  if (d <= 2) {
    u.isMoving = false;
    return;
  }
  const step = Math.min(d, speed * dtSec);
  const baseAngle = Math.atan2(dy, dx);
  let moved = moveWithCollision(
    u.x,
    u.y,
    Math.cos(baseAngle) * step,
    Math.sin(baseAngle) * step,
    PLAYER_RADIUS,
    null,
    allowBridge
  );
  let moveDist = Math.hypot(moved.x - u.x, moved.y - u.y);
  let usedAngle = baseAngle;

  // Corner-unstick whisker steering: if blocked by a wall corner or prop, slide around it cleanly
  if (moveDist < Math.min(1.2, step * 0.28)) {
    const whiskerOffsets = [0.65, -0.65, 1.25, -1.25, 1.85, -1.85];
    let bestMoved = moved;
    let bestDist = moveDist;
    for (const off of whiskerOffsets) {
      const ang = baseAngle + off;
      const cand = moveWithCollision(
        u.x,
        u.y,
        Math.cos(ang) * step,
        Math.sin(ang) * step,
        PLAYER_RADIUS,
        null,
        allowBridge
      );
      const cd = Math.hypot(cand.x - u.x, cand.y - u.y);
      if (cd > bestDist + 0.25) {
        bestDist = cd;
        bestMoved = cand;
        usedAngle = ang;
      }
    }
    moved = bestMoved;
    moveDist = bestDist;
    u.repathAt = 0; // Re-plan BFS path next tick around the obstacle
  }

  u.vx = Math.cos(usedAngle) * speed;
  u.vy = Math.sin(usedAngle) * speed;
  u.facing = usedAngle;
  u.isMoving = moveDist > 0.3;
  u.x = moved.x;
  u.y = moved.y;
  u.roomId = getRoomAtPoint(moved.x, moved.y);
}

interface FriendlyBotPathEntry {
  repathAt: number;
  waypoints?: { x: number; y: number }[];
  goalX: number;
  goalY: number;
  lastX: number;
  lastY: number;
}
const friendlyBotPaths = new Map<string, FriendlyBotPathEntry>();
const friendlyMedicCooldowns = new Map<string, number>();

function stepFriendlyBot(
  bot: PlayerState,
  goalX: number,
  goalY: number,
  speed: number,
  dtSec: number,
  now: number,
  allowBridge = false
): void {
  let entry = friendlyBotPaths.get(bot.id);
  const invalidated =
    !entry ||
    now < entry.repathAt - 3000 ||
    Math.hypot(entry.goalX - goalX, entry.goalY - goalY) > 95 ||
    Math.hypot(entry.lastX - bot.x, entry.lastY - bot.y) > 120;
  if (invalidated) {
    entry = { repathAt: 0, waypoints: undefined, goalX, goalY, lastX: bot.x, lastY: bot.y };
    friendlyBotPaths.set(bot.id, entry);
  }
  const prevX = bot.x;
  const prevY = bot.y;
  const proxy = {
    x: bot.x,
    y: bot.y,
    vx: bot.vx,
    vy: bot.vy,
    facing: bot.facing,
    isMoving: bot.isMoving,
    roomId: bot.roomId,
    repathAt: entry!.repathAt,
    waypoints: entry!.waypoints,
  };
  stepUnitToward(proxy, goalX, goalY, speed, dtSec, now, allowBridge);
  const moved = Math.hypot(proxy.x - prevX, proxy.y - prevY);
  const distToGoal = Math.hypot(goalX - prevX, goalY - prevY);
  // If stuck on a corner, force a fresh BFS path next tick
  entry!.repathAt = moved < 0.8 && distToGoal > 24 ? 0 : proxy.repathAt;
  entry!.waypoints = proxy.waypoints;
  entry!.goalX = goalX;
  entry!.goalY = goalY;
  entry!.lastX = proxy.x;
  entry!.lastY = proxy.y;
  bot.x = proxy.x;
  bot.y = proxy.y;
  bot.vx = proxy.vx;
  bot.vy = proxy.vy;
  bot.facing = proxy.facing;
  bot.isMoving = proxy.isMoving;
  bot.roomId = proxy.roomId;
}

export interface BoardingTickEvents {
  movedPlayers: PlayerState[];
  downedPlayers: PlayerState[];
  damagedPlayers: PlayerState[];
  prisonerBotUpdates?: PlayerState[];
  bonusCredits?: number;
  bonusMorale?: number;
  retreatCompleted?: { extractedDowned: PlayerState[]; returnedPlayers: PlayerState[]; victory: boolean };
  events: string[];
}

/**
 * Ticks BOTH ships' boarding AI, enemy medbay carrying/reviving, enemy engineer fault repairs,
 * counter-boarding across the open airlock, friendly boarding squad actions, AI prisoner capture, objectives, and live 10-HP projectiles!
 */
export function tickBoardingSimulation(
  hazards: ShipHazardState,
  players: Map<string, PlayerState>,
  now: number,
  dtSec: number,
  idGen: () => string,
  busyRescueBotIds?: Set<string>,
  isLinkedPvp?: boolean
): BoardingTickEvents {
  const result: BoardingTickEvents = {
    movedPlayers: [],
    downedPlayers: [],
    damagedPlayers: [],
    prisonerBotUpdates: [],
    bonusCredits: 0,
    bonusMorale: 0,
    events: [],
  };
  const boarding = hazards.boarding;
  if (!boarding || !boarding.active || !boarding.enemyShip) return result;
  const enemyShip = boarding.enemyShip;
  const medbay = getRoomById('medbay');
  const enemyMedX = medbay?.waypointX ?? S(2100);
  const enemyMedY = medbay?.waypointY ?? S(1220);
  const enemySpeed = 162;

  const allAllies = Array.from(players.values()).filter((p) => !p.isDead);
  const k8OxygenLevel = hazards.oxygenLevel ?? 100;
  const k8OxygenEmergency = k8OxygenLevel < 48;
  const k8OxygenCritical = k8OxygenLevel < 28;

  // Evaluate whether enemy attackers should call a tactical squad retreat instead of dying stubbornly to the last unit
  const enemyRetreatEval = shouldEnemyAttackersRetreat(boarding, allAllies);
  if (enemyRetreatEval.shouldRetreat) {
    boarding.enemyRetreating = true;
    if (!boarding.enemyRetreatAnnounced) {
      boarding.enemyRetreatAnnounced = true;
      result.events.push(
        `🏳 Phe tấn công địch chỉ còn ${enemyRetreatEval.livingEnemies}/${enemyRetreatEval.initialEnemies} quân — bắt đầu rút lui chiến thuật!`
      );
    }
  }
  const enemySquadRetreating = Boolean(boarding.enemyRetreating && !enemyShip.surrendered);

  // 1. Tick ENEMY SHIP AI crew (focus-fire, captain aura, smoke/mines, flanking, active objective defense, medbay rescue!)
  const enemyCaptain = enemyShip.crew.find((c) => c.isCommander && !c.isDowned && !c.inBrig);
  const enemySquadAnchor =
    enemyCaptain ??
    enemyShip.crew.find((c) => !c.isDowned && c.shipId === 'enemy' && (c.role === 'defender' || c.role === 'counter_boarder'));
  const hasLivingEnemyEngineer = enemyShip.crew.some((c) => !c.isDowned && c.shipId === 'enemy' && c.role === 'engineer');
  const fallbackEnemyRepairerId =
    !hasLivingEnemyEngineer && enemyShip.sabotagedRooms.length > 0
      ? enemyShip.crew
          .filter((c) => !c.isDowned && c.shipId === 'enemy' && c.role === 'defender')
          .sort((a, b) => b.hp5 - a.hp5)[0]?.id ?? null
      : null;
  const enemyFocusTargetIds = new Set<string>();
  const allyFocusTargetIds = new Set<string>();
  if (!boarding.deployables) boarding.deployables = [];

  if (!isLinkedPvp) for (let ei = 0; ei < enemyShip.crew.length; ei++) {
    const en = enemyShip.crew[ei];
    if (en.isDowned) {
      en.vx = 0;
      en.vy = 0;
      en.isMoving = false;
      continue;
    }
    en.fireCd = Math.max(0, en.fireCd - dtSec);

    // Tactical target selection: prioritize objective capturers, medics, low-HP targets, and squad focus-fire!
    let bestAlly: PlayerState | null = null;
    let bestAllyDist = Infinity;
    let bestAllyScore = Infinity;
    let bestVisibleAlly: PlayerState | null = null;
    let bestVisibleDist = Infinity;
    let bestVisibleScore = Infinity;
    const obj = boarding.objectives;
    for (const al of allAllies) {
      if (al.isDowned || (al.shipId ?? 'k8') !== en.shipId) continue;
      const d = Math.hypot(al.x - en.x, al.y - en.y);
      const hpWeight = getUnitHp5(al) * 24;
      let roleBonus = 0;
      if (al.squadRole === 'medic') roleBonus -= 95;
      if (al.carryingEnemyId) roleBonus -= 85; // Stop prisoner escorts!
      if (al.shipId === 'enemy' && al.roomId === 'helm') roleBonus -= 120; // Stop bridge capture!
      if (obj && !obj.coreSabotage.completed && Math.hypot(al.x - obj.coreSabotage.x, al.y - obj.coreSabotage.y) <= 155) {
        roleBonus -= 120;
      }
      if (obj && !obj.hostageRescue.rescued && Math.hypot(al.x - obj.hostageRescue.x, al.y - obj.hostageRescue.y) <= 155) {
        roleBonus -= 90;
      }
      if (enemyFocusTargetIds.has(al.id)) roleBonus -= 65; // Coordinated focus fire!
      const score = d + hpWeight + roleBonus;
      if (score < bestAllyScore) {
        bestAllyScore = score;
        bestAlly = al;
        bestAllyDist = d;
      }
      if (
        d < BOARDING_FIRE_RANGE &&
        score < bestVisibleScore &&
        !isLineObscuredBySmoke(boarding.deployables, en.shipId, en.x, en.y, al.x, al.y, now) &&
        hasWallFreeLineOfSight(en.x, en.y, al.x, al.y, boarding.airlockOpen)
      ) {
        bestVisibleScore = score;
        bestVisibleAlly = al;
        bestVisibleDist = d;
      }
    }

    if (bestVisibleAlly) {
      enemyFocusTargetIds.add(bestVisibleAlly.id);
    }

    const nearCaptainAura =
      Boolean(enemyCaptain) &&
      enemyCaptain!.shipId === en.shipId &&
      Math.hypot(enemyCaptain!.x - en.x, enemyCaptain!.y - en.y) <= 260;

    if (bestVisibleAlly && en.fireCd <= 0 && !enemyShip.surrendered) {
      // Predictive lead shot aiming ahead of moving targets (tighter under Captain aura!)
      const leadT = Math.min(0.36, bestVisibleDist / 490);
      const tx = bestVisibleAlly.x + bestVisibleAlly.vx * leadT * 0.62;
      const ty = bestVisibleAlly.y + bestVisibleAlly.vy * leadT * 0.62;
      const spread = nearCaptainAura ? 0.05 : 0.09;
      const a = Math.atan2(ty - en.y, tx - en.x) + (Math.random() - 0.5) * spread;
      en.facing = a;
      boarding.projectiles.push({
        id: idGen(),
        shipId: en.shipId,
        team: 'enemy',
        ownerId: en.id,
        x: en.x + Math.cos(a) * 22,
        y: en.y + Math.sin(a) * 22,
        vx: Math.cos(a) * 500,
        vy: Math.sin(a) * 500,
        color: en.isCommander ? '#fb7185' : '#f87171',
        dmg: en.isCommander ? 2 : 1,
        life: 0.98,
      });
      const baseCd = (en.isCommander ? 0.65 : 0.8) + Math.random() * 0.35;
      en.fireCd = nearCaptainAura ? baseCd * 0.82 : baseCd;
      boarding.phase = 'engaged';
    }

    // Enemy tactical smoke bomb when critically low HP under fire or shielding a downed ally
    const activeEnemySmoke = boarding.deployables.filter((d) => d.team === 'enemy' && d.kind === 'smoke_bomb' && now < d.expiresAt).length;
    if (
      !enemyShip.surrendered &&
      activeEnemySmoke < 2 &&
      now >= (boarding.aiNextEnemySmokeAt ?? 0) &&
      bestVisibleAlly &&
      (en.hp5 <= 4 || Boolean(en.carryingTargetId))
    ) {
      boarding.deployables.push(createDeployable('smoke_bomb', en.shipId, 'enemy', en.id, en.x, en.y, now, idGen));
      boarding.aiNextEnemySmokeAt = now + 22_000;
      result.events.push(`💨 Lính địch ${en.name} ném bom khói che chắn chiến thuật!`);
    }

    // Enemy defenders plant tactical laser mines at key chokepoints (Bridge / Reactor Core / Airlock)
    const activeEnemyMines = boarding.deployables.filter((d) => d.team === 'enemy' && d.kind === 'laser_mine').length;
    if (
      !enemyShip.surrendered &&
      en.role === 'defender' &&
      en.shipId === 'enemy' &&
      activeEnemyMines < 2 &&
      now >= (boarding.aiNextEnemyMineAt ?? 0) &&
      (en.roomId === 'helm' || en.roomId === 'main_engine' || Math.hypot(en.x - SHIP_AIRLOCK.portalX, en.y - SHIP_AIRLOCK.portalY) < 280) &&
      bestAlly &&
      bestAllyDist > 120 &&
      bestAllyDist < 420
    ) {
      boarding.deployables.push(createDeployable('laser_mine', 'enemy', 'enemy', en.id, en.x, en.y, now, idGen));
      boarding.aiNextEnemyMineAt = now + 30_000;
      result.events.push(`⚠ Địch vừa gài mìn laser phòng thủ tại khoang tàu địch!`);
    }

    // Rescue duty: ANY healthy medic or nearby defender immediately rescues downed RED-named teammates in pairs!
    // Skip rescuing on K-8 while the attacking squad is retreating so raiders don't stay behind and get wiped.
    let targetDowned: EnemyCrewUnit | null = null;
    if (enemySquadRetreating && en.shipId === 'k8') {
      targetDowned = null;
    } else if (en.id === fallbackEnemyRepairerId && enemyShip.sabotagedRooms.length > 0) {
      targetDowned = null;
    } else if (en.carryingTargetId) {
      targetDowned = enemyShip.crew.find((c) => c.id === en.carryingTargetId && c.isDowned && c.shipId === en.shipId) ?? null;
      if (!targetDowned) en.carryingTargetId = null;
    } else if (en.role === 'medic' || en.role === 'defender' || en.role === 'counter_boarder') {
      let bestD = en.role === 'medic' ? 9999 : 900;
      for (const mate of enemyShip.crew) {
        if (!mate.isDowned || mate.id === en.id || mate.shipId !== en.shipId) continue;
        if (mate.carrierIds.length >= 2) continue;
        const d = Math.hypot(mate.x - en.x, mate.y - en.y);
        if (d < bestD) {
          bestD = d;
          targetDowned = mate;
        }
      }
    }

    if (targetDowned) {
      if (targetDowned.roomId === 'medbay') {
        const dist = Math.hypot(targetDowned.x - en.x, targetDowned.y - en.y);
        if (dist <= ENEMY_TREAT_RANGE) {
          en.isMoving = false;
          targetDowned.treatProgress += dtSec;
          if (targetDowned.treatProgress >= ENEMY_MEDBAY_REVIVE_SEC) {
            targetDowned.isDowned = false;
            targetDowned.hp5 = MAX_BOARDING_HP;
            targetDowned.carrierIds = [];
            targetDowned.treatProgress = 0;
            en.carryingTargetId = null;
            result.events.push(`🚨 Phe địch đã cứu sống ${targetDowned.name} tại Phòng khám tàu địch (${MAX_BOARDING_HP}/${MAX_BOARDING_HP} HP)!`);
          }
          continue;
        }
        stepUnitToward(en, targetDowned.x, targetDowned.y, enemySpeed * 1.08, dtSec, now);
        continue;
      }

      if (!targetDowned.carrierIds.includes(en.id)) {
        const dist = Math.hypot(targetDowned.x - en.x, targetDowned.y - en.y);
        if (dist <= ENEMY_CARRY_RANGE && targetDowned.carrierIds.length < 2) {
          targetDowned.carrierIds.push(en.id);
          en.carryingTargetId = targetDowned.id;
        } else {
          stepUnitToward(en, targetDowned.x, targetDowned.y, enemySpeed * 1.08, dtSec, now);
          continue;
        }
      }

      // Carry downed teammate toward enemy Medbay! (2 carriers = fast!)
      const carrySpeed = targetDowned.carrierIds.length >= 2 ? enemySpeed * 0.92 : enemySpeed * 0.62;
      stepUnitToward(en, enemyMedX, enemyMedY, carrySpeed, dtSec, now);
      const pos = clampToWalkable(en.x - Math.cos(en.facing) * 18, en.y - Math.sin(en.facing) * 18, en.x, en.y);
      targetDowned.x = pos.x;
      targetDowned.y = pos.y;
      targetDowned.vx = 0;
      targetDowned.vy = 0;
      targetDowned.isMoving = false;
      targetDowned.roomId = getRoomAtPoint(pos.x, pos.y);
      continue;
    }

    // Enemy Medic also treats living injured teammates (missing HP, not just downed!)
    if (en.role === 'medic') {
      let injuredMate: EnemyCrewUnit | null = null;
      let lowestHp = MAX_BOARDING_HP;
      for (const mate of enemyShip.crew) {
        if (mate.id === en.id || mate.isDowned || mate.shipId !== en.shipId) continue;
        if (mate.hp5 < MAX_BOARDING_HP && mate.hp5 < lowestHp) {
          lowestHp = mate.hp5;
          injuredMate = mate;
        }
      }
      if (injuredMate) {
        const dInj = Math.hypot(injuredMate.x - en.x, injuredMate.y - en.y);
        if (dInj <= ENEMY_TREAT_RANGE) {
          en.isMoving = false;
          injuredMate.treatProgress += dtSec;
          if (injuredMate.treatProgress >= 2.2) {
            injuredMate.treatProgress = 0;
            injuredMate.hp5 = Math.min(MAX_BOARDING_HP, injuredMate.hp5 + 1);
            result.events.push(`🩺 Bác sĩ địch ${en.name} đã băng bó cho ${injuredMate.name} (${injuredMate.hp5}/${MAX_BOARDING_HP} HP)!`);
          }
          continue;
        }
        stepUnitToward(en, injuredMate.x, injuredMate.y, enemySpeed * 1.08, dtSec, now);
        continue;
      }
    }

    // Tactical retreat when critically low HP OR when the enemy attacking squad calls a retreat:
    // - Raiders on K-8 retreat back across the boarding bridge to their own ship!
    // - Low-HP units on the enemy ship retreat to Medbay (engineers retreat earlier at <= 4/10) until healed to >= 8/10!
    const needsRetreat =
      (enemySquadRetreating && en.shipId === 'k8') ||
      en.hp5 <= (en.role === 'engineer' ? 4 : 3) ||
      (en.roomId === 'medbay' && en.shipId === 'enemy' && en.hp5 < 8);
    if (needsRetreat) {
      if (en.shipId === 'k8') {
        const dAir = Math.hypot(SHIP_AIRLOCK.portalX - en.x, SHIP_AIRLOCK.portalY - en.y);
        if ((dAir <= 115 || isPointOnBoardingBridge(en.x, en.y, 0)) && !boarding.airlockOpen) {
          boarding.airlockOpen = true;
        }
        if (boarding.airlockOpen && en.y <= BOARDING_BRIDGE.crossY + 18 && Math.abs(en.x - BOARDING_BRIDGE.centerX) <= 75) {
          const land = getShipAirlockLanding(ei % 2 === 0 ? -24 : 24, 12);
          en.shipId = 'enemy';
          en.x = land.x;
          en.y = land.y;
          en.roomId = getRoomAtPoint(en.x, en.y);
          en.waypoints = undefined;
          result.events.push(
            enemySquadRetreating
              ? `↩ Lính địch ${en.name} đã rút lui qua cầu về tàu mẹ!`
              : `↩ Lính địch ${en.name} bị thương nặng, đã rút qua cầu về tàu địch!`
          );
          continue;
        }
        const nearDoor = boarding.airlockOpen && (dAir <= 130 || isPointOnBoardingBridge(en.x, en.y, 0));
        stepUnitToward(
          en,
          nearDoor ? BOARDING_BRIDGE.centerX : SHIP_AIRLOCK.portalX,
          nearDoor ? BOARDING_BRIDGE.crossY : SHIP_AIRLOCK.portalY,
          enemySpeed * (enemySquadRetreating ? 1.18 : 1.12),
          dtSec,
          now,
          nearDoor
        );
        continue;
      }
      if (en.roomId !== 'medbay') {
        stepUnitToward(en, enemyMedX, enemyMedY, enemySpeed * 1.08, dtSec, now);
        continue;
      }
      en.vx = 0;
      en.vy = 0;
      en.isMoving = false;
      continue;
    }

    // Engineer duty (or fallback defender if no engineer is alive): run to sabotaged rooms and repair them!
    if (
      (en.role === 'engineer' || en.id === fallbackEnemyRepairerId) &&
      enemyShip.sabotagedRooms.length > 0 &&
      en.shipId === 'enemy'
    ) {
      const targetRoomId = enemyShip.sabotagedRooms[0];
      const targetRoom = getRoomById(targetRoomId);
      if (targetRoom) {
        const d = Math.hypot(targetRoom.waypointX - en.x, targetRoom.waypointY - en.y);
        if (d <= 125) {
          en.isMoving = false;
          const prev = enemyShip.repairProgress[targetRoomId] ?? 0;
          const next = prev + dtSec;
          enemyShip.repairProgress[targetRoomId] = next;
          if (next >= ENEMY_REPAIR_DURATION_SEC) {
            enemyShip.sabotagedRooms = enemyShip.sabotagedRooms.filter((r) => r !== targetRoomId);
            delete enemyShip.repairProgress[targetRoomId];
            enemyShip.hullHp = Math.min(enemyShip.maxHullHp, enemyShip.hullHp + 10);
            result.events.push(`🔧 ${en.name} (tàu địch) đã sửa xong ${targetRoom.shortName}!`);
          }
          continue;
        }
        stepUnitToward(en, targetRoom.waypointX, targetRoom.waypointY, enemySpeed * 0.98, dtSec, now);
        continue;
      }
    }

    // Counter-boarder duty: Walk across the connecting boarding bridge onto Tàu K-8 when squad is NOT retreating!
    if (en.role === 'counter_boarder' && !enemySquadRetreating && boarding.airlockOpen && en.shipId === 'enemy') {
      if (en.y <= BOARDING_BRIDGE.crossY + 18 && Math.abs(en.x - BOARDING_BRIDGE.centerX) <= 75) {
        const land = getShipAirlockLanding(ei % 2 === 0 ? -24 : 24, 12);
        en.shipId = 'k8';
        en.x = land.x;
        en.y = land.y;
        en.roomId = getRoomAtPoint(en.x, en.y);
        en.waypoints = undefined;
        result.events.push(`⚠ Lính địch ${en.name} đã đi qua cầu đổ bộ vào Tàu K-8!`);
        continue;
      }
      const nearDoor = Math.hypot(SHIP_AIRLOCK.portalX - en.x, SHIP_AIRLOCK.portalY - en.y) <= 130 || isPointOnBoardingBridge(en.x, en.y, 0);
      const gx = nearDoor ? BOARDING_BRIDGE.centerX : SHIP_AIRLOCK.portalX;
      const gy = nearDoor ? BOARDING_BRIDGE.crossY : SHIP_AIRLOCK.portalY;
      stepUnitToward(en, gx, gy, enemySpeed * 1.02, dtSec, now, nearDoor);
      continue;
    }

    // Surprise ambush / counter-raid objective push on K-8 (toward Brig or critical room when unblocked!)
    if (
      boarding.isCounterRaid &&
      en.role === 'counter_boarder' &&
      en.shipId === 'k8' &&
      boarding.objectives?.k8RaidTarget &&
      (!bestVisibleAlly || bestVisibleDist > 260)
    ) {
      const targetKey = boarding.objectives.k8RaidTarget;
      const targetRoom = targetKey === 'brig' ? null : getRoomById(targetKey);
      const tx = targetKey === 'brig' ? K8_BRIG_ZONE.centerX : (targetRoom?.waypointX ?? K8_BRIG_ZONE.centerX);
      const ty = targetKey === 'brig' ? K8_BRIG_ZONE.centerY : (targetRoom?.waypointY ?? K8_BRIG_ZONE.centerY);
      if (Math.hypot(tx - en.x, ty - en.y) > 70) {
        stepUnitToward(en, tx, ty, enemySpeed * 1.05, dtSec, now);
        continue;
      }
    }

    // Dodge incoming ally fire immediately when moving carefully in combat!
    const dodge = computeProjectileDodgeVector(boarding.projectiles, en.shipId, 'ally', en.x, en.y);
    if (dodge) {
      stepUnitToward(en, en.x + dodge.dx, en.y + dodge.dy, enemySpeed * 1.12, dtSec, now, boarding.airlockOpen && isPointOnBoardingBridge(en.x, en.y, 0));
      continue;
    }

    // Tactical cover & peek rhythm: tuck behind sandbags/consoles/crates and peek out to shoot!
    if (bestVisibleAlly ?? bestAlly) {
      const target = bestVisibleAlly ?? bestAlly!;
      const targetDist = bestVisibleAlly ? bestVisibleDist : bestAllyDist;
      const coverSpot = findBestCoverSpot(en.x, en.y, target.x, target.y, en.shipId, 240);
      if (coverSpot) {
        en.coverId = coverSpot.coverId;
        const cycleMs = 2800;
        const phase = (now + ei * 650) % cycleMs;
        const peeking = phase > 1400; // Hide 1.4s, peek & shoot 1.4s
        const gx = peeking ? coverSpot.peekX : coverSpot.hideX;
        const gy = peeking ? coverSpot.peekY : coverSpot.hideY;
        stepUnitToward(en, gx, gy, enemySpeed * 0.96, dtSec, now);
        continue;
      }
      const sep = computeSquadSeparation(enemyShip.crew, en.id, en.shipId, en.x, en.y);
      const ideal = en.role === 'medic' ? 270 : 215;
      const toAllyAngle = Math.atan2(target.y - en.y, target.x - en.x);
      // Coordinated pincer flank: even/odd units split left & right to create crossfire!
      const pincerSign = ei % 2 === 0 ? 1 : -1;
      const strafeDir = pincerSign * (Math.floor(now / 1800) % 2 === 0 ? 1 : -1);
      if (targetDist > ideal + 45) {
        const flankAngle = toAllyAngle + pincerSign * 0.48;
        const gx = en.x + Math.cos(flankAngle) * 140 + sep.dx;
        const gy = en.y + Math.sin(flankAngle) * 140 + sep.dy;
        stepUnitToward(en, gx, gy, enemySpeed * 0.98, dtSec, now);
      } else if (targetDist < ideal - 65) {
        const backX = en.x - Math.cos(toAllyAngle) * 125 + Math.cos(toAllyAngle + Math.PI / 2) * 80 * strafeDir + sep.dx;
        const backY = en.y - Math.sin(toAllyAngle) * 125 + Math.sin(toAllyAngle + Math.PI / 2) * 80 * strafeDir + sep.dy;
        stepUnitToward(en, backX, backY, enemySpeed * 0.98, dtSec, now);
      } else {
        const sx = en.x + Math.cos(toAllyAngle + Math.PI / 2) * 115 * strafeDir + sep.dx;
        const sy = en.y + Math.sin(toAllyAngle + Math.PI / 2) * 115 * strafeDir + sep.dy;
        stepUnitToward(en, sx, sy, enemySpeed * 0.88, dtSec, now);
      }
      continue;
    }

    // Active objective defense: intercept Bridge capture, Reactor Core sabotage, Hostage rescue, or sabotaged rooms!
    if ((en.role === 'defender' || en.isCommander) && en.shipId === 'enemy') {
      let defendX: number | null = null;
      let defendY: number | null = null;
      if ((boarding.bridgeCaptureProgress ?? 0) > 0.2) {
        const helm = getRoomById('helm');
        defendX = helm?.waypointX ?? null;
        defendY = helm?.waypointY ?? null;
      } else if (boarding.objectives && !boarding.objectives.coreSabotage.completed && boarding.objectives.coreSabotage.progressSec > 0.2) {
        defendX = boarding.objectives.coreSabotage.x;
        defendY = boarding.objectives.coreSabotage.y;
      } else if (boarding.objectives && !boarding.objectives.hostageRescue.rescued && boarding.objectives.hostageRescue.progressSec > 0.2) {
        defendX = boarding.objectives.hostageRescue.x;
        defendY = boarding.objectives.hostageRescue.y;
      } else if (enemyShip.sabotagedRooms.length > 0) {
        const sRoom = getRoomById(enemyShip.sabotagedRooms[0]);
        defendX = sRoom?.waypointX ?? null;
        defendY = sRoom?.waypointY ?? null;
      }
      if (defendX !== null && defendY !== null && Math.hypot(defendX - en.x, defendY - en.y) > 90) {
        stepUnitToward(en, defendX, defendY, enemySpeed * 1.04, dtSec, now);
        continue;
      }
    }

    // Hold still briefly inside medbay while an enemy medic is bandaging wounds
    if (en.hp5 < MAX_BOARDING_HP && en.role !== 'medic' && en.roomId === 'medbay') {
      const medicTreating = enemyShip.crew.some(
        (m) => m.role === 'medic' && !m.isDowned && m.shipId === en.shipId && Math.hypot(m.x - en.x, m.y - en.y) <= ENEMY_TREAT_RANGE + 20
      );
      if (medicTreating) {
        en.vx = 0;
        en.vy = 0;
        en.isMoving = false;
        continue;
      }
    }

    // Squad patrol grouping: follow the squad leader in loose formation so enemies travel in groups!
    if (enemySquadAnchor && enemySquadAnchor.id !== en.id && en.shipId === 'enemy') {
      const dLead = Math.hypot(enemySquadAnchor.x - en.x, enemySquadAnchor.y - en.y);
      if (dLead > 160 && (en.role === 'defender' || en.role === 'counter_boarder')) {
        const offAngle = (ei * 1.9);
        stepUnitToward(
          en,
          enemySquadAnchor.x + Math.cos(offAngle) * 68,
          enemySquadAnchor.y + Math.sin(offAngle) * 68,
          enemySpeed * 0.85,
          dtSec,
          now
        );
        continue;
      }
    }

    const patrolRoomId: RoomId = en.targetRoomId ?? (['helm', 'armory', 'lounge', 'main_engine', 'shields', 'cargo_bay'][Math.floor(Math.random() * 6)] as RoomId);
    const patrolRoom = getRoomById(patrolRoomId);
    if (patrolRoom) {
      if (Math.hypot(patrolRoom.waypointX - en.x, patrolRoom.waypointY - en.y) <= 65) {
        en.targetRoomId = undefined;
      } else {
        en.targetRoomId = patrolRoomId;
        stepUnitToward(en, patrolRoom.waypointX, patrolRoom.waypointY, enemySpeed * 0.76, dtSec, now);
      }
    }
  }

  // 2. Friendly BOARDER bots — SMART SQUAD TACTICS + GUARANTEED RESCUE ACROSS THE AIRLOCK!
  const isRetreating = boarding.phase === 'retreating';
  if (isRetreating) {
    boarding.airlockOpen = true;
  }
  const humanLeader = allAllies.find((a) => !a.isBot && !a.isDowned) ?? allAllies.find((a) => !a.isBot);
  const allyAnyOnEnemy = allAllies.some((a) => !a.isBot && a.shipId === 'enemy');
  const downedOnEnemy = allAllies
    .filter((a) => a.isDowned && a.shipId === 'enemy')
    .sort((a, b) => (a.isBot ? 1 : 0) - (b.isBot ? 1 : 0));
  const carryingAllyOnK8Ids = new Set<string>();
  for (const down of allAllies) {
    if (down.isDowned && !down.isDead && (down.shipId ?? 'k8') === 'k8') {
      for (const cid of down.carrierIds ?? []) {
        carryingAllyOnK8Ids.add(cid);
      }
    }
  }
  const friendlyRescueClaim = new Map<string, string>(); // botId -> downedId
  // Assign living friendly bots to rescue downed teammates on 'enemy'.
  // During a K-8 oxygen emergency, DO NOT send fresh rescuers from K-8 across the bridge (keep them alive to restore O₂!).
  for (const down of downedOnEnemy) {
    const maxForThisDowned = k8OxygenCritical ? 1 : 2;
    const rescuers = allAllies
      .filter((b) => {
        if (!b.isBot || b.isDowned || b.carryingEnemyId || friendlyRescueClaim.has(b.id)) return false;
        if (carryingAllyOnK8Ids.has(b.id) || busyRescueBotIds?.has(b.id)) return false;
        if (k8OxygenEmergency && (b.shipId ?? 'k8') === 'k8') return false;
        return b.shipId === 'enemy' || getUnitHp5(b) >= 4;
      })
      .sort((a, b) => {
        const aOnEnemy = a.shipId === 'enemy' ? 0 : 1;
        const bOnEnemy = b.shipId === 'enemy' ? 0 : 1;
        if (aOnEnemy !== bOnEnemy) return aOnEnemy - bOnEnemy;
        // Assault & medic squadmates prioritize carrying downed assault/fellow boarders together!
        const aBond = a.squadRole === down.squadRole ? -85 : a.squadRole === 'medic' ? -60 : a.squadRole === 'assault' ? -45 : 0;
        const bBond = b.squadRole === down.squadRole ? -85 : b.squadRole === 'medic' ? -60 : b.squadRole === 'assault' ? -45 : 0;
        return Math.hypot(a.x - down.x, a.y - down.y) + aBond - (Math.hypot(b.x - down.x, b.y - down.y) + bBond);
      })
      .slice(0, maxForThisDowned);
    for (const r of rescuers) {
      friendlyRescueClaim.set(r.id, down.id);
    }
  }

  // Pick a shared priority sabotage target room so the entire Assault squad pushes & wrecks the enemy ship together!
  const ASSAULT_SABOTAGE_ORDER: RoomId[] = [
    'main_engine',
    'helm',
    'shields',
    'electrical',
    'turret',
    'zen_oxygen',
    'comms',
    'aux_engine_1',
    'aux_engine_2',
    'aux_engine_3',
    'water_plant',
  ];
  const assaultTargetRoomId: RoomId | null =
    !enemyShip.surrendered
      ? ASSAULT_SABOTAGE_ORDER.find(
          (rid) =>
            Boolean(ENEMY_SABOTAGE_ROOMS[rid]) &&
            !enemyShip.sabotagedRooms.includes(rid) &&
            !isEnemyRoomLockedByBlastDoor(boarding, rid)
        ) ?? null
      : null;
  const assaultAnchor = allAllies.find(
    (a) =>
      a.isBot &&
      !a.isDowned &&
      a.boardingRole === 'boarder' &&
      (a.squadRole ?? 'assault') === 'assault' &&
      (a.shipId ?? 'k8') === 'enemy'
  );

  // Assign up to 2 living bots (not rescuing allies, not caretaker, healthy) to capture uncaptured downed enemies as prisoners!
  const livingEnemyCount = enemyShip.crew.filter((e) => !e.isDowned && !e.inBrig).length;
  const uncapturedDownedEnemies = enemyShip.crew.filter(
    (e) => e.isDowned && !e.inBrig && !e.capturedByPlayerId
  );
  const prisonerCaptureClaim = new Map<string, string>(); // botId -> enemyId
  const claimedPrisonerIds = new Set<string>();
  let activeBotCarriers = 0;
  for (const al of allAllies) {
    if (al.isBot && !al.isDowned && al.carryingEnemyId) {
      activeBotCarriers++;
      claimedPrisonerIds.add(al.carryingEnemyId);
    }
  }
  const maxBotPrisonerCarriers = enemyShip.surrendered || livingEnemyCount <= 2 ? 2 : 1;
  if (!isRetreating && uncapturedDownedEnemies.length > 0 && activeBotCarriers < maxBotPrisonerCarriers) {
    const slots = maxBotPrisonerCarriers - activeBotCarriers;
    const candidateBots = allAllies.filter(
      (b) =>
        b.isBot &&
        !b.isDowned &&
        !b.carryingEnemyId &&
        !friendlyRescueClaim.has(b.id) &&
        !carryingAllyOnK8Ids.has(b.id) &&
        !busyRescueBotIds?.has(b.id) &&
        b.squadRole !== 'caretaker' &&
        getUnitHp5(b) >= 5
    );
    let assigned = 0;
    for (const downEn of uncapturedDownedEnemies) {
      if (assigned >= slots) break;
      if (claimedPrisonerIds.has(downEn.id)) continue;
      // Only send a bot when on the same ship and either battle is calm or the enemy is very close
      const sameShipBots = candidateBots
        .filter((b) => (b.shipId ?? 'k8') === downEn.shipId && !prisonerCaptureClaim.has(b.id))
        .sort((a, b) => Math.hypot(a.x - downEn.x, a.y - downEn.y) - Math.hypot(b.x - downEn.x, b.y - downEn.y));
      const picker = sameShipBots[0];
      if (!picker) continue;
      const dist = Math.hypot(picker.x - downEn.x, picker.y - downEn.y);
      const safeToCapture =
        enemyShip.surrendered ||
        livingEnemyCount <= 2 ||
        downEn.shipId === 'k8' ||
        dist <= 260;
      if (!safeToCapture) continue;
      prisonerCaptureClaim.set(picker.id, downEn.id);
      claimedPrisonerIds.add(downEn.id);
      assigned++;
    }
  }

  let boarderIdx = 0;
  for (const bot of allAllies) {
    if (!bot.isBot || bot.isDowned) continue;
    const myIdx = boarderIdx++;
    const shipId: ShipSide = bot.shipId ?? 'k8';

    // Smart target selection: prioritize enemy medics, engineers, K-8 raiders, captain, low-HP, and squad focus-fire!
    let nearestEn: EnemyCrewUnit | null = null;
    let bestD = Infinity;
    let bestScore = Infinity;
    let visibleEn: EnemyCrewUnit | null = null;
    let visibleD = Infinity;
    let visibleScore = Infinity;
    for (const en of enemyShip.crew) {
      if (en.isDowned || en.inBrig || en.shipId !== shipId) continue;
      const d = Math.hypot(en.x - bot.x, en.y - bot.y);
      let roleBonus = 0;
      if (en.role === 'medic') roleBonus -= 110; // Cut off enemy healing/revives first!
      if (en.role === 'engineer') roleBonus -= 85;
      if (en.shipId === 'k8') roleBonus -= 120; // Protect K-8 immediately!
      if (en.isCommander && getUnitHp5(bot) >= 6) roleBonus -= 60;
      if (allyFocusTargetIds.has(en.id)) roleBonus -= 65; // Coordinated focus fire!
      const score = d + en.hp5 * 24 + roleBonus;
      if (score < bestScore) {
        bestScore = score;
        bestD = d;
        nearestEn = en;
      }
      if (
        d < BOARDING_FIRE_RANGE &&
        score < visibleScore &&
        !isLineObscuredBySmoke(boarding.deployables, shipId, bot.x, bot.y, en.x, en.y, now) &&
        hasWallFreeLineOfSight(bot.x, bot.y, en.x, en.y, boarding.airlockOpen)
      ) {
        visibleScore = score;
        visibleEn = en;
        visibleD = d;
      }
    }

    if (visibleEn) {
      allyFocusTargetIds.add(visibleEn.id);
    }

    if (visibleEn && !enemyShip.surrendered) {
      const fireChance = dtSec * (bot.squadRole === 'assault' ? 2.7 : 2.1);
      if (Math.random() < fireChance) {
        const leadT = Math.min(0.32, visibleD / 540);
        const tx = visibleEn.x + visibleEn.vx * leadT * 0.6;
        const ty = visibleEn.y + visibleEn.vy * leadT * 0.6;
        const a = Math.atan2(ty - bot.y, tx - bot.x) + (Math.random() - 0.5) * 0.06;
        bot.facing = a;
        boarding.projectiles.push({
          id: idGen(),
          shipId,
          team: 'ally',
          ownerId: bot.id,
          x: bot.x + Math.cos(a) * 22,
          y: bot.y + Math.sin(a) * 22,
          vx: Math.cos(a) * 555,
          vy: Math.sin(a) * 555,
          color: '#38bdf8',
          dmg: 1,
          life: 0.92,
        });
      }
    }

    // Friendly tactical smoke bomb when rescuing a downed ally on enemy ship or retreating critically low HP!
    const activeAllySmoke = boarding.deployables.filter((d) => d.team === 'ally' && d.kind === 'smoke_bomb' && now < d.expiresAt).length;
    if (
      !enemyShip.surrendered &&
      activeAllySmoke < 2 &&
      now >= (boarding.aiNextAllySmokeAt ?? 0) &&
      shipId === 'enemy' &&
      (getUnitHp5(bot) <= 3 || Boolean(friendlyRescueClaim.has(bot.id) && visibleEn))
    ) {
      boarding.deployables.push(createDeployable('smoke_bomb', shipId, 'ally', bot.id, bot.x, bot.y, now, idGen));
      boarding.aiNextAllySmokeAt = now + 24_000;
      result.events.push(`💨 AI ${bot.name} ném bom khói yểm trợ rút lui/cứu đồng đội!`);
    }

    // Never let boarding AI hijack a bot on K-8 that is carrying or assigned to rescue a downed teammate to Medbay!
    if (shipId === 'k8' && (carryingAllyOnK8Ids.has(bot.id) || busyRescueBotIds?.has(bot.id))) {
      continue;
    }

    // HIGHEST PRIORITY: If assigned to rescue a downed teammate on the enemy ship, sprint to carry them home to K-8 Medbay!
    const rescueTargetId = friendlyRescueClaim.get(bot.id);
    if (rescueTargetId && shipId === 'k8') {
      const downed = players.get(rescueTargetId);
      if (downed && downed.isDowned && downed.shipId === 'enemy') {
        boarding.airlockOpen = true;
        if (bot.y <= BOARDING_BRIDGE.crossY + 18 && Math.abs(bot.x - BOARDING_BRIDGE.centerX) <= 80) {
          const land = getShipAirlockLanding(((myIdx % 3) - 1) * 24, 12);
          bot.shipId = 'enemy';
          bot.x = land.x;
          bot.y = land.y;
          bot.roomId = getRoomAtPoint(bot.x, bot.y);
          friendlyBotPaths.delete(bot.id);
          result.movedPlayers.push(bot);
          result.events.push(`🚑 AI ${bot.name} qua cầu sang tàu địch để khiêng ${downed.name} về Tàu K-8!`);
        } else {
          const dAir = Math.hypot(SHIP_AIRLOCK.portalX - bot.x, SHIP_AIRLOCK.portalY - bot.y);
          const onBridgeApproach = dAir <= 130 || isPointOnBoardingBridge(bot.x, bot.y, 0);
          stepFriendlyBot(
            bot,
            onBridgeApproach ? BOARDING_BRIDGE.centerX : SHIP_AIRLOCK.portalX,
            onBridgeApproach ? BOARDING_BRIDGE.crossY : SHIP_AIRLOCK.portalY,
            204,
            dtSec,
            now,
            onBridgeApproach
          );
          result.movedPlayers.push(bot);
        }
        continue;
      }
    }
    if (rescueTargetId && shipId === 'enemy') {
      const downed = players.get(rescueTargetId);
      if (downed && downed.isDowned && downed.shipId === 'enemy') {
        const dist = Math.hypot(downed.x - bot.x, downed.y - bot.y);
        const curCarriers = (downed.carrierIds ?? []).filter((cid) => {
          const c = players.get(cid);
          return Boolean(c && !c.isDead && !c.isDowned);
        });
        downed.carrierIds = curCarriers;
        const isCarrying = curCarriers.includes(bot.id);
        if (!isCarrying) {
          if (dist <= ENEMY_CARRY_RANGE && curCarriers.length < 2) {
            downed.carrierIds = [...curCarriers, bot.id];
            friendlyBotPaths.delete(bot.id);
            result.damagedPlayers.push(downed);
            result.events.push(`🚑 AI ${bot.name} đã xốc ${downed.name} (${downed.carrierIds.length}/2) — đang khiêng về Tàu K-8!`);
          } else {
            stepFriendlyBot(bot, downed.x, downed.y, 204, dtSec, now);
            result.movedPlayers.push(bot);
            continue;
          }
        }
        // Carrying downed ally across the boarding bridge BACK to Tàu K-8!
        const dAir = Math.hypot(SHIP_AIRLOCK.portalX - bot.x, SHIP_AIRLOCK.portalY - bot.y);
        if (dAir <= 115 && !boarding.airlockOpen) {
          boarding.airlockOpen = true;
          result.events.push(`🚪 AI ${bot.name} tự mở Cửa ra/vào để đưa ${downed.name} qua cầu về Phòng khám!`);
        }
        const onBridgeApproach = boarding.airlockOpen && (dAir <= 130 || isPointOnBoardingBridge(bot.x, bot.y, 0));
        if (boarding.airlockOpen && bot.y <= BOARDING_BRIDGE.crossY + 18 && Math.abs(bot.x - BOARDING_BRIDGE.centerX) <= 80) {
          // Cross BOTH rescuer & downed teammate safely INSIDE K-8's airlock floor for smooth Medbay handoff!
          const botLand = clampToWalkable(
            SHIP_AIRLOCK.portalX + (myIdx % 2 === 0 ? -24 : 24),
            SHIP_AIRLOCK.portalY,
            SHIP_AIRLOCK.portalX,
            SHIP_AIRLOCK.portalY
          );
          const downLand = clampToWalkable(
            SHIP_AIRLOCK.portalX,
            SHIP_AIRLOCK.portalY + 18,
            SHIP_AIRLOCK.portalX,
            SHIP_AIRLOCK.portalY
          );
          bot.shipId = 'k8';
          bot.x = botLand.x;
          bot.y = botLand.y;
          bot.roomId = getRoomAtPoint(bot.x, bot.y);
          downed.shipId = 'k8';
          downed.x = downLand.x;
          downed.y = downLand.y;
          downed.vx = 0;
          downed.vy = 0;
          downed.isMoving = false;
          downed.roomId = getRoomAtPoint(downed.x, downed.y);
          downed.carrierIds = [bot.id];
          carryingAllyOnK8Ids.add(bot.id);
          result.movedPlayers.push(bot, downed);
          result.damagedPlayers.push(downed);
          result.events.push(`🏥 AI ${bot.name} đã khiêng ${downed.name} qua cầu về Tàu K-8 — tiếp tục đưa vào Phòng khám!`);
          continue;
        }
        const carrySpd = (downed.carrierIds?.length ?? 1) >= 2 ? 176 : 132;
        const goalX = onBridgeApproach ? BOARDING_BRIDGE.centerX : SHIP_AIRLOCK.portalX;
        const goalY = onBridgeApproach ? BOARDING_BRIDGE.crossY : SHIP_AIRLOCK.portalY;
        stepFriendlyBot(bot, goalX, goalY, carrySpd, dtSec, now, onBridgeApproach);
        const drag = clampToWalkable(
          bot.x - Math.cos(bot.facing) * 18,
          bot.y - Math.sin(bot.facing) * 18,
          bot.x,
          bot.y,
          boarding.airlockOpen
        );
        downed.x = drag.x;
        downed.y = drag.y;
        downed.vx = 0;
        downed.vy = 0;
        downed.isMoving = false;
        downed.roomId = getRoomAtPoint(drag.x, drag.y);
        result.movedPlayers.push(bot, downed);
        continue;
      }
    }

    // AI PRISONER ESCORT & CAPTURE: carry downed enemy back across airlock to K-8 West Wing Brig and lock them up!
    if (bot.carryingEnemyId) {
      const prisoner = enemyShip.crew.find(
        (e) => e.id === bot.carryingEnemyId && e.isDowned && !e.inBrig
      );
      if (!prisoner) {
        bot.carryingEnemyId = null;
        result.prisonerBotUpdates?.push(bot);
      } else {
        if (shipId === 'enemy') {
          const dAir = Math.hypot(SHIP_AIRLOCK.portalX - bot.x, SHIP_AIRLOCK.portalY - bot.y);
          if (dAir <= 115 && !boarding.airlockOpen) {
            boarding.airlockOpen = true;
            result.events.push(`🚪 AI ${bot.name} tự mở cửa cầu để áp giải tù binh ${prisoner.name} về Tàu K-8!`);
          }
          if (boarding.airlockOpen && bot.y <= BOARDING_BRIDGE.crossY + 18 && Math.abs(bot.x - BOARDING_BRIDGE.centerX) <= 80) {
            const botLand = clampToWalkable(
              SHIP_AIRLOCK.portalX + ((myIdx % 3) - 1) * 20,
              SHIP_AIRLOCK.portalY + 12,
              SHIP_AIRLOCK.portalX,
              SHIP_AIRLOCK.portalY
            );
            bot.shipId = 'k8';
            bot.x = botLand.x;
            bot.y = botLand.y;
            bot.roomId = getRoomAtPoint(bot.x, bot.y);
            prisoner.shipId = 'k8';
            prisoner.x = botLand.x;
            prisoner.y = botLand.y + 18;
            prisoner.roomId = getRoomAtPoint(prisoner.x, prisoner.y);
            result.movedPlayers.push(bot);
            result.events.push(`⛓ AI ${bot.name} đã áp giải tù binh ${prisoner.name} về Tàu K-8 — đang đưa vào Phòng Giam Cánh Tây!`);
            continue;
          }
          const onBridgeApproach = boarding.airlockOpen && (dAir <= 130 || isPointOnBoardingBridge(bot.x, bot.y, 0));
          const fake = { ...bot, repathAt: 0, waypoints: undefined as { x: number; y: number }[] | undefined };
          stepUnitToward(
            fake,
            onBridgeApproach ? BOARDING_BRIDGE.centerX : SHIP_AIRLOCK.portalX,
            onBridgeApproach ? BOARDING_BRIDGE.crossY : SHIP_AIRLOCK.portalY,
            152,
            dtSec,
            now,
            onBridgeApproach
          );
          bot.x = fake.x;
          bot.y = fake.y;
          bot.vx = fake.vx;
          bot.vy = fake.vy;
          bot.facing = fake.facing;
          bot.isMoving = fake.isMoving;
          bot.roomId = fake.roomId;
          result.movedPlayers.push(bot);
          continue;
        }
        // On K-8: walk straight to West Wing Brig and lock the prisoner automatically!
        if (isNearBrigZone(bot.x, bot.y, 'k8')) {
          prisoner.inBrig = true;
          prisoner.capturedByPlayerId = null;
          bot.carryingEnemyId = null;
          const pris = addPrisonerToBrig(hazards, prisoner, enemyShip.name, now);
          bumpCounterRaidThreat(hazards, prisoner.isCommander ? 45 : 30);
          if (prisoner.isCommander) {
            awardRankPoints(bot, 50);
            result.bonusCredits = (result.bonusCredits ?? 0) + 120;
            result.bonusMorale = (result.bonusMorale ?? 0) + 20;
            if (boarding.objectives) boarding.objectives.captainCaptured = true;
            result.events.push(`👑 AI ${bot.name} ĐÃ BẮT SỐNG ${pris.name} vào Phòng Giam! (+120🪙 & +20 Tinh thần!)`);
          } else {
            awardRankPoints(bot, 28);
            result.events.push(`🔒 AI ${bot.name} đã nhốt tù binh ${pris.name} vào Phòng Giam Cánh Tây!`);
          }
          result.prisonerBotUpdates?.push(bot);
          continue;
        }
        const fake = { ...bot, repathAt: 0, waypoints: undefined as { x: number; y: number }[] | undefined };
        stepUnitToward(fake, K8_BRIG_ZONE.centerX, K8_BRIG_ZONE.centerY, 152, dtSec, now);
        bot.x = fake.x;
        bot.y = fake.y;
        bot.vx = fake.vx;
        bot.vy = fake.vy;
        bot.facing = fake.facing;
        bot.isMoving = fake.isMoving;
        bot.roomId = fake.roomId;
        result.movedPlayers.push(bot);
        continue;
      }
    }

    const captureEnemyId = prisonerCaptureClaim.get(bot.id);
    if (captureEnemyId && !bot.carryingEnemyId) {
      const targetEn = enemyShip.crew.find(
        (e) => e.id === captureEnemyId && e.isDowned && !e.inBrig && !e.capturedByPlayerId && e.shipId === shipId
      );
      if (targetEn) {
        const dEn = Math.hypot(targetEn.x - bot.x, targetEn.y - bot.y);
        if (dEn <= ENEMY_CARRY_RANGE) {
          targetEn.capturedByPlayerId = bot.id;
          bot.carryingEnemyId = targetEn.id;
          result.prisonerBotUpdates?.push(bot);
          result.events.push(`⛓ AI ${bot.name} đã bắt sống tù binh ${targetEn.name} — đang khiêng về Phòng Giam Cánh Tây!`);
          continue;
        }
        const fake = { ...bot, repathAt: 0, waypoints: undefined as { x: number; y: number }[] | undefined };
        stepUnitToward(fake, targetEn.x, targetEn.y, 186, dtSec, now);
        bot.x = fake.x;
        bot.y = fake.y;
        bot.vx = fake.vx;
        bot.vy = fake.vy;
        bot.facing = fake.facing;
        bot.isMoving = fake.isMoving;
        bot.roomId = fake.roomId;
        result.movedPlayers.push(bot);
        continue;
      }
    }

    // CARETAKER role stays on K-8 for routine ship tasks & repairs; if currently on enemy ship, walk back across bridge.
    if (bot.squadRole === 'caretaker') {
      if (shipId === 'enemy') {
        const dAir = Math.hypot(SHIP_AIRLOCK.portalX - bot.x, SHIP_AIRLOCK.portalY - bot.y);
        if (dAir <= 115 && !boarding.airlockOpen) {
          boarding.airlockOpen = true;
          result.events.push(`🚪 AI ${bot.name} mở cửa cầu để quay về chăm sóc Tàu K-8!`);
        }
        if (boarding.airlockOpen && bot.y <= BOARDING_BRIDGE.crossY + 18 && Math.abs(bot.x - BOARDING_BRIDGE.centerX) <= 80) {
          const botLand = clampToWalkable(
            SHIP_AIRLOCK.portalX + ((myIdx % 3) - 1) * 24,
            SHIP_AIRLOCK.portalY,
            SHIP_AIRLOCK.portalX,
            SHIP_AIRLOCK.portalY
          );
          bot.shipId = 'k8';
          bot.x = botLand.x;
          bot.y = botLand.y;
          bot.roomId = getRoomAtPoint(bot.x, bot.y);
          result.movedPlayers.push(bot);
          result.events.push(`🔧 AI ${bot.name} đã về Tàu K-8 làm công việc thường lệ & sửa chữa!`);
          continue;
        }
        const onBridgeApproach = boarding.airlockOpen && (dAir <= 130 || isPointOnBoardingBridge(bot.x, bot.y, 0));
        const fake = { ...bot, repathAt: 0, waypoints: undefined as { x: number; y: number }[] | undefined };
        stepUnitToward(
          fake,
          onBridgeApproach ? BOARDING_BRIDGE.centerX : SHIP_AIRLOCK.portalX,
          onBridgeApproach ? BOARDING_BRIDGE.crossY : SHIP_AIRLOCK.portalY,
          190,
          dtSec,
          now,
          onBridgeApproach
        );
        bot.x = fake.x;
        bot.y = fake.y;
        bot.vx = fake.vx;
        bot.vy = fake.vy;
        bot.facing = fake.facing;
        bot.isMoving = fake.isMoving;
        bot.roomId = fake.roomId;
        result.movedPlayers.push(bot);
      }
      continue;
    }

    // PHYSICAL RETREAT: Living AI bots on the enemy ship who aren't rescuing or carrying anyone walk back across the bridge!
    if (isRetreating) {
      if (shipId === 'enemy') {
        const dAir = Math.hypot(SHIP_AIRLOCK.portalX - bot.x, SHIP_AIRLOCK.portalY - bot.y);
        if (dAir <= 115 && !boarding.airlockOpen) {
          boarding.airlockOpen = true;
        }
        if (boarding.airlockOpen && bot.y <= BOARDING_BRIDGE.crossY + 18 && Math.abs(bot.x - BOARDING_BRIDGE.centerX) <= 80) {
          const botLand = clampToWalkable(
            SHIP_AIRLOCK.portalX + ((myIdx % 3) - 1) * 24,
            SHIP_AIRLOCK.portalY,
            SHIP_AIRLOCK.portalX,
            SHIP_AIRLOCK.portalY
          );
          bot.shipId = 'k8';
          bot.x = botLand.x;
          bot.y = botLand.y;
          bot.roomId = getRoomAtPoint(bot.x, bot.y);
          result.movedPlayers.push(bot);
          result.events.push(`↩ AI ${bot.name} đã rút lui an toàn qua cầu về Tàu K-8!`);
          continue;
        }
        const onBridgeApproach = boarding.airlockOpen && (dAir <= 130 || isPointOnBoardingBridge(bot.x, bot.y, 0));
        const fake = { ...bot, repathAt: 0, waypoints: undefined as { x: number; y: number }[] | undefined };
        stepUnitToward(
          fake,
          onBridgeApproach ? BOARDING_BRIDGE.centerX : SHIP_AIRLOCK.portalX,
          onBridgeApproach ? BOARDING_BRIDGE.crossY : SHIP_AIRLOCK.portalY,
          196,
          dtSec,
          now,
          onBridgeApproach
        );
        bot.x = fake.x;
        bot.y = fake.y;
        bot.vx = fake.vx;
        bot.vy = fake.vy;
        bot.facing = fake.facing;
        bot.isMoving = fake.isMoving;
        bot.roomId = fake.roomId;
        result.movedPlayers.push(bot);
      }
      continue;
    }

    // Friendly boarder squad movement respecting assigned SquadRole (assault / guard / medic) + cover peeking!
    if (bot.boardingRole === 'boarder') {
      const hpNow = getUnitHp5(bot);
      const squadRole = bot.squadRole ?? 'assault';
      const activeTactic = boarding.tactic ?? 'auto';

      // Explicit player-issued squad tactics take priority over default auto behavior
      if (activeTactic === 'retreat_k8') {
        if (shipId === 'enemy') {
          if (!boarding.airlockOpen) boarding.airlockOpen = true;
          const distPortal = Math.hypot(bot.x - BOARDING_BRIDGE.centerX, bot.y - BOARDING_BRIDGE.crossY);
          if (distPortal <= 68 && Math.abs(bot.x - BOARDING_BRIDGE.centerX) <= 75) {
            const backPos = getShipAirlockLanding(((myIdx % 3) - 1) * 24, 18);
            bot.shipId = 'k8';
            bot.x = backPos.x;
            bot.y = backPos.y;
            bot.vx = 0;
            bot.vy = 0;
            result.movedPlayers.push(bot);
          } else {
            stepFriendlyBot(bot, BOARDING_BRIDGE.centerX, BOARDING_BRIDGE.crossY, 224, dtSec, now);
            result.movedPlayers.push(bot);
          }
          continue;
        }
        const rallyX = SHIP_AIRLOCK.portalX + ((myIdx % 3) - 1) * 56;
        const rallyY = SHIP_AIRLOCK.portalY + 92;
        if (Math.hypot(rallyX - bot.x, rallyY - bot.y) > 48) {
          stepFriendlyBot(bot, rallyX, rallyY, 210, dtSec, now);
          result.movedPlayers.push(bot);
        }
        continue;
      }

      if (activeTactic === 'rally_bridge' && shipId === 'k8') {
        const rallyX = BOARDING_BRIDGE.centerX + ((myIdx % 3) - 1) * 44;
        const rallyY = boarding.airlockOpen ? SHIP_AIRLOCK.portalY - 8 : SHIP_AIRLOCK.portalY + 34;
        if (Math.hypot(rallyX - bot.x, rallyY - bot.y) > 42) {
          stepFriendlyBot(bot, rallyX, rallyY, 206, dtSec, now);
          result.movedPlayers.push(bot);
        }
        continue;
      }

      // Compute smart K-8 defenders when enemy raiders are on K-8:
      // - Guards always intercept raiders on K-8.
      // - During a counter-raid / ambush, healthy boarders prioritize defending K-8.
      // - During a normal offensive raid, keep at most 1 nearby assault bot on K-8 (only if no guard is on K-8,
      //   or 2 enemies are on K-8) so the rest of the squad still pushes across to fight beside the player!
      const k8Raiders = enemyShip.crew.filter((e) => !e.isDowned && !e.inBrig && e.shipId === 'k8');
      const enemyOnK8 = k8Raiders.length > 0
        ? [...k8Raiders].sort((a, b) => Math.hypot(a.x - bot.x, a.y - bot.y) - Math.hypot(b.x - bot.x, b.y - bot.y))[0]
        : undefined;
      const guardsOnK8 = allAllies.filter(
        (a) => a.isBot && !a.isDowned && (a.shipId ?? 'k8') === 'k8' && a.boardingRole === 'boarder' && a.squadRole === 'guard'
      );
      let extraInterceptorId: string | null = null;
      if (enemyOnK8 && !boarding.isCounterRaid && (guardsOnK8.length === 0 || k8Raiders.length >= 2)) {
        const extraCandidate = allAllies
          .filter(
            (a) =>
              a.isBot &&
              !a.isDowned &&
              (a.shipId ?? 'k8') === 'k8' &&
              a.boardingRole === 'boarder' &&
              (a.squadRole ?? 'assault') === 'assault' &&
              !a.carryingEnemyId &&
              getUnitHp5(a) >= 4
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - enemyOnK8.x, a.y - enemyOnK8.y) - Math.hypot(b.x - enemyOnK8.x, b.y - enemyOnK8.y)
          )[0];
        extraInterceptorId = extraCandidate?.id ?? null;
      }
      const assignedToInterceptK8 =
        Boolean(enemyOnK8) &&
        (squadRole === 'guard' ||
          (boarding.isCounterRaid && hpNow >= 5) ||
          bot.id === extraInterceptorId);
      const guardShouldStayOnK8 =
        shipId === 'k8' &&
        (assignedToInterceptK8 ||
          (squadRole === 'guard' && !enemyOnK8 && (!allyAnyOnEnemy || hpNow < 6)));
      if (guardShouldStayOnK8) {
        let guardGoalX = enemyOnK8 ? enemyOnK8.x : SHIP_AIRLOCK.portalX + ((myIdx % 2 === 0 ? -1 : 1) * 58);
        let guardGoalY = enemyOnK8 ? enemyOnK8.y : S(455);
        if (!enemyOnK8 && boarding.isCounterRaid && boarding.objectives?.k8RaidTarget) {
          const rt = boarding.objectives.k8RaidTarget;
          const rRoom = rt === 'brig' ? null : getRoomById(rt);
          guardGoalX = rt === 'brig' ? K8_BRIG_ZONE.centerX : (rRoom?.waypointX ?? guardGoalX);
          guardGoalY = rt === 'brig' ? K8_BRIG_ZONE.centerY : (rRoom?.waypointY ?? guardGoalY);
        }
        if (Math.hypot(guardGoalX - bot.x, guardGoalY - bot.y) > 40) {
          stepFriendlyBot(bot, guardGoalX, guardGoalY, 194, dtSec, now);
          result.movedPlayers.push(bot);
        }
        continue;
      }

      // MEDIC role heals injured friendly teammates on BOTH K-8 and enemy ship, prioritizing humans!
      if (squadRole === 'medic') {
        const hurtAlly = allAllies
          .filter((a) => !a.isDowned && a.id !== bot.id && (a.shipId ?? 'k8') === shipId && getUnitHp5(a) < MAX_BOARDING_HP)
          .sort((a, b) => {
            const ah = a.isBot ? 1 : 0;
            const bh = b.isBot ? 1 : 0;
            if (ah !== bh) return ah - bh;
            return getUnitHp5(a) - getUnitHp5(b);
          })[0];
        if (hurtAlly) {
          const dHurt = Math.hypot(hurtAlly.x - bot.x, hurtAlly.y - bot.y);
          if (dHurt <= 145) {
            const lastHeal = friendlyMedicCooldowns.get(bot.id) ?? 0;
            if (now < lastHeal - 10_000 || now - lastHeal >= 1150) {
              friendlyMedicCooldowns.set(bot.id, now);
              const gain = getUnitHp5(hurtAlly) <= 3 ? 2 : 1;
              syncVitalsFromHp5(hurtAlly, Math.min(MAX_BOARDING_HP, getUnitHp5(hurtAlly) + gain));
              result.damagedPlayers.push(hurtAlly);
              result.events.push(`✚ Quân y ${bot.name} hồi +${gain} HP cho ${hurtAlly.name} (${getUnitHp5(hurtAlly)}/${MAX_BOARDING_HP})!`);
            }
            continue;
          }
          // When on K-8 and no hurt teammate is close by, prioritize pushing with squad unless hurt ally is close on K-8
          if (shipId === 'enemy' || dHurt <= 340 || !allyAnyOnEnemy) {
            stepFriendlyBot(bot, hurtAlly.x, hurtAlly.y, 192, dtSec, now);
            result.movedPlayers.push(bot);
            continue;
          }
        }
      }

      const livingBoardersTotal = allAllies.filter(
        (a) => !a.isDowned && a.boardingRole === 'boarder' && a.squadRole !== 'caretaker'
      ).length;
      const livingEnemiesOnEnemy = enemyShip.crew.filter(
        (e) => !e.isDowned && !e.inBrig && e.shipId === 'enemy'
      ).length;
      const friendlySquadOutnumbered =
        !boarding.isCounterRaid &&
        !enemyShip.surrendered &&
        !allyAnyOnEnemy &&
        livingBoardersTotal <= 2 &&
        livingEnemiesOnEnemy >= livingBoardersTotal + 2;

      const proactiveAssaultPush =
        !isRetreating &&
        !k8OxygenEmergency &&
        !friendlySquadOutnumbered &&
        !assignedToInterceptK8 &&
        ((squadRole === 'assault' || squadRole === 'medic') && hpNow >= 4 ||
          (squadRole === 'guard' && !enemyOnK8 && allyAnyOnEnemy && hpNow >= 6));
      if (
        shipId === 'k8' &&
        (proactiveAssaultPush || (!k8OxygenEmergency && !friendlySquadOutnumbered && !assignedToInterceptK8 && boarding.airlockOpen && hpNow >= 4 && (allyAnyOnEnemy || boarding.phase === 'engaged')))
      ) {
        const dAir = Math.hypot(SHIP_AIRLOCK.portalX - bot.x, SHIP_AIRLOCK.portalY - bot.y);
        if (proactiveAssaultPush && dAir <= 135 && !boarding.airlockOpen) {
          boarding.airlockOpen = true;
          boarding.phase = 'engaged';
          result.events.push(`⚔ Đội xung kích AI ${bot.name} mở cửa đổ bộ — đồng loạt xông sang phá tàu địch!`);
        }
        if (boarding.airlockOpen && bot.y <= BOARDING_BRIDGE.crossY + 18 && Math.abs(bot.x - BOARDING_BRIDGE.centerX) <= 80) {
          const land = getShipAirlockLanding(((myIdx % 3) - 1) * 24, 12);
          bot.shipId = 'enemy';
          bot.x = land.x;
          bot.y = land.y;
          bot.roomId = getRoomAtPoint(bot.x, bot.y);
          friendlyBotPaths.delete(bot.id);
          boarding.phase = 'engaged';
          result.movedPlayers.push(bot);
        } else {
          const onBridgeApproach = boarding.airlockOpen && (dAir <= 130 || isPointOnBoardingBridge(bot.x, bot.y, 0));
          stepFriendlyBot(
            bot,
            onBridgeApproach ? BOARDING_BRIDGE.centerX : SHIP_AIRLOCK.portalX,
            onBridgeApproach ? BOARDING_BRIDGE.crossY : SHIP_AIRLOCK.portalY,
            squadRole === 'assault' ? 202 : 192,
            dtSec,
            now,
            onBridgeApproach
          );
          result.movedPlayers.push(bot);
        }
      } else if (shipId === 'k8' && hpNow <= 3 && bot.roomId !== 'medbay') {
        stepFriendlyBot(bot, enemyMedX, enemyMedY, 188, dtSec, now);
        result.movedPlayers.push(bot);
      } else if (shipId === 'enemy') {
        const shouldPullBackToK8 =
          hpNow <= 3 || k8OxygenCritical || friendlySquadOutnumbered;
        if (shouldPullBackToK8) {
          const dAir = Math.hypot(SHIP_AIRLOCK.portalX - bot.x, SHIP_AIRLOCK.portalY - bot.y);
          if (dAir <= 115 && !boarding.airlockOpen) {
            boarding.airlockOpen = true;
            result.events.push(`🚪 AI ${bot.name} mở cửa thoát hiểm để rút về Tàu K-8!`);
          }
          if (boarding.airlockOpen && bot.y <= BOARDING_BRIDGE.crossY + 18 && Math.abs(bot.x - BOARDING_BRIDGE.centerX) <= 80) {
            const botLand = clampToWalkable(
              SHIP_AIRLOCK.portalX + ((myIdx % 3) - 1) * 24,
              SHIP_AIRLOCK.portalY,
              SHIP_AIRLOCK.portalX,
              SHIP_AIRLOCK.portalY
            );
            bot.shipId = 'k8';
            bot.x = botLand.x;
            bot.y = botLand.y;
            bot.roomId = getRoomAtPoint(bot.x, bot.y);
            result.movedPlayers.push(bot);
            result.events.push(
              k8OxygenCritical
                ? `↩ AI ${bot.name} rút về Tàu K-8 gấp vì O₂ nguy kịch (${Math.round(k8OxygenLevel)}%)!`
                : friendlySquadOutnumbered
                ? `↩ AI ${bot.name} rút lui vì lực lượng tấn công quá ít (${livingBoardersTotal} vs ${livingEnemiesOnEnemy})!`
                : `↩ AI ${bot.name} máu yếu (${hpNow}/${MAX_BOARDING_HP} HP) đã rút qua cầu về Phòng khám Tàu K-8!`
            );
            continue;
          }
          const onBridgeApproach = boarding.airlockOpen && (dAir <= 130 || isPointOnBoardingBridge(bot.x, bot.y, 0));
          const fake = { ...bot, repathAt: 0, waypoints: undefined as { x: number; y: number }[] | undefined };
          stepUnitToward(
            fake,
            onBridgeApproach ? BOARDING_BRIDGE.centerX : SHIP_AIRLOCK.portalX,
            onBridgeApproach ? BOARDING_BRIDGE.crossY : SHIP_AIRLOCK.portalY,
            196,
            dtSec,
            now,
            onBridgeApproach
          );
          bot.x = fake.x;
          bot.y = fake.y;
          bot.vx = fake.vx;
          bot.vy = fake.vy;
          bot.facing = fake.facing;
          bot.isMoving = fake.isMoving;
          bot.roomId = fake.roomId;
          result.movedPlayers.push(bot);
        } else {
          const dodge = computeProjectileDodgeVector(boarding.projectiles, shipId, 'enemy', bot.x, bot.y);
          if (dodge) {
            const fake = { ...bot, repathAt: 0, waypoints: undefined as { x: number; y: number }[] | undefined };
            stepUnitToward(fake, bot.x + dodge.dx, bot.y + dodge.dy, 194, dtSec, now, boarding.airlockOpen && isPointOnBoardingBridge(bot.x, bot.y, 0));
            bot.x = fake.x;
            bot.y = fake.y;
            bot.vx = fake.vx;
            bot.vy = fake.vy;
            bot.facing = fake.facing;
            bot.isMoving = fake.isMoving;
            bot.roomId = fake.roomId;
            result.movedPlayers.push(bot);
          } else if (squadRole === 'assault' && !enemyShip.surrendered && assaultTargetRoomId) {
            // ASSAULT SQUAD: stay together, push straight into enemy critical rooms, and SABOTAGE to destroy the ship!
            const targetRoom = getRoomById(assaultTargetRoomId);
            const obj = boarding.objectives;
            const useCore =
              Boolean(obj && !obj.coreSabotage.completed) &&
              targetRoom &&
              enemyShip.sabotagedRooms.length >= 1;
            const tx = useCore && obj ? obj.coreSabotage.x : (targetRoom?.waypointX ?? S(4100));
            const ty = useCore && obj ? obj.coreSabotage.y : (targetRoom?.waypointY ?? S(1420));
            const distToTarget = Math.hypot(tx - bot.x, ty - bot.y);
            if (!useCore && distToTarget <= 105) {
              const sab = applySabotageToEnemyRoom(boarding, assaultTargetRoomId);
              if (sab.ok) {
                recordBattleContribution(boarding, bot.id, bot.name, true, sab.hullDmg ?? 15, 0, 1);
                result.events.push(
                  `💥 Đội xung kích AI ${bot.name} đã phá hủy ${sab.label ?? assaultTargetRoomId} tàu địch (-${sab.hullDmg ?? 15} HP)!`
                );
              }
            } else {
              const sep = computeSquadSeparation(allAllies, bot.id, shipId, bot.x, bot.y);
              let gx = tx + sep.dx * 0.75;
              let gy = ty + sep.dy * 0.75;
              // Cohesive formation: if trailing behind lead assault bot, rally toward an open spot around the squad!
              if (assaultAnchor && assaultAnchor.id !== bot.id) {
                const distToLead = Math.hypot(assaultAnchor.x - bot.x, assaultAnchor.y - bot.y);
                if (distToLead > 165) {
                  const rally = resolveClearOffsetSpot(assaultAnchor.x, assaultAnchor.y, myIdx * 1.35, 52);
                  gx = rally.x + sep.dx * 0.4;
                  gy = rally.y + sep.dy * 0.4;
                }
              }
              stepFriendlyBot(bot, gx, gy, 194, dtSec, now);
              result.movedPlayers.push(bot);
            }
          } else if (squadRole === 'medic' && assaultAnchor) {
            // Medic sticks close behind the assault squad on a clear walkable tile!
            const sep = computeSquadSeparation(allAllies, bot.id, shipId, bot.x, bot.y);
            const medicSpot = resolveClearOffsetSpot(assaultAnchor.x, assaultAnchor.y, assaultAnchor.facing + Math.PI, 68);
            const fx = medicSpot.x + sep.dx * 0.5;
            const fy = medicSpot.y + sep.dy * 0.5;
            if (Math.hypot(fx - bot.x, fy - bot.y) > 48) {
              stepFriendlyBot(bot, fx, fy, 190, dtSec, now);
              result.movedPlayers.push(bot);
            }
          } else if ((visibleEn ?? nearestEn) && (visibleEn ? visibleD : bestD) < 520) {
            const target = visibleEn ?? nearestEn!;
            const tDist = visibleEn ? visibleD : bestD;
            const coverSpot = findBestCoverSpot(bot.x, bot.y, target.x, target.y, shipId, 240);
            let gx = target.x;
            let gy = target.y;
            let spd = 166;
            if (coverSpot) {
              const peeking = ((now + myIdx * 700) % 2600) > 1250;
              gx = peeking ? coverSpot.peekX : coverSpot.hideX;
              gy = peeking ? coverSpot.peekY : coverSpot.hideY;
              spd = 172;
            } else {
              const sep = computeSquadSeparation(allAllies, bot.id, shipId, bot.x, bot.y);
              const toEn = Math.atan2(target.y - bot.y, target.x - bot.x);
              const pincerSign = myIdx % 2 === 0 ? 1 : -1;
              const strafeDir = pincerSign * (Math.floor(now / 1700) % 2 === 0 ? 1 : -1);
              const idealMin = squadRole === 'medic' ? 240 : 160;
              const idealMax = squadRole === 'medic' ? 340 : 270;
              gx = target.x + sep.dx;
              gy = target.y + sep.dy;
              if (tDist < idealMin) {
                gx = bot.x - Math.cos(toEn) * 120 + Math.cos(toEn + Math.PI / 2) * 75 * strafeDir + sep.dx;
                gy = bot.y - Math.sin(toEn) * 120 + Math.sin(toEn + Math.PI / 2) * 75 * strafeDir + sep.dy;
                spd = 180;
              } else if (tDist > idealMax) {
                const flankAngle = toEn + pincerSign * 0.44;
                gx = bot.x + Math.cos(flankAngle) * 140 + sep.dx;
                gy = bot.y + Math.sin(flankAngle) * 140 + sep.dy;
                spd = 176;
              } else {
                gx = bot.x + Math.cos(toEn + Math.PI / 2) * 110 * strafeDir + sep.dx;
                gy = bot.y + Math.sin(toEn + Math.PI / 2) * 110 * strafeDir + sep.dy;
                spd = 166;
              }
            }
            const clearGoal = clampToWalkable(gx, gy, target.x, target.y, false);
            stepFriendlyBot(bot, clearGoal.x, clearGoal.y, spd, dtSec, now);
            result.movedPlayers.push(bot);
          } else if (humanLeader && (humanLeader.shipId ?? 'k8') === 'enemy') {
            const ang = myIdx * 1.45 + 0.5;
            const sep = computeSquadSeparation(allAllies, bot.id, shipId, bot.x, bot.y);
            const followSpot = resolveClearOffsetSpot(humanLeader.x, humanLeader.y, ang, 78);
            const distToLeader = Math.hypot(humanLeader.x - bot.x, humanLeader.y - bot.y);
            if (distToLeader > 92 || Math.hypot(followSpot.x - bot.x, followSpot.y - bot.y) > 54) {
              const goal = clampToWalkable(followSpot.x + sep.dx * 0.5, followSpot.y + sep.dy * 0.5, followSpot.x, followSpot.y, false);
              stepFriendlyBot(bot, goal.x, goal.y, 176, dtSec, now);
              result.movedPlayers.push(bot);
            }
          }
        }
      }
    }
  }

  // 2.5 Drag any downed enemy being carried by a player as prisoner toward K-8 West Wing Brig!
  for (const pl of allAllies) {
    if (!pl.carryingEnemyId) continue;
    const prisoner = enemyShip.crew.find((e) => e.id === pl.carryingEnemyId && e.isDowned && !e.inBrig);
    if (!prisoner) {
      pl.carryingEnemyId = null;
      continue;
    }
    prisoner.shipId = pl.shipId ?? 'k8';
    prisoner.x = pl.x - Math.cos(pl.facing) * 20;
    prisoner.y = pl.y - Math.sin(pl.facing) * 20;
    prisoner.roomId = getRoomAtPoint(prisoner.x, prisoner.y);
  }

  // 2.6 Tick Boss Battleship auto-turrets
  if (boarding.isBossBattle && boarding.autoTurrets && !enemyShip.surrendered) {
    for (const tur of boarding.autoTurrets) {
      if (tur.destroyed) continue;
      tur.fireCd = Math.max(0, tur.fireCd - dtSec);
      const target = allAllies
        .filter((a) => !a.isDowned && (a.shipId ?? 'k8') === 'enemy')
        .sort((a, b) => Math.hypot(a.x - tur.x, a.y - tur.y) - Math.hypot(b.x - tur.x, b.y - tur.y))[0];
      if (!target) continue;
      const dist = Math.hypot(target.x - tur.x, target.y - tur.y);
      if (
        dist < 380 &&
        !isLineObscuredBySmoke(boarding.deployables, 'enemy', tur.x, tur.y, target.x, target.y, now) &&
        hasWallFreeLineOfSight(tur.x, tur.y, target.x, target.y, boarding.airlockOpen)
      ) {
        const ang = Math.atan2(target.y - tur.y, target.x - tur.x);
        tur.facing = ang;
        if (tur.fireCd <= 0) {
          boarding.projectiles.push({
            id: idGen(),
            shipId: 'enemy',
            team: 'enemy',
            ownerId: tur.id,
            x: tur.x + Math.cos(ang) * 20,
            y: tur.y + Math.sin(ang) * 20,
            vx: Math.cos(ang) * 530,
            vy: Math.sin(ang) * 530,
            color: '#fb923c',
            dmg: 1,
            life: 0.85,
            fromTurret: true,
          });
          tur.fireCd = 1.05;
        }
      }
    }
  }

  // 2.7 Tick tactical mines & expire old smoke bombs
  if (boarding.deployables && boarding.deployables.length > 0) {
    for (let i = boarding.deployables.length - 1; i >= 0; i--) {
      const dep = boarding.deployables[i];
      if (now >= dep.expiresAt) {
        boarding.deployables.splice(i, 1);
        continue;
      }
      if (dep.kind === 'laser_mine' && dep.armed) {
        if (dep.team === 'enemy') {
          const triggeredByAlly = allAllies.find(
            (al) => !al.isDowned && (al.shipId ?? 'k8') === dep.shipId && Math.hypot(al.x - dep.x, al.y - dep.y) <= MINE_TRIGGER_RADIUS
          );
          if (triggeredByAlly) {
            dep.armed = false;
            boarding.deployables.splice(i, 1);
            let hits = 0;
            for (const al of allAllies) {
              if (al.isDowned || (al.shipId ?? 'k8') !== dep.shipId) continue;
              if (Math.hypot(al.x - dep.x, al.y - dep.y) <= MINE_BLAST_RADIUS) {
                hits++;
                const nextHp5 = Math.max(0, getUnitHp5(al) - 2);
                syncVitalsFromHp5(al, nextHp5);
                result.damagedPlayers.push(al);
                if (nextHp5 <= 0) {
                  al.isDowned = true;
                  al.downedAt = now;
                  al.carrierIds = [];
                  al.treatmentProgress = 0;
                  al.vx = 0;
                  al.vy = 0;
                  al.isMoving = false;
                  result.downedPlayers.push(al);
                }
              }
            }
            result.events.push(`💥 Mìn địch phát nổ! Trúng ${hits} thành viên K-8 (-2 HP)!`);
          }
        } else {
          const triggeredBy = enemyShip.crew.find(
            (en) =>
              !en.isDowned &&
              !en.inBrig &&
              en.shipId === dep.shipId &&
              Math.hypot(en.x - dep.x, en.y - dep.y) <= MINE_TRIGGER_RADIUS
          );
          if (triggeredBy) {
            dep.armed = false;
            boarding.deployables.splice(i, 1);
            const owner = players.get(dep.ownerId);
            let hits = 0;
            let kills = 0;
            for (const en of enemyShip.crew) {
              if (en.isDowned || en.inBrig || en.shipId !== dep.shipId) continue;
              if (Math.hypot(en.x - dep.x, en.y - dep.y) <= MINE_BLAST_RADIUS) {
                hits++;
                en.hp5 = Math.max(0, en.hp5 - MINE_DAMAGE_HP);
                if (en.hp5 <= 0) {
                  en.isDowned = true;
                  en.vx = 0;
                  en.vy = 0;
                  en.isMoving = false;
                  en.carrierIds = [];
                  boarding.enemiesDownedCount += 1;
                  kills++;
                }
              }
            }
            if (hits > 0 && owner) {
              recordBattleContribution(boarding, owner.id, owner.name, Boolean(owner.isBot), hits * MINE_DAMAGE_HP, kills, 1);
            }
            result.events.push(`💥 Mìn laser phát nổ! Trúng ${hits} lính địch (-${MINE_DAMAGE_HP} HP)!`);
          }
        }
      }
    }
  }

  // 3. Advance & collide projectiles on BOTH ships (cover-blocked, door/turret destructible, armor-piercing!)
  for (let i = boarding.projectiles.length - 1; i >= 0; i--) {
    const pr = boarding.projectiles[i];
    if (isLinkedPvp && pr.id.startsWith('mirror_')) continue;
    const moveDx = pr.vx * dtSec;
    const moveDy = pr.vy * dtSec;
    const moveDist = Math.hypot(moveDx, moveDy);
    const subSteps = Math.max(1, Math.ceil(moveDist / 10));
    let hitWall = false;
    let hit = false;

    for (let s = 0; s < subSteps; s++) {
      const nx = pr.x + moveDx / subSteps;
      const ny = pr.y + moveDy / subSteps;
      if (!isProjectileWalkable(nx, ny, boarding.airlockOpen)) {
        hitWall = true;
        break;
      }
      // Check tactical cover block (sandbags/consoles/crates absorb shots unless piercing and past close spawn!)
      if (!pr.pierceShield && pr.life < 0.85 && isPointInsideCover(nx, ny, pr.shipId, 2)) {
        hitWall = true;
        break;
      }
      pr.x = nx;
      pr.y = ny;

      if (pr.team === 'ally') {
        // Check boss steel blast doors
        if (boarding.isBossBattle && boarding.blastDoors && pr.shipId === 'enemy') {
          for (const door of boarding.blastDoors) {
            if (door.broken) continue;
            if (pr.x >= door.x && pr.x <= door.x + door.w && pr.y >= door.y && pr.y <= door.y + door.h) {
              door.hp = Math.max(0, door.hp - pr.dmg);
              hit = true;
              if (door.hp <= 0) {
                door.broken = true;
                result.events.push(`🔓 Đã phá tung ${door.label}! Có thể đánh phá phòng!`);
              }
              break;
            }
          }
          if (hit) break;
        }
        // Check boss auto-turrets
        if (boarding.isBossBattle && boarding.autoTurrets && pr.shipId === 'enemy') {
          for (const tur of boarding.autoTurrets) {
            if (tur.destroyed) continue;
            if (Math.hypot(tur.x - pr.x, tur.y - pr.y) <= 24) {
              tur.hp = Math.max(0, tur.hp - pr.dmg);
              hit = true;
              if (tur.hp <= 0) {
                tur.destroyed = true;
                result.events.push(`💥 Đã phá hủy ${tur.label}!`);
              }
              break;
            }
          }
          if (hit) break;
        }
        for (const en of enemyShip.crew) {
          if (en.isDowned || en.inBrig || en.shipId !== pr.shipId) continue;
          if (Math.hypot(en.x - pr.x, en.y - pr.y) <= 24) {
            en.hp5 = Math.max(0, en.hp5 - pr.dmg);
            hit = true;
            const shooter = players.get(pr.ownerId);
            const killedNow = en.hp5 <= 0;
            if (shooter) {
              recordBattleContribution(boarding, shooter.id, shooter.name, Boolean(shooter.isBot), pr.dmg, killedNow ? 1 : 0, 0);
            }
            if (killedNow) {
              en.isDowned = true;
              en.vx = 0;
              en.vy = 0;
              en.isMoving = false;
              en.carrierIds = [];
              en.treatProgress = 0;
              boarding.enemiesDownedCount += 1;
              if (en.isCommander && boarding.objectives && !boarding.objectives.captainDowned) {
                boarding.objectives.captainDowned = true;
                result.bonusCredits = (result.bonusCredits ?? 0) + 45;
                result.bonusMorale = (result.bonusMorale ?? 0) + 12;
                if (shooter) awardRankPoints(shooter, 45);
                result.events.push(`👑 HẠ GỤC ${en.name}! (+45🪙) Bắt sống về Phòng Giam để nhận thưởng lớn (+120🪙)!`);
              } else {
                result.events.push(`⚔ Hạ gục ${en.name} (0/${en.maxHp5} HP)! Có thể khiêng về Phòng Giam Cánh Tây!`);
              }
            }
            break;
          }
        }
      } else {
        for (const al of allAllies) {
          if (al.isDowned || (al.shipId ?? 'k8') !== pr.shipId) continue;
          if (Math.hypot(al.x - pr.x, al.y - pr.y) <= 24) {
            hit = true;
            const armorUpg = getWeaponStatsFromUpgrades(al.armoryUpgrades);
            const hasNanoShield =
              !pr.pierceShield &&
              al.inventory?.some((it) => it.type === 'nano_shield' && it.durability > 0) &&
              now >= (al.nanoShieldReadyAt ?? 0);
            if (hasNanoShield) {
              al.nanoShieldReadyAt = now + armorUpg.shieldCdMs;
              result.events.push(`🛡 Giáp Nano của ${al.name} đã chặn 1 đòn!`);
              break;
            }
            const nextHp5 = Math.max(0, getUnitHp5(al) - pr.dmg);
            syncVitalsFromHp5(al, nextHp5);
            result.damagedPlayers.push(al);
            if (nextHp5 <= 0) {
              al.isDowned = true;
              al.downedAt = now;
              al.carrierIds = [];
              al.treatmentProgress = 0;
              al.vx = 0;
              al.vy = 0;
              al.isMoving = false;
              result.downedPlayers.push(al);
              result.events.push(`🆘 ${al.name} đã bị thương (0/${MAX_BOARDING_HP} HP)! AI đồng đội đang chạy tới khiêng về Phòng khám!`);
            }
            break;
          }
        }
      }
      if (hit) break;
    }

    pr.life -= dtSec;
    if (hit || hitWall || pr.life <= 0) {
      boarding.projectiles.splice(i, 1);
    }
  }

  // 4. Bridge (Helm) 10s capture progress & Surrender check!
  if (!enemyShip.surrendered) {
    const alliesOnBridge = allAllies.some((a) => !a.isDowned && a.shipId === 'enemy' && a.roomId === 'helm');
    const enemiesOnBridge = enemyShip.crew.some((e) => !e.isDowned && !e.inBrig && e.shipId === 'enemy' && e.roomId === 'helm');
    if (alliesOnBridge && !enemiesOnBridge) {
      boarding.bridgeCaptureProgress = Math.min(
        BRIDGE_CAPTURE_SECONDS,
        (boarding.bridgeCaptureProgress ?? 0) + dtSec
      );
    } else if (!alliesOnBridge && (boarding.bridgeCaptureProgress ?? 0) > 0) {
      boarding.bridgeCaptureProgress = Math.max(0, (boarding.bridgeCaptureProgress ?? 0) - dtSec * 0.4);
    }
    if (canEnemyShipSurrender(boarding)) {
      enemyShip.surrendered = true;
      boarding.phase = 'surrendered';
      result.events.push(`🏳 ${enemyShip.name} ĐẦU HÀNG! Chọn Tháo rã lấy tài nguyên hiếm hoặc Thu giữ làm tàu hộ tống!`);
    }
  }

  // 4.5 Exciting Boarding Objectives: Enemy Reactor Core Sabotage, Hostage Rescue & K-8 Surprise Raid goal!
  if (boarding.objectives && !enemyShip.surrendered) {
    const obj = boarding.objectives;
    // (a) Enemy Reactor Core Sabotage (hold inside enemy main_engine for 5s)
    if (!obj.coreSabotage.completed) {
      const allyNearCore = allAllies.some(
        (a) =>
          !a.isDowned &&
          a.shipId === 'enemy' &&
          Math.hypot(a.x - obj.coreSabotage.x, a.y - obj.coreSabotage.y) <= 135
      );
      if (allyNearCore) {
        obj.coreSabotage.progressSec = Math.min(
          obj.coreSabotage.durationSec,
          obj.coreSabotage.progressSec + dtSec
        );
        if (obj.coreSabotage.progressSec >= obj.coreSabotage.durationSec) {
          obj.coreSabotage.completed = true;
          const hullDmg = Math.round(enemyShip.maxHullHp * 0.55);
          enemyShip.hullHp = Math.max(0, enemyShip.hullHp - hullDmg);
          if (!enemyShip.sabotagedRooms.includes('main_engine')) {
            enemyShip.sabotagedRooms.push('main_engine');
          }
          boarding.sabotageCount += 1;
          hazards.resources.crystals = Math.min(99, hazards.resources.crystals + 2);
          hazards.resources.engineOil = Math.min(99, hazards.resources.engineOil + 2);
          result.bonusCredits = (result.bonusCredits ?? 0) + obj.coreSabotage.rewardCredits;
          result.bonusMorale = (result.bonusMorale ?? 0) + 15;
          result.events.push(
            `💥 PHÁ HỦY LÕI PHẢN ỨNG ${enemyShip.name}! (-${hullDmg} Vỏ tàu, +${obj.coreSabotage.rewardCredits}🪙, +2 Tinh thể & Dầu máy!)`
          );
          if (canEnemyShipSurrender(boarding)) {
            enemyShip.surrendered = true;
            boarding.phase = 'surrendered';
            result.events.push(`🏳 ${enemyShip.name} mất Lõi Phản Ứng và ĐẦU HÀNG!`);
          }
        }
      } else if (obj.coreSabotage.progressSec > 0) {
        obj.coreSabotage.progressSec = Math.max(0, obj.coreSabotage.progressSec - dtSec * 0.25);
      }
    }

    // (b) Hostage Rescue inside enemy ship (hold near hostage for 4s)
    if (!obj.hostageRescue.rescued) {
      const allyNearHostage = allAllies.some(
        (a) =>
          !a.isDowned &&
          a.shipId === 'enemy' &&
          Math.hypot(a.x - obj.hostageRescue.x, a.y - obj.hostageRescue.y) <= 135
      );
      if (allyNearHostage) {
        obj.hostageRescue.progressSec = Math.min(
          obj.hostageRescue.durationSec,
          obj.hostageRescue.progressSec + dtSec
        );
        if (obj.hostageRescue.progressSec >= obj.hostageRescue.durationSec) {
          obj.hostageRescue.rescued = true;
          hazards.resources.medkits = Math.min(99, hazards.resources.medkits + 2);
          hazards.resources.rations = Math.min(99, hazards.resources.rations + 2);
          result.bonusCredits = (result.bonusCredits ?? 0) + obj.hostageRescue.rewardCredits;
          result.bonusMorale = (result.bonusMorale ?? 0) + 20;
          result.events.push(
            `🆘 GIẢI CỨU THÀNH CÔNG ${obj.hostageRescue.name}! (+${obj.hostageRescue.rewardCredits}🪙, +2 Y tế, +2 Lương thực, +20 Tinh thần!)`
          );
        }
      } else if (obj.hostageRescue.progressSec > 0) {
        obj.hostageRescue.progressSec = Math.max(0, obj.hostageRescue.progressSec - dtSec * 0.25);
      }
    }

    // (c) Enemy counter-raid / surprise ambush objective on K-8!
    if (boarding.isCounterRaid && obj.k8RaidTarget && !enemyShip.surrendered) {
      const targetKey = obj.k8RaidTarget;
      const targetRoom = targetKey === 'brig' ? null : getRoomById(targetKey);
      const tx = targetKey === 'brig' ? K8_BRIG_ZONE.centerX : (targetRoom?.waypointX ?? K8_BRIG_ZONE.centerX);
      const ty = targetKey === 'brig' ? K8_BRIG_ZONE.centerY : (targetRoom?.waypointY ?? K8_BRIG_ZONE.centerY);
      const enemyNearTarget = enemyShip.crew.some(
        (e) => !e.isDowned && !e.inBrig && e.shipId === 'k8' && Math.hypot(e.x - tx, e.y - ty) <= 135
      );
      const allyDefending = allAllies.some(
        (a) => !a.isDowned && (a.shipId ?? 'k8') === 'k8' && Math.hypot(a.x - tx, a.y - ty) <= 145
      );
      const dur = obj.k8RaidDurationSec ?? 8;
      if (enemyNearTarget && !allyDefending) {
        obj.k8RaidProgressSec = Math.min(dur, (obj.k8RaidProgressSec ?? 0) + dtSec);
        if (obj.k8RaidProgressSec >= dur) {
          obj.k8RaidProgressSec = 0;
          if (targetKey === 'brig' && hazards.prisoners && hazards.prisoners.length > 0) {
            const freed = hazards.prisoners.pop()!;
            result.events.push(`🚨 BÁO ĐỘNG! Địch đã phá Phòng Giam và giải cứu tù binh ${freed.name}!`);
            if (hazards.prisoners.length === 0) {
              obj.k8RaidTarget = 'electrical';
            }
          } else {
            hazards.powerLevel = Math.max(15, (hazards.powerLevel ?? 100) - 22);
            hazards.shieldHitsLeft = Math.max(0, hazards.shieldHitsLeft - 1);
            hazards.oxygenLevel = Math.max(25, hazards.oxygenLevel - 10);
            result.events.push(
              `💥 Địch đã phá hoại ${targetRoom?.shortName ?? 'hệ thống'} trên Tàu K-8! (-22% Điện, -10% O₂, -1 Khiên!)`
            );
            const nextTargets: RoomId[] = ['electrical', 'main_engine', 'helm', 'shields'];
            const idx = nextTargets.indexOf(targetKey as RoomId);
            obj.k8RaidTarget = nextTargets[(idx + 1) % nextTargets.length];
          }
        }
      } else if (!enemyNearTarget && (obj.k8RaidProgressSec ?? 0) > 0) {
        obj.k8RaidProgressSec = Math.max(0, (obj.k8RaidProgressSec ?? 0) - dtSec * 0.4);
      }
    }
  }

  // 5. Space weather incidents during active boarding battle!
  if (boarding.weather && now >= boarding.weather.endsAt) {
    boarding.weather = null;
    boarding.nextWeatherAt = now + 26000;
  } else if (boarding.weather && !boarding.weather.resolved && now >= boarding.weather.nextTickAt) {
    boarding.weather.nextTickAt = now + 6500;
    if (boarding.weather.kind === 'meteor_shower') {
      hazards.oxygenLevel = Math.max(15, hazards.oxygenLevel - 3);
      hazards.shieldHitsLeft = Math.max(0, hazards.shieldHitsLeft - 1);
      result.events.push('☄ Mưa thiên thạch cọ xát vỏ Tàu K-8 (-O₂ / -Khiên)! Nhóm ở lại cần xử lý gấp!');
    } else if (boarding.weather.kind === 'solar_flare') {
      hazards.powerLevel = Math.max(10, (hazards.powerLevel ?? 100) - 5);
      result.events.push('☀ Bão mặt trời làm sụt điện Tàu K-8!');
    }
  } else if (!boarding.weather && boarding.nextWeatherAt && now >= boarding.nextWeatherAt && boarding.phase === 'engaged') {
    boarding.weather = spawnRandomBoardingWeather(now);
    result.events.push(`⚡ ${boarding.weather.title} ${boarding.weather.description}`);
  }

  // 5.5 Enemy attacker squad disengagement:
  // - Counter-raid / ambush ends cleanly once retreating raiders have withdrawn back off K-8!
  // - Non-boss regular battles surrender if only 1-2 routed enemies remain heavily outnumbered with damaged hull.
  if (!isLinkedPvp && boarding.enemyRetreating && !enemyShip.surrendered && boarding.phase !== 'retreating') {
    const livingEnemiesNow = enemyShip.crew.filter((e) => !e.isDowned && !e.inBrig);
    const livingOnK8Now = livingEnemiesNow.filter((e) => e.shipId === 'k8').length;
    const alliesOnEnemyNow = allAllies.filter((a) => !a.isDowned && a.shipId === 'enemy').length;
    const hullRatioNow = enemyShip.hullHp / Math.max(1, enemyShip.maxHullHp);

    if (boarding.isCounterRaid && livingOnK8Now === 0) {
      const finished = retreatFromBoarding(boarding, allAllies, now);
      boarding.lastSummary = `Đẩy lùi thành công! Phe tấn công địch đã rút lui khỏi Tàu K-8 (${finished.extractedDowned.length} đồng đội bị thương về Phòng khám).`;
      result.retreatCompleted = finished;
      result.events.push('🏳 Phe tấn công địch đã rút lui hoàn toàn khỏi Tàu K-8! Cửa ra/vào đã đóng.');
      return result;
    }

    if (
      !boarding.isCounterRaid &&
      !enemyShip.isBoss &&
      livingEnemiesNow.length <= 2 &&
      alliesOnEnemyNow >= livingEnemiesNow.length + 2 &&
      hullRatioNow <= 0.5
    ) {
      enemyShip.surrendered = true;
      boarding.phase = 'surrendered';
      result.events.push(`🏳 ${enemyShip.name} còn quá ít quân (${livingEnemiesNow.length}) nên đã đầu hàng để bảo toàn tính mạng!`);
    }
  }

  // 6. Finalize physical retreat once nobody remains on the enemy ship (or safety fallback if zero living bots exist)
  if (boarding.phase === 'retreating') {
    const remainingOnEnemy = allAllies.filter((a) => a.shipId === 'enemy');
    const livingBotsAnywhere = allAllies.filter((a) => a.isBot && !a.isDowned);
    const onlyDownedLeftNoBots =
      remainingOnEnemy.length > 0 &&
      remainingOnEnemy.every((a) => a.isDowned) &&
      livingBotsAnywhere.length === 0 &&
      now - (boarding.retreatStartedAt ?? now) >= 8000;
    if (remainingOnEnemy.length === 0 || onlyDownedLeftNoBots) {
      const finished = retreatFromBoarding(boarding, allAllies, now);
      result.retreatCompleted = finished;
      result.events.push(
        finished.victory
          ? `🏆 Hoàn tất rút lui thắng lợi! Đã đưa ${finished.extractedDowned.length} đồng đội bị thương về Phòng khám.`
          : `✅ Toàn đội đã rút lui về Tàu K-8 an toàn! (${finished.extractedDowned.length} đồng đội bị thương đã vào Phòng khám.)`
      );
    }
  }

  return result;
}
