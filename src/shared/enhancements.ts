import { getRoomById } from './shipLayout';
import { getShipResources, MAX_RESOURCE_STACK } from './shipHazards';
import type {
  CrewSpecialty,
  DefenseKind,
  DifficultyLevel,
  GameMode,
  InventoryItem,
  MapPing,
  MapPingKind,
  PlayerRole,
  PlayerState,
  RoomId,
  RoomSettings,
  ShipDefense,
  ShipHazardState,
  ShipUpgrades,
  ZombieVariant,
} from './types';

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  targetCrewCount: 9,
  zombieSpeedMul: 1.0,
  zombiePrepSec: 180,
  faultsPerRound: 5,
  difficulty: 'normal',
  perfMode: 'normal',
};

export function getDefaultSettingsForMode(gameMode: GameMode): RoomSettings {
  return {
    ...DEFAULT_ROOM_SETTINGS,
    targetCrewCount: gameMode === 'zombie' ? 11 : 9,
    zombiePrepSec: gameMode === 'zombie' ? 180 : 120,
    faultsPerRound: gameMode === 'survival' ? 6 : 5,
    perfMode: 'normal',
  };
}

export function sanitizeRoomSettings(
  raw: Partial<RoomSettings> | undefined,
  gameMode: GameMode = 'classic'
): RoomSettings {
  const base = getDefaultSettingsForMode(gameMode);
  if (!raw || typeof raw !== 'object') return base;
  const crew = Number(raw.targetCrewCount);
  const zSpeed = Number(raw.zombieSpeedMul);
  const prep = Number(raw.zombiePrepSec);
  const faults = Number(raw.faultsPerRound);
  const diff: DifficultyLevel =
    raw.difficulty === 'easy' || raw.difficulty === 'hard' || raw.difficulty === 'normal'
      ? raw.difficulty
      : base.difficulty;
  const perfMode: 'normal' | 'eco' = raw.perfMode === 'eco' ? 'eco' : 'normal';
  return {
    targetCrewCount: Number.isFinite(crew) ? Math.max(6, Math.min(32, Math.round(crew))) : base.targetCrewCount,
    zombieSpeedMul: Number.isFinite(zSpeed) ? Math.max(0.7, Math.min(1.5, Math.round(zSpeed * 20) / 20)) : base.zombieSpeedMul,
    zombiePrepSec: Number.isFinite(prep) ? Math.max(60, Math.min(240, Math.round(prep / 30) * 30)) : base.zombiePrepSec,
    faultsPerRound: Number.isFinite(faults) ? Math.max(3, Math.min(8, Math.round(faults))) : base.faultsPerRound,
    difficulty: diff,
    perfMode,
  };
}

export function getDifficultyMultipliers(difficulty: DifficultyLevel = 'normal'): {
  zombieDmg: number;
  zombieHp: number;
  powerDrain: number;
  repairDurationMul: number;
} {
  if (difficulty === 'easy') {
    return { zombieDmg: 0.75, zombieHp: 0.85, powerDrain: 0.75, repairDurationMul: 1.25 };
  }
  if (difficulty === 'hard') {
    return { zombieDmg: 1.35, zombieHp: 1.25, powerDrain: 1.3, repairDurationMul: 0.82 };
  }
  return { zombieDmg: 1, zombieHp: 1, powerDrain: 1, repairDurationMul: 1 };
}

// --- Crew Specialties (Classic mode) ---
export const CREW_SPECIALTIES: CrewSpecialty[] = ['engineer', 'medic', 'scout', 'mechanic'];

export const CREW_SPECIALTY_META: Record<
  CrewSpecialty,
  { name: string; shortName: string; desc: string; color: string; badgeClass: string }
> = {
  engineer: {
    name: 'Kỹ sư',
    shortName: 'Kỹ sư',
    desc: 'Sửa trạm nhanh hơn (+35% điểm & giữ độ bền cờ-lê)',
    color: '#fbbf24',
    badgeClass: 'border-amber-400/60 bg-amber-950/75 text-amber-200',
  },
  medic: {
    name: 'Bác sĩ',
    shortName: 'Bác sĩ',
    desc: 'Hồi máu tốt hơn (+50%) & xem tình trạng sức khỏe đội',
    color: '#34d399',
    badgeClass: 'border-emerald-400/60 bg-emerald-950/75 text-emerald-200',
  },
  scout: {
    name: 'Trinh sát',
    shortName: 'Trinh sát',
    desc: 'Chạy nhanh (+12%), đèn pin xa & dò radar hiệu quả',
    color: '#38bdf8',
    badgeClass: 'border-sky-400/60 bg-sky-950/75 text-sky-200',
  },
  mechanic: {
    name: 'Thợ máy',
    shortName: 'Thợ máy',
    desc: 'Thu thập & điều chế ra thêm +1 tài nguyên',
    color: '#fb923c',
    badgeClass: 'border-orange-400/60 bg-orange-950/75 text-orange-200',
  },
};

export function assignCrewSpecialties(
  playerIds: string[],
  roles: Map<string, PlayerRole>,
  rng: () => number = Math.random
): Map<string, CrewSpecialty> {
  const result = new Map<string, CrewSpecialty>();
  const crewIds = playerIds.filter((id) => (roles.get(id) ?? 'crew') === 'crew');
  const shuffled = [...crewIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  shuffled.forEach((id, idx) => {
    result.set(id, CREW_SPECIALTIES[idx % CREW_SPECIALTIES.length]);
  });
  return result;
}

// --- Zombie Variants ---
export const ZOMBIE_VARIANT_META: Record<
  ZombieVariant,
  { label: string; shortLabel: string; body: string; arm: string; border: string; eye: string; scale: number }
> = {
  normal: {
    label: 'Zombie thường',
    shortLabel: 'Thường',
    body: '#4d7c0f',
    arm: '#65a30d',
    border: '#1a2e05',
    eye: '#ef4444',
    scale: 1,
  },
  runner: {
    label: 'Zombie chạy nhanh',
    shortLabel: 'Nhanh',
    body: '#0f766e',
    arm: '#2dd4bf',
    border: '#042f2e',
    eye: '#38bdf8',
    scale: 0.9,
  },
  tank: {
    label: 'Zombie tăng giáp',
    shortLabel: 'Tăng',
    body: '#7f1d1d',
    arm: '#b91c1c',
    border: '#fca5a5',
    eye: '#fbbf24',
    scale: 1.32,
  },
  spitter: {
    label: 'Zombie phun độc',
    shortLabel: 'Độc',
    body: '#581c87',
    arm: '#a855f7',
    border: '#d9f99d',
    eye: '#a3e635',
    scale: 1.05,
  },
};

export function pickZombieVariant(level: number, rng: () => number = Math.random): ZombieVariant {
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

export function applyZombieVariantStats(
  base: { maxHp: number; speed: number; damage: number },
  variant: ZombieVariant,
  speedMul = 1,
  difficulty: DifficultyLevel = 'normal'
): { maxHp: number; speed: number; damage: number } {
  const diff = getDifficultyMultipliers(difficulty);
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
    maxHp: Math.max(1, Math.round(maxHp * diff.zombieHp)),
    speed: Math.max(60, Math.round(speed * speedMul)),
    damage: Math.max(4, Math.round(damage * diff.zombieDmg)),
  };
}

// --- Defenses (Barricade & Auto-Turret) ---
export const DEFENSE_MAX_TOTAL = 8;
export const DEFENSE_PROTECTED_ROOMS: RoomId[] = ['helm', 'electrical', 'medbay'];

export const DEFENSE_CATALOG: Record<
  DefenseKind,
  {
    name: string;
    shortName: string;
    maxHp: number;
    cost: { rawOre?: number; supplyCrates?: number; ammo?: number };
    costLabel: string;
    range: number;
    fireCooldownMs: number;
    damage: number;
    color: string;
  }
> = {
  barricade: {
    name: 'Rào chắn gia cố',
    shortName: 'Rào chắn',
    maxHp: 8,
    cost: { rawOre: 2, supplyCrates: 1 },
    costLabel: '2 Quặng · 1 Tiếp tế',
    range: 70,
    fireCooldownMs: 0,
    damage: 0,
    color: '#fbbf24',
  },
  turret: {
    name: 'Ụ súng tự động',
    shortName: 'Ụ súng',
    maxHp: 6,
    cost: { supplyCrates: 1, ammo: 4 },
    costLabel: '1 Tiếp tế · 4 Đạn',
    range: 340,
    fireCooldownMs: 1100,
    damage: 1,
    color: '#38bdf8',
  },
};

export function canPlaceDefense(
  state: ShipHazardState,
  kind: DefenseKind
): { ok: boolean; reason?: string } {
  const defenses = state.defenses ?? [];
  if (defenses.length >= DEFENSE_MAX_TOTAL) {
    return { ok: false, reason: `Đã đạt tối đa ${DEFENSE_MAX_TOTAL} công trình phòng thủ.` };
  }
  const res = getShipResources(state);
  const cost = DEFENSE_CATALOG[kind].cost;
  if ((cost.rawOre ?? 0) > res.rawOre) {
    return { ok: false, reason: `Thiếu Quặng thô (cần ${cost.rawOre}).` };
  }
  if ((cost.supplyCrates ?? 0) > res.supplyCrates) {
    return { ok: false, reason: `Thiếu Kiện tiếp tế (cần ${cost.supplyCrates}).` };
  }
  if ((cost.ammo ?? 0) > state.ammoCount) {
    return { ok: false, reason: `Thiếu Đạn (cần ${cost.ammo}).` };
  }
  return { ok: true };
}

export function placeShipDefense(
  state: ShipHazardState,
  kind: DefenseKind,
  roomId: RoomId,
  x: number,
  y: number,
  placedBy: string,
  id: string
): ShipHazardState {
  const res = { ...getShipResources(state) };
  const cfg = DEFENSE_CATALOG[kind];
  if (cfg.cost.rawOre) res.rawOre = Math.max(0, res.rawOre - cfg.cost.rawOre);
  if (cfg.cost.supplyCrates) res.supplyCrates = Math.max(0, res.supplyCrates - cfg.cost.supplyCrates);
  const ammoCount = cfg.cost.ammo ? Math.max(0, state.ammoCount - cfg.cost.ammo) : state.ammoCount;

  const def: ShipDefense = {
    id,
    kind,
    roomId,
    x: Math.round(x),
    y: Math.round(y),
    hp: cfg.maxHp,
    maxHp: cfg.maxHp,
    placedBy,
  };
  return {
    ...state,
    resources: res,
    ammoCount,
    defenses: [...(state.defenses ?? []), def],
  };
}

// --- Room-Wide Disinfect Fog (from bio_lab) ---
export const FOG_COST_CRYSTALS = 1;
export const FOG_COST_OXYGEN = 10;
export const FOG_DURATION_MS = 35_000;

export function canActivateFog(state: ShipHazardState, roomId: RoomId): { ok: boolean; reason?: string } {
  const res = getShipResources(state);
  if (res.crystals < FOG_COST_CRYSTALS) {
    return { ok: false, reason: `Cần ${FOG_COST_CRYSTALS} Tinh thể để phun sương khử trùng.` };
  }
  if (state.oxygenLevel < 30) {
    return { ok: false, reason: 'O₂ quá thấp (<30%), hãy bơm thêm O₂ trước!' };
  }
  const already = (state.outbreak?.fogZones ?? []).some((f) => f.roomId === roomId);
  if (already) {
    return { ok: false, reason: 'Phòng này đang có sương khử trùng.' };
  }
  return { ok: true };
}

export function activateDisinfectFog(
  state: ShipHazardState,
  roomId: RoomId,
  activatedBy: string,
  now: number,
  id: string
): ShipHazardState {
  const res = { ...getShipResources(state) };
  res.crystals = Math.max(0, res.crystals - FOG_COST_CRYSTALS);
  const oxygenLevel = Math.max(15, Math.round((state.oxygenLevel - FOG_COST_OXYGEN) * 10) / 10);
  const zone = { id, roomId, startedAt: now, expiresAt: now + FOG_DURATION_MS, activatedBy };
  return {
    ...state,
    oxygenLevel,
    resources: res,
    outbreak: {
      ...state.outbreak,
      fogZones: [...(state.outbreak?.fogZones ?? []), zone],
    },
  };
}

// --- Shared Ship Upgrades ---
export function createInitialUpgrades(): ShipUpgrades {
  return {
    backupBattery: 0,
    moveSpeed: 0,
    oxygenRegen: 0,
    flashlightBoost: 0,
  };
}

export const UPGRADE_MAX_LEVEL = 3;

export const UPGRADE_CATALOG: Record<
  keyof ShipUpgrades,
  { name: string; desc: string; oreCostBase: number; crystalCostBase: number; color: string }
> = {
  backupBattery: {
    name: 'Pin dự phòng',
    desc: 'Lâu mất điện hơn (-22% tốc độ tụt pin mỗi cấp)',
    oreCostBase: 2,
    crystalCostBase: 1,
    color: '#fbbf24',
  },
  moveSpeed: {
    name: 'Giày từ trường',
    desc: 'Tăng tốc độ di chuyển cả đội (+8% mỗi cấp)',
    oreCostBase: 2,
    crystalCostBase: 1,
    color: '#38bdf8',
  },
  oxygenRegen: {
    name: 'Máy O₂ tự hồi',
    desc: 'Tự động hồi O₂ cho toàn tàu mỗi giây',
    oreCostBase: 1,
    crystalCostBase: 2,
    color: '#34d399',
  },
  flashlightBoost: {
    name: 'Đèn pha tàu',
    desc: 'Tăng tầm xa & góc chiếu đèn pin khi mất điện',
    oreCostBase: 1,
    crystalCostBase: 1,
    color: '#fef08a',
  },
};

export function getUpgradeCost(
  upgrades: ShipUpgrades | undefined,
  key: keyof ShipUpgrades
): { rawOre: number; crystals: number; nextLevel: number } {
  const cur = upgrades?.[key] ?? 0;
  const meta = UPGRADE_CATALOG[key];
  return {
    rawOre: meta.oreCostBase + cur,
    crystals: meta.crystalCostBase + cur,
    nextLevel: cur + 1,
  };
}

export function canPurchaseUpgrade(
  state: ShipHazardState,
  key: keyof ShipUpgrades
): { ok: boolean; reason?: string } {
  const up = state.upgrades ?? createInitialUpgrades();
  if (up[key] >= UPGRADE_MAX_LEVEL) {
    return { ok: false, reason: 'Đã đạt cấp tối đa!' };
  }
  const cost = getUpgradeCost(up, key);
  const res = getShipResources(state);
  if (res.rawOre < cost.rawOre) return { ok: false, reason: `Thiếu Quặng (cần ${cost.rawOre}).` };
  if (res.crystals < cost.crystals) return { ok: false, reason: `Thiếu Tinh thể (cần ${cost.crystals}).` };
  return { ok: true };
}

export function applyUpgradePurchase(
  state: ShipHazardState,
  key: keyof ShipUpgrades
): ShipHazardState {
  const up: ShipUpgrades = { ...(state.upgrades ?? createInitialUpgrades()) };
  const cost = getUpgradeCost(up, key);
  const res = { ...getShipResources(state) };
  res.rawOre = Math.max(0, Math.min(MAX_RESOURCE_STACK, res.rawOre - cost.rawOre));
  res.crystals = Math.max(0, Math.min(MAX_RESOURCE_STACK, res.crystals - cost.crystals));
  up[key] = Math.min(UPGRADE_MAX_LEVEL, up[key] + 1);
  return { ...state, resources: res, upgrades: up, crewScore: state.crewScore + 60 };
}

export function getPowerDrainMultiplier(
  upgrades: ShipUpgrades | undefined,
  difficulty: DifficultyLevel = 'normal'
): number {
  const bat = upgrades?.backupBattery ?? 0;
  const diffMul = getDifficultyMultipliers(difficulty).powerDrain;
  return Math.max(0.28, (1 - bat * 0.22) * diffMul);
}

export function getOxygenRegenPerSec(upgrades: ShipUpgrades | undefined): number {
  const lv = upgrades?.oxygenRegen ?? 0;
  return lv * 0.45;
}

// --- Map Pings ---
export const PING_DURATION_MS = 14_000;
export const MAX_ACTIVE_PINGS = 5;

export const MAP_PING_META: Record<MapPingKind, { label: string; short: string; color: string; symbol: string }> = {
  zombie: { label: 'Zombie ở đây!', short: 'Zombie!', color: '#a3e635', symbol: '☣' },
  need_oil: { label: 'Cần dầu động cơ!', short: 'Cần dầu!', color: '#fbbf24', symbol: '⚡' },
  on_my_way: { label: 'Tôi đang tới!', short: 'Tôi đi!', color: '#38bdf8', symbol: '➤' },
  help: { label: 'Cần hỗ trợ!', short: 'Cứu!', color: '#fb7185', symbol: '❗' },
};

export function createMapPing(
  kind: MapPingKind,
  roomId: RoomId,
  player: Pick<PlayerState, 'id' | 'name' | 'colorId'>,
  now: number,
  id: string,
  customX?: number,
  customY?: number
): MapPing {
  const room = getRoomById(roomId);
  const meta = MAP_PING_META[kind];
  return {
    id,
    kind,
    roomId,
    x: typeof customX === 'number' ? Math.round(customX) : room?.waypointX ?? 2200,
    y: typeof customY === 'number' ? Math.round(customY) : room?.waypointY ?? 1800,
    label: meta.label,
    playerId: player.id,
    playerName: player.name,
    colorId: player.colorId,
    createdAt: now,
    expiresAt: now + PING_DURATION_MS,
  };
}

export function pruneExpiredPings(pings: MapPing[] | undefined, now: number): MapPing[] {
  if (!pings || pings.length === 0) return [];
  return pings.filter((p) => p.expiresAt > now).slice(-MAX_ACTIVE_PINGS);
}

// --- Mission Combo Streak ---
export const COMBO_WINDOW_MS = 45_000;

export function applyMissionCombo(
  player: PlayerState,
  now: number
): { nextCombo: number; comboExpiresAt: number; bonusScore: number; toolSave: boolean } {
  const active = Boolean(player.comboExpiresAt && now <= player.comboExpiresAt);
  const nextCombo = active ? Math.min(8, (player.missionCombo ?? 0) + 1) : 1;
  const comboExpiresAt = now + COMBO_WINDOW_MS;
  const bonusScore = nextCombo >= 2 ? (nextCombo - 1) * 20 : 0;
  const toolSave = nextCombo >= 3;
  return { nextCombo, comboExpiresAt, bonusScore, toolSave };
}

export function getPlayerSpeedMultiplier(
  player: PlayerState | undefined,
  upgrades: ShipUpgrades | undefined,
  now: number
): number {
  let mul = 1;
  mul += (upgrades?.moveSpeed ?? 0) * 0.08;
  if (player?.specialty === 'scout') mul += 0.12;
  if (player?.comboExpiresAt && now <= player.comboExpiresAt && (player.missionCombo ?? 0) >= 2) {
    mul += 0.1;
  }
  return Math.min(1.5, mul);
}

// --- Flashlight Profile ---
export function getFlashlightProfile(
  inventory: InventoryItem[] | undefined,
  upgrades: ShipUpgrades | undefined,
  specialty?: CrewSpecialty
): { hasFlashlight: boolean; innerR: number; outerR: number; coneLen: number; coneHalfAngle: number } {
  const boostLv = upgrades?.flashlightBoost ?? 0;
  const hasFlashlight = Boolean((inventory ?? []).some((i) => i.type === 'flashlight' && i.durability > 0));
  const scoutBonus = specialty === 'scout' ? 1.16 : 1;
  const upMul = 1 + boostLv * 0.16;

  if (!hasFlashlight) {
    return {
      hasFlashlight: false,
      innerR: Math.round(78 * upMul * scoutBonus),
      outerR: Math.round(138 * upMul * scoutBonus),
      coneLen: 0,
      coneHalfAngle: 0,
    };
  }
  return {
    hasFlashlight: true,
    innerR: Math.round(115 * upMul * scoutBonus),
    outerR: Math.round(215 * upMul * scoutBonus),
    coneLen: Math.round(420 * upMul * scoutBonus),
    coneHalfAngle: 0.42 + boostLv * 0.06,
  };
}

// --- CCTV Key Security Rooms ---
export const CCTV_ROOMS: RoomId[] = [
  'lounge',
  'electrical',
  'main_engine',
  'medbay',
  'helm',
  'bio_lab',
];
