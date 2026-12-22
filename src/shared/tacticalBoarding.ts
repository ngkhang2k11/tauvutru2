import { getRoomById } from './shipLayout';
import {
  SHIP_SCALE,
  type ArmoryUpgrades,
  type BoardingSquadRole,
  type BoardingState,
  type BoardingWeatherKind,
  type BoardingWeatherState,
  type BossAutoTurret,
  type BossBlastDoor,
  type CapturedPrisoner,
  type EnemyCrewUnit,
  type EscortShip,
  type PlayerState,
  type RoomId,
  type ShipHazardState,
  type ShipResources,
  type ShipSide,
  type TacticalCover,
  type TacticalDeployable,
  type TacticalDeployableKind,
} from './types';

const S = (n: number) => Math.round(n * SHIP_SCALE);

// ============================================================
// 1. VẬT CHẮN & ẨN NẤP (Tactical Cover — Sandbags/Consoles/Crates)
// ============================================================
export const TACTICAL_COVERS: TacticalCover[] = [
  // East spine airlock choke (crucial bridge defense on BOTH K-8 and enemy ship!)
  { id: 'cov_air_w', shipId: 'both', kind: 'sandbag', x: S(4975), y: S(430), w: S(76), h: S(26), label: 'Bao cát' },
  { id: 'cov_air_e', shipId: 'both', kind: 'sandbag', x: S(5105), y: S(430), w: S(76), h: S(26), label: 'Bao cát' },
  { id: 'cov_air_mid', shipId: 'both', kind: 'crate', x: S(5040), y: S(720), w: S(68), h: S(44), label: 'Thùng thép' },

  // Armory tactical defense
  { id: 'cov_arm_1', shipId: 'both', kind: 'crate', x: S(2660), y: S(430), w: S(66), h: S(34), label: 'Thùng đạn' },
  { id: 'cov_arm_2', shipId: 'both', kind: 'sandbag', x: S(2900), y: S(430), w: S(78), h: S(26), label: 'Bao cát' },

  // Helm (Buồng lái) — bridge capture cover shootout!
  { id: 'cov_helm_1', shipId: 'both', kind: 'console', x: S(3880), y: S(1300), w: S(34), h: S(92), label: 'Bàn chỉ huy' },
  { id: 'cov_helm_2', shipId: 'both', kind: 'sandbag', x: S(4120), y: S(1560), w: S(86), h: S(26), label: 'Bao cát' },
  { id: 'cov_helm_3', shipId: 'both', kind: 'console', x: S(4300), y: S(1320), w: S(34), h: S(86), label: 'Bàn radar' },

  // Lounge center hub
  { id: 'cov_lng_n', shipId: 'both', kind: 'sandbag', x: S(2090), y: S(1700), w: S(96), h: S(26), label: 'Bao cát' },
  { id: 'cov_lng_s', shipId: 'both', kind: 'crate', x: S(2100), y: S(1860), w: S(86), h: S(34), label: 'Thùng hàng' },

  // Shields
  { id: 'cov_shd_1', shipId: 'both', kind: 'console', x: S(2740), y: S(1735), w: S(76), h: S(28), label: 'Bàn khiên' },

  // Main Engine
  { id: 'cov_eng_1', shipId: 'both', kind: 'crate', x: S(540), y: S(1240), w: S(42), h: S(86), label: 'Thùng thép' },
  { id: 'cov_eng_2', shipId: 'both', kind: 'sandbag', x: S(660), y: S(1560), w: S(86), h: S(26), label: 'Bao cát' },

  // Medbay
  { id: 'cov_med_1', shipId: 'both', kind: 'console', x: S(1390), y: S(2490), w: S(82), h: S(26), label: 'Bàn y tế' },

  // Cargo Bay
  { id: 'cov_crg_1', shipId: 'both', kind: 'crate', x: S(2740), y: S(2420), w: S(76), h: S(44), label: 'Kiện hàng' },

  // Center corridor choke points
  { id: 'cov_cor_e', shipId: 'both', kind: 'sandbag', x: S(3340), y: S(1420), w: S(30), h: S(88), label: 'Bao cát' },
  { id: 'cov_cor_w', shipId: 'both', kind: 'crate', x: S(980), y: S(1420), w: S(40), h: S(74), label: 'Thùng hàng' },
];

export function getCoversForShip(shipId: ShipSide): TacticalCover[] {
  return TACTICAL_COVERS.filter((c) => c.shipId === 'both' || c.shipId === shipId);
}

/** True if point (x, y) collides with any cover block */
export function isPointInsideCover(x: number, y: number, shipId: ShipSide, pad = 2): boolean {
  for (const c of TACTICAL_COVERS) {
    if (c.shipId !== 'both' && c.shipId !== shipId) continue;
    if (x >= c.x - pad && x <= c.x + c.w + pad && y >= c.y - pad && y <= c.y + c.h + pad) {
      return true;
    }
  }
  return false;
}

/** True if a unit is hugging a nearby cover block (gains visual shield / peeking advantage). */
export function findNearestCoverForUnit(x: number, y: number, shipId: ShipSide, maxRange = 64): TacticalCover | null {
  let best: TacticalCover | null = null;
  let bestD = maxRange;
  for (const c of TACTICAL_COVERS) {
    if (c.shipId !== 'both' && c.shipId !== shipId) continue;
    const cx = Math.max(c.x, Math.min(x, c.x + c.w));
    const cy = Math.max(c.y, Math.min(y, c.y + c.h));
    const d = Math.hypot(x - cx, y - cy);
    if (d <= bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

/** Computes a sheltered stand-point on the opposite side of a cover block away from a threat. */
export function findBestCoverSpot(
  unitX: number,
  unitY: number,
  threatX: number,
  threatY: number,
  shipId: ShipSide,
  searchRadius = 290
): { coverId: string; hideX: number; hideY: number; peekX: number; peekY: number } | null {
  let best: { coverId: string; hideX: number; hideY: number; peekX: number; peekY: number; score: number } | null = null;
  for (const c of TACTICAL_COVERS) {
    if (c.shipId !== 'both' && c.shipId !== shipId) continue;
    const cx = c.x + c.w / 2;
    const cy = c.y + c.h / 2;
    const dUnit = Math.hypot(cx - unitX, cy - unitY);
    if (dUnit > searchRadius) continue;
    const dx = cx - threatX;
    const dy = cy - threatY;
    const dThreat = Math.hypot(dx, dy);
    if (dThreat < 65 || dThreat > 430) continue;
    const nx = dx / dThreat;
    const ny = dy / dThreat;
    // Stand tucked right behind the cover away from threat
    const hideX = cx + nx * (Math.max(c.w, c.h) * 0.55 + 26);
    const hideY = cy + ny * (Math.max(c.w, c.h) * 0.55 + 26);
    // Peek out perpendicular to line of fire to shoot!
    const px = -ny;
    const py = nx;
    const peekX = cx + px * (Math.max(c.w, c.h) * 0.65 + 28);
    const peekY = cy + py * (Math.max(c.w, c.h) * 0.65 + 28);
    const score = dUnit * 0.8 + Math.abs(dThreat - 210) * 0.5;
    if (!best || score < best.score) {
      best = { coverId: c.id, hideX, hideY, peekX, peekY, score };
    }
  }
  return best ? { coverId: best.coverId, hideX: best.hideX, hideY: best.hideY, peekX: best.peekX, peekY: best.peekY } : null;
}

// ============================================================
// 2. VAI TRÒ TỔ ĐỘI ĐỔ BỘ (Boarding Squad Roles)
// ============================================================
export const SQUAD_ROLE_META: Record<
  BoardingSquadRole,
  { id: BoardingSquadRole; label: string; shortLabel: string; badge: string; color: string; desc: string }
> = {
  assault: {
    id: 'assault',
    label: 'Xung kích',
    shortLabel: 'XK',
    badge: '⚔',
    color: '#f43f5e',
    desc: 'Dẫn đầu tấn công địch và chiếm Buồng lái tàu địch.',
  },
  guard: {
    id: 'guard',
    label: 'Hộ vệ cầu',
    shortLabel: 'HV',
    badge: '🛡',
    color: '#38bdf8',
    desc: 'Canh cầu đổ bộ & cửa ra/vào chống địch tràn sang Tàu K-8.',
  },
  medic: {
    id: 'medic',
    label: 'Quân y',
    shortLabel: 'QY',
    badge: '✚',
    color: '#34d399',
    desc: 'Đi sau hồi máu trực tiếp cho đồng đội ngay trên tàu địch.',
  },
  caretaker: {
    id: 'caretaker',
    label: 'Chăm sóc tàu',
    shortLabel: 'CS',
    badge: '🔧',
    color: '#fbbf24',
    desc: 'Ở lại Tàu K-8 làm việc thường lệ, ưu tiên sửa chữa hỏng hóc.',
  },
};

export const SQUAD_ROLE_ORDER: BoardingSquadRole[] = ['assault', 'guard', 'medic', 'caretaker'];

export function cycleSquadRole(current?: BoardingSquadRole): BoardingSquadRole {
  const idx = SQUAD_ROLE_ORDER.indexOf(current ?? 'assault');
  return SQUAD_ROLE_ORDER[(idx + 1) % SQUAD_ROLE_ORDER.length];
}

// ============================================================
// 3. MÌN LASER & BOM KHÓI (Tactical Deployables)
// ============================================================
export const MINE_TRIGGER_RADIUS = 62;
export const MINE_BLAST_RADIUS = 115;
export const MINE_DAMAGE_HP = 4;
export const SMOKE_RADIUS = 140;
export const SMOKE_DURATION_MS = 9500;
export const MINE_DURATION_MS = 90000;

export function createDeployable(
  kind: TacticalDeployableKind,
  shipId: ShipSide,
  team: 'ally' | 'enemy',
  ownerId: string,
  x: number,
  y: number,
  now: number,
  idGen: () => string
): TacticalDeployable {
  return {
    id: idGen(),
    kind,
    shipId,
    team,
    ownerId,
    x,
    y,
    radius: kind === 'smoke_bomb' ? SMOKE_RADIUS : MINE_TRIGGER_RADIUS,
    createdAt: now,
    expiresAt: now + (kind === 'smoke_bomb' ? SMOKE_DURATION_MS : MINE_DURATION_MS),
    armed: kind === 'laser_mine',
  };
}

/** True if either point OR midpoint of the sightline passes through an active smoke cloud on the same ship. */
export function isLineObscuredBySmoke(
  deployables: TacticalDeployable[] | undefined,
  shipId: ShipSide,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  now: number
): boolean {
  if (!deployables || deployables.length === 0) return false;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  for (const dep of deployables) {
    if (dep.kind !== 'smoke_bomb' || dep.shipId !== shipId || now >= dep.expiresAt) continue;
    const t = lenSq > 1 ? Math.max(0, Math.min(1, ((dep.x - x1) * dx + (dep.y - y1) * dy) / lenSq)) : 0;
    const cx = x1 + dx * t;
    const cy = y1 + dy * t;
    if (Math.hypot(dep.x - cx, dep.y - cy) <= dep.radius) return true;
  }
  return false;
}

export function isPointInSmoke(
  deployables: TacticalDeployable[] | undefined,
  shipId: ShipSide,
  x: number,
  y: number,
  now: number
): boolean {
  if (!deployables || deployables.length === 0) return false;
  return deployables.some(
    (dep) => dep.kind === 'smoke_bomb' && dep.shipId === shipId && now < dep.expiresAt && Math.hypot(dep.x - x, dep.y - y) <= dep.radius
  );
}

// ============================================================
// 4. CHIẾM TÀU ĐỊCH & THU GIỮ HẠM ĐỘI (Capture & Escort Fleet)
// ============================================================
export const BRIDGE_CAPTURE_SECONDS = 10;
export const MAX_ESCORT_FLEET = 3;

export const SALVAGE_REWARD_NORMAL: Partial<ShipResources> & { ammo: number; credits: number } = {
  rawOre: 8,
  crystals: 5,
  engineOil: 4,
  spareParts: 5,
  supplyCrates: 3,
  ammo: 14,
  credits: 160,
};

export const SALVAGE_REWARD_BOSS: Partial<ShipResources> & { ammo: number; credits: number } = {
  rawOre: 18,
  crystals: 14,
  engineOil: 12,
  spareParts: 14,
  supplyCrates: 8,
  ammo: 30,
  credits: 420,
};

export function applySalvageReward(
  hazards: ShipHazardState,
  isBoss: boolean
): Partial<ShipResources> & { ammo: number; credits: number } {
  const rew = isBoss ? SALVAGE_REWARD_BOSS : SALVAGE_REWARD_NORMAL;
  const r = hazards.resources;
  r.rawOre = Math.min(99, r.rawOre + (rew.rawOre ?? 0));
  r.crystals = Math.min(99, r.crystals + (rew.crystals ?? 0));
  r.engineOil = Math.min(99, r.engineOil + (rew.engineOil ?? 0));
  r.spareParts = Math.min(99, (r.spareParts ?? 0) + (rew.spareParts ?? 0));
  r.supplyCrates = Math.min(99, r.supplyCrates + (rew.supplyCrates ?? 0));
  hazards.ammoCount = Math.min(99, hazards.ammoCount + rew.ammo);
  return rew;
}

export function addEscortShip(
  hazards: ShipHazardState,
  name: string,
  isBoss: boolean,
  now: number,
  idGen: () => string
): EscortShip[] {
  const cur = hazards.escortFleet ? [...hazards.escortFleet] : [];
  const next: EscortShip = {
    id: idGen(),
    name,
    power: isBoss ? 3 : 1,
    capturedAt: now,
    isBoss,
  };
  cur.push(next);
  // Keep strongest escorts if exceeding cap
  if (cur.length > MAX_ESCORT_FLEET) {
    cur.sort((a, b) => b.power - a.power || b.capturedAt - a.capturedAt);
    cur.length = MAX_ESCORT_FLEET;
  }
  hazards.escortFleet = cur;
  return cur;
}

// ============================================================
// 5. HỆ THỐNG TÙ BINH & PHÒNG GIAM CÁNH TÂY (Prisoner Brig & Ransom)
// ============================================================
/** West Wing Brig zone located clearly inside the West Corridor between aux_engine_1 & main_engine */
export const K8_BRIG_ZONE = {
  x: S(880),
  y: S(1240),
  w: S(220),
  h: S(170),
  centerX: S(990),
  centerY: S(1325),
  interactRange: 175,
};

export function isNearBrigZone(x: number, y: number, shipId: ShipSide = 'k8'): boolean {
  if (shipId !== 'k8') return false;
  return Math.hypot(x - K8_BRIG_ZONE.centerX, y - K8_BRIG_ZONE.centerY) <= K8_BRIG_ZONE.interactRange;
}

export const PRISONER_RANSOM_OPTIONS = {
  credits: { label: 'Chuộc tiền lương', desc: '+95🪙 tiền lương vào ví chỉ huy.', credits: 95 },
  supplies: { label: 'Đổi vật tư hiếm', desc: '+3 Quặng · +2 Tinh thể · +2 Linh kiện · +2 Y tế.', credits: 0 },
  intel: { label: 'Khai thác bản đồ', desc: 'Tiết lộ toàn bộ địch & phòng kho (+1 sát thương chí mạng tạm thời).', credits: 25 },
} as const;

export function addPrisonerToBrig(
  hazards: ShipHazardState,
  enemy: EnemyCrewUnit,
  sourceShipName: string,
  now: number
): CapturedPrisoner {
  const list = hazards.prisoners ? [...hazards.prisoners] : [];
  const prisoner: CapturedPrisoner = {
    id: `pris_${now}_${Math.floor(Math.random() * 9999)}`,
    name: enemy.name,
    colorId: enemy.colorId,
    role: enemy.role,
    capturedAt: now,
    sourceShipName,
  };
  list.push(prisoner);
  hazards.prisoners = list.slice(-6);
  return prisoner;
}

// ============================================================
// 6. CHỢ NÂNG CẤP VŨ KHÍ TẠI PHÒNG VŨ KHÍ (Armory Upgrade Shop)
// ============================================================
export function createInitialArmoryUpgrades(): ArmoryUpgrades {
  return {
    laserDamage: 0,
    shieldPierce: 0,
    fireCooldown: 0,
    magCapacity: 0,
    nanoArmor: 0,
  };
}

export interface ArmoryUpgradeMeta {
  key: keyof ArmoryUpgrades;
  name: string;
  shortName: string;
  icon: string;
  desc: string;
  maxLv: number;
  baseCredits: number;
  baseOre: number;
  baseCrystals: number;
}

export const ARMORY_UPGRADE_CATALOG: Record<keyof ArmoryUpgrades, ArmoryUpgradeMeta> = {
  laserDamage: {
    key: 'laserDamage',
    name: 'Lõi Laser Cường Hóa',
    shortName: 'Sát thương',
    icon: '⚡',
    desc: 'Tăng sát thương súng Laser & tốc độ tia đạn (+1 dmg ở cấp 1 & 3).',
    maxLv: 3,
    baseCredits: 60,
    baseOre: 2,
    baseCrystals: 1,
  },
  shieldPierce: {
    key: 'shieldPierce',
    name: 'Đạn Xuyên Khiên Yếu',
    shortName: 'Xuyên khiên',
    icon: '🗡',
    desc: 'Xuyên qua Giáp Nano & giảm hiệu lực vật chắn địch (+30%/cấp).',
    maxLv: 3,
    baseCredits: 55,
    baseOre: 1,
    baseCrystals: 2,
  },
  fireCooldown: {
    key: 'fireCooldown',
    name: 'Bộ Tản Nhiệt Nhanh',
    shortName: 'Hồi chiêu',
    icon: '💨',
    desc: 'Giảm hồi chiêu bắn laser (-18% mỗi cấp).',
    maxLv: 3,
    baseCredits: 50,
    baseOre: 2,
    baseCrystals: 1,
  },
  magCapacity: {
    key: 'magCapacity',
    name: 'Băng Đạn Mở Rộng',
    shortName: 'Băng đạn',
    icon: '🔋',
    desc: 'Thêm +4 viên/băng đạn và nạp nhanh hơn.',
    maxLv: 3,
    baseCredits: 45,
    baseOre: 2,
    baseCrystals: 1,
  },
  nanoArmor: {
    key: 'nanoArmor',
    name: 'Giáp Nano Nâng Cấp',
    shortName: 'Giáp Nano',
    icon: '🛡',
    desc: 'Giảm hồi chiêu chặn đòn của Giáp Nano (-2s/cấp).',
    maxLv: 3,
    baseCredits: 65,
    baseOre: 2,
    baseCrystals: 2,
  },
};

export const ARMORY_UPGRADE_KEYS: (keyof ArmoryUpgrades)[] = [
  'laserDamage',
  'shieldPierce',
  'fireCooldown',
  'magCapacity',
  'nanoArmor',
];

export function getArmoryUpgradeCost(upgrades: ArmoryUpgrades | undefined, key: keyof ArmoryUpgrades): {
  credits: number;
  rawOre: number;
  crystals: number;
  nextLv: number;
  maxed: boolean;
} {
  const meta = ARMORY_UPGRADE_CATALOG[key];
  const cur = upgrades?.[key] ?? 0;
  const nextLv = cur + 1;
  return {
    credits: meta.baseCredits + cur * 45,
    rawOre: meta.baseOre + cur,
    crystals: meta.baseCrystals + cur,
    nextLv,
    maxed: cur >= meta.maxLv,
  };
}

export function getWeaponStatsFromUpgrades(upgrades?: ArmoryUpgrades): {
  bonusDmg: number;
  speedMul: number;
  pierceChance: number;
  fireCdMs: number;
  magSize: number;
  reloadMs: number;
  shieldCdMs: number;
} {
  const dmgLv = upgrades?.laserDamage ?? 0;
  const pierceLv = upgrades?.shieldPierce ?? 0;
  const cdLv = upgrades?.fireCooldown ?? 0;
  const magLv = upgrades?.magCapacity ?? 0;
  const armorLv = upgrades?.nanoArmor ?? 0;
  return {
    bonusDmg: dmgLv >= 3 ? 2 : dmgLv >= 1 ? 1 : 0,
    speedMul: 1 + dmgLv * 0.12,
    pierceChance: Math.min(0.95, pierceLv * 0.3),
    fireCdMs: Math.max(140, Math.round(340 * (1 - cdLv * 0.18))),
    magSize: 10 + magLv * 4,
    reloadMs: Math.max(700, 1450 - magLv * 220),
    shieldCdMs: Math.max(2500, 8000 - armorLv * 1800),
  };
}

// ============================================================
// 7. THỜI TIẾT & SỰ CỐ KHÔNG GIAN KHI GIAO TRANH
// ============================================================
export const BOARDING_WEATHER_POOL: Record<
  BoardingWeatherKind,
  { title: string; description: string; durationMs: number }
> = {
  meteor_shower: {
    title: 'Mưa thiên thạch!',
    description: 'Thiên thạch dội trúng vỏ Tàu K-8 giữa lúc đổ bộ — nhóm ở lại cần sửa/hàn gấp!',
    durationMs: 28000,
  },
  magnetic_interference: {
    title: 'Nhiễu từ trường!',
    description: 'Đèn chiếu sáng & camera CCTV chập chờn mạnh trên cả hai tàu!',
    durationMs: 26000,
  },
  solar_flare: {
    title: 'Bão mặt trời!',
    description: 'Sóng nhiệt làm tụt điện năng & bào mòn khiên Tàu K-8!',
    durationMs: 25000,
  },
};

export function spawnRandomBoardingWeather(now: number): BoardingWeatherState {
  const kinds: BoardingWeatherKind[] = ['meteor_shower', 'magnetic_interference', 'solar_flare'];
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const meta = BOARDING_WEATHER_POOL[kind];
  return {
    kind,
    title: meta.title,
    description: meta.description,
    startedAt: now,
    endsAt: now + meta.durationMs,
    nextTickAt: now + 5000,
    resolved: false,
  };
}

// ============================================================
// 8. CHẾ ĐỘ ĐẤU HẠM ĐỘI — BOSS CHIẾN HẠM
// ============================================================
export const BOSS_BATTLESHIP_WINS_UNLOCK = 2;

export function createBossBlastDoors(): BossBlastDoor[] {
  const defs: { id: string; roomId: RoomId; label: string; hp: number }[] = [
    { id: 'bdoor_armory', roomId: 'armory', label: 'Cửa thép Vũ khí', hp: 18 },
    { id: 'bdoor_helm', roomId: 'helm', label: 'Cửa thép Buồng lái', hp: 28 },
    { id: 'bdoor_engine', roomId: 'main_engine', label: 'Cửa thép Động cơ', hp: 24 },
    { id: 'bdoor_shields', roomId: 'shields', label: 'Cửa thép Lá chắn', hp: 20 },
  ];
  return defs
    .map((d) => {
      const rm = getRoomById(d.roomId);
      if (!rm) return null;
      return {
        id: d.id,
        roomId: d.roomId,
        label: d.label,
        x: rm.waypointX - 48,
        y: rm.waypointY - 22,
        w: 96,
        h: 44,
        hp: d.hp,
        maxHp: d.hp,
        broken: false,
      };
    })
    .filter((d): d is BossBlastDoor => Boolean(d));
}

export function createBossAutoTurrets(): BossAutoTurret[] {
  const defs: { id: string; roomId: RoomId; label: string; ox: number; oy: number; hp: number }[] = [
    { id: 'btur_airlock', roomId: 'armory', label: 'Tháp pháo Đông', ox: 120, oy: 40, hp: 14 },
    { id: 'btur_helm', roomId: 'helm', label: 'Tháp pháo Chỉ huy', ox: -70, oy: -40, hp: 18 },
    { id: 'btur_lounge', roomId: 'lounge', label: 'Tháp pháo Trung tâm', ox: 95, oy: 0, hp: 14 },
    { id: 'btur_engine', roomId: 'main_engine', label: 'Tháp pháo Lò phản ứng', ox: 110, oy: 20, hp: 16 },
  ];
  return defs
    .map((d) => {
      const rm = getRoomById(d.roomId);
      if (!rm) return null;
      return {
        id: d.id,
        roomId: d.roomId,
        label: d.label,
        x: rm.waypointX + d.ox,
        y: rm.waypointY + d.oy,
        facing: Math.PI,
        hp: d.hp,
        maxHp: d.hp,
        fireCd: 1.0,
        destroyed: false,
      };
    })
    .filter((d): d is BossAutoTurret => Boolean(d));
}

export function initializeBossFeatures(boarding: BoardingState): void {
  boarding.isBossBattle = true;
  boarding.blastDoors = createBossBlastDoors();
  boarding.autoTurrets = createBossAutoTurrets();
  if (boarding.enemyShip) {
    boarding.enemyShip.isBoss = true;
    boarding.enemyShip.hullHp = Math.max(boarding.enemyShip.hullHp, 240);
    boarding.enemyShip.maxHullHp = Math.max(boarding.enemyShip.maxHullHp, 240);
    // Mark strongest crew as elite commanders
    boarding.enemyShip.crew.forEach((en, idx) => {
      if (idx >= boarding.enemyShip!.crew.length - 2) {
        en.isCommander = true;
        en.hp5 = 16;
        en.maxHp5 = 16;
      }
    });
  }
}

export function isEnemyRoomLockedByBlastDoor(boarding: BoardingState, roomId: RoomId): BossBlastDoor | null {
  if (!boarding.isBossBattle || !boarding.blastDoors) return null;
  const door = boarding.blastDoors.find((d) => d.roomId === roomId && !d.broken);
  return door ?? null;
}

export function canEnemyShipSurrender(boarding: BoardingState): boolean {
  if (!boarding.active || !boarding.enemyShip || boarding.enemyShip.surrendered) return false;
  const living = boarding.enemyShip.crew.filter((c) => !c.isDowned && !c.inBrig);
  if (living.length === 0) return true;
  if (boarding.enemyShip.isBoss) {
    const livingCommanders = living.filter((c) => c.isCommander);
    if (livingCommanders.length === 0 && (boarding.bridgeCaptureProgress ?? 0) >= BRIDGE_CAPTURE_SECONDS) return true;
  }
  return (boarding.bridgeCaptureProgress ?? 0) >= BRIDGE_CAPTURE_SECONDS;
}
