import { getRoomById, ROOMS } from './shipLayout';
import type {
  CampaignRouteKind,
  CampaignSectorId,
  CampaignState,
  DayNightState,
  DroneKind,
  ItemType,
  PlayerRole,
  PlayerState,
  PlayerVitals,
  RepairRoundState,
  RoomId,
  ShipDrone,
  ShipHazardState,
  ShipResources,
  SubRole,
  VoyageEventKind,
  VoyageEventState,
  VoyageState,
} from './types';

export interface SectorMeta {
  id: CampaignSectorId;
  chapter: number;
  name: string;
  desc: string;
  bossName: string;
  bossMaxHp: number;
  accent: string;
  rewardOre: number;
  rewardCrystals: number;
}

export const CAMPAIGN_SECTORS: SectorMeta[] = [
  {
    id: 'asteroid_belt',
    chapter: 1,
    name: 'Vành đai Thiên thạch',
    desc: 'Khu vực giàu quặng thô nhưng mật độ thiên thạch va chạm cao.',
    bossName: 'Khối Tiểu hành tinh Lõi sắt',
    bossMaxHp: 120,
    accent: '#fb923c',
    rewardOre: 6,
    rewardCrystals: 2,
  },
  {
    id: 'abandoned_station',
    chapter: 2,
    name: 'Trạm Bỏ hoang',
    desc: 'Nhiều tàu SOS phát tín hiệu cấp cứu, dễ chiêu mộ thêm phi hành gia.',
    bossName: 'Trạm Phòng vệ Tự hành',
    bossMaxHp: 160,
    accent: '#38bdf8',
    rewardOre: 8,
    rewardCrystals: 4,
  },
  {
    id: 'toxic_nebula',
    chapter: 3,
    name: 'Tinh vân Độc',
    desc: 'Khí quyển nhiễu loạn làm hao mòn tinh thần và tăng nguy cơ bão từ.',
    bossName: 'Ổ Mẫu Ký sinh Tinh vân',
    bossMaxHp: 210,
    accent: '#a3e635',
    rewardOre: 10,
    rewardCrystals: 6,
  },
  {
    id: 'warzone_boss',
    chapter: 4,
    name: 'Vùng Chiến sự',
    desc: 'Trận chiến cuối chống lại Soái hạm Địch & hạm đội hộ tống.',
    bossName: 'Soái hạm Hắc Ám V-9',
    bossMaxHp: 280,
    accent: '#f43f5e',
    rewardOre: 14,
    rewardCrystals: 8,
  },
];

export const ROUTE_META: Record<
  CampaignRouteKind,
  { name: string; desc: string; oreMul: number; progressMul: number }
> = {
  safe_detour: {
    name: 'Đường vòng an toàn',
    desc: 'Ít thiên thạch hơn, dễ bảo toàn khiên & tinh thần phi hành đoàn.',
    oreMul: 1,
    progressMul: 1,
  },
  risky_shortcut: {
    name: 'Đường tắt giàu quặng',
    desc: 'Tiến độ chặng x1.5, rơi thêm quặng & tinh thể nhưng nhiều hiểm họa hơn.',
    oreMul: 2,
    progressMul: 1.5,
  },
};

export interface MerchantOffer {
  id: string;
  label: string;
  costLabel: string;
  cost: Partial<ShipResources>;
  giveResources?: Partial<ShipResources>;
  giveAmmo?: number;
  giveItem?: ItemType;
}

export const MERCHANT_OFFERS: MerchantOffer[] = [
  {
    id: 'buy_oil',
    label: '+3 Dầu động cơ',
    costLabel: '2 Quặng',
    cost: { rawOre: 2 },
    giveResources: { engineOil: 3 },
  },
  {
    id: 'buy_rations',
    label: '+4 Lương thực + 2 Y tế',
    costLabel: '2 Quặng',
    cost: { rawOre: 2 },
    giveResources: { rations: 4, medkits: 2 },
  },
  {
    id: 'buy_ammo',
    label: '+10 Đạn phòng thủ',
    costLabel: '1 Tinh thể',
    cost: { crystals: 1 },
    giveAmmo: 10,
  },
  {
    id: 'buy_laser',
    label: 'Súng Laser hiếm',
    costLabel: '2 Tinh thể',
    cost: { crystals: 2 },
    giveItem: 'laser_rifle',
  },
  {
    id: 'buy_shield',
    label: 'Khiên Nano cá nhân',
    costLabel: '2 Tinh thể',
    cost: { crystals: 2 },
    giveItem: 'nano_shield',
  },
  {
    id: 'buy_flashlight',
    label: 'Đèn pin công năng cao',
    costLabel: '1 Quặng · 1 Tinh thể',
    cost: { rawOre: 1, crystals: 1 },
    giveItem: 'flashlight',
  },
];

export const DRONE_META: Record<
  DroneKind,
  {
    name: string;
    shortName: string;
    desc: string;
    color: string;
    buildCost: Partial<ShipResources>;
    upgradeCost: Partial<ShipResources>;
  }
> = {
  repair: {
    name: 'Drone Sửa chữa',
    shortName: 'Sửa chữa',
    desc: 'Tự bay tới các trạm hỏng hoặc vết nứt vỏ tàu để hàn sửa dần.',
    color: '#fbbf24',
    buildCost: { rawOre: 3, crystals: 1 },
    upgradeCost: { rawOre: 3, crystals: 2 },
  },
  collector: {
    name: 'Drone Thu gom',
    shortName: 'Thu gom',
    desc: 'Tự động thu hoạch quặng thô và tinh thể ngoài không gian về kho.',
    color: '#38bdf8',
    buildCost: { rawOre: 2, crystals: 1 },
    upgradeCost: { rawOre: 2, crystals: 2 },
  },
  scout: {
    name: 'Drone Trinh sát',
    shortName: 'Trinh sát',
    desc: 'Tuần tra hành lang, phát hiện và đánh dấu zombie / mối nguy sớm.',
    color: '#34d399',
    buildCost: { rawOre: 2, crystals: 1 },
    upgradeCost: { rawOre: 2, crystals: 2 },
  },
  medic: {
    name: 'Drone Y tế',
    shortName: 'Y tế',
    desc: 'Tự bay quanh tàu để hồi máu cho thành viên bị thương & hỗ trợ Phòng Y tế.',
    color: '#f472b6',
    buildCost: { rawOre: 2, crystals: 2 },
    upgradeCost: { rawOre: 2, crystals: 2 },
  },
};

export const MAX_DRONES_TOTAL = 6;
export const MAX_DRONE_LEVEL = 3;
export const MORALE_MIN_BOOST = 80;
export const MORALE_LOW_THRESHOLD = 35;
export const CCTV_SABOTAGE_DURATION_MS = 15_000;
export const CCTV_SABOTAGE_COOLDOWN_MS = 95_000;

export const FIRST_VOYAGE_EVENT_DELAY_MS = 45_000;
export const NEXT_VOYAGE_EVENT_DELAY_MS = 80_000;
export const VOYAGE_EVENT_DURATION_MS = 95_000;

export const SUB_ROLE_META: Record<
  SubRole,
  { name: string; desc: string; badgeClass: string }
> = {
  normal: {
    name: 'Tiêu chuẩn',
    desc: 'Thành viên bình thường của phi hành đoàn.',
    badgeClass: 'border-slate-500/60 bg-slate-900/75 text-slate-200',
  },
  underground_engineer: {
    name: 'Kỹ sư ngầm',
    desc: 'Phe thiện nhưng có thể chui ống thông gió ngắn để sửa chữa & thoát nguy.',
    badgeClass: 'border-amber-400/70 bg-amber-950/80 text-amber-200',
  },
  double_agent: {
    name: 'Đặc vụ hai mang',
    desc: 'Quan sát hành tung cả hai phe; được xem thêm cảnh báo nhiễu và cắt liên lạc khi cần.',
    badgeClass: 'border-fuchsia-400/70 bg-fuchsia-950/80 text-fuchsia-200',
  },
};

export function createInitialCampaign(): CampaignState {
  const first = CAMPAIGN_SECTORS[0];
  return {
    sectorIndex: 0,
    sectorId: first.id,
    sectorProgress: 0,
    selectedRoute: 'safe_detour',
    planetStopAvailable: false,
    planetClaimedCount: 0,
    bossActive: false,
    bossName: first.bossName,
    bossHp: first.bossMaxHp,
    bossMaxHp: first.bossMaxHp,
    completedChapters: 0,
  };
}

export function createInitialVoyageState(now = Date.now()): VoyageState {
  return {
    activeEvent: null,
    nextEventAt: now + FIRST_VOYAGE_EVENT_DELAY_MS,
    campaign: createInitialCampaign(),
    drones: [],
    rescuedCount: 0,
    cctvDisabledUntil: 0,
    cctvSabotageCooldownUntil: 0,
    lastObservatoryScanAt: 0,
    merchantTradesLeft: 0,
  };
}

export function ensureVoyageState(hazards: ShipHazardState, now = Date.now()): VoyageState {
  if (!hazards.voyage) {
    hazards.voyage = createInitialVoyageState(now);
  }
  return hazards.voyage;
}

export function getSectorMeta(index: number): SectorMeta {
  return CAMPAIGN_SECTORS[Math.max(0, Math.min(CAMPAIGN_SECTORS.length - 1, index))];
}

export function getMoraleValue(vitals?: PlayerVitals | null): number {
  const v = vitals?.morale;
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 82;
}

export function getMoraleSpeedMultiplier(vitals?: PlayerVitals | null): number {
  const m = getMoraleValue(vitals);
  if (m >= MORALE_MIN_BOOST) return 1.07;
  if (m < MORALE_LOW_THRESHOLD) return 0.86;
  return 1;
}

export function tickPlayerMorale(
  vitals: PlayerVitals,
  roomId: RoomId | null,
  dtSec: number,
  options: { powerOutage?: boolean; dayClock?: DayNightState; nearDeadBody?: boolean } = {}
): PlayerVitals {
  let morale = getMoraleValue(vitals);
  if (options.powerOutage) morale -= 0.75 * dtSec;
  if (options.nearDeadBody) morale -= 1.8 * dtSec;
  if (options.dayClock?.phase === 'night' && !vitals.isSleeping) morale -= 0.32 * dtSec;
  if (vitals.isSleeping) morale += 1.9 * dtSec;
  if (roomId === 'lounge' || roomId === 'zen_oxygen') morale += 1.25 * dtSec;
  else if (roomId === 'gym' || roomId === 'hydroponics' || roomId === 'dining') morale += 0.85 * dtSec;
  else if (options.dayClock?.phase === 'day' && !options.powerOutage) morale += 0.12 * dtSec;

  morale = Math.max(0, Math.min(100, Math.round(morale * 10) / 10));
  return { ...vitals, morale };
}

export function isMagneticStormActive(voyage: VoyageState | undefined, now = Date.now()): boolean {
  return Boolean(
    voyage?.activeEvent &&
      voyage.activeEvent.kind === 'magnetic_storm' &&
      !voyage.activeEvent.resolved &&
      now < voyage.activeEvent.expiresAt
  );
}

export function isCctvDisabled(voyage: VoyageState | undefined, now = Date.now()): boolean {
  return Boolean(
    (voyage?.cctvDisabledUntil ?? 0) > now || isMagneticStormActive(voyage, now)
  );
}

export function spawnRandomVoyageEvent(
  voyage: VoyageState,
  now = Date.now(),
  rng: () => number = Math.random
): VoyageEventState {
  const sector = getSectorMeta(voyage.campaign.sectorIndex);
  const r = rng();
  let kind: VoyageEventKind;
  if (sector.id === 'abandoned_station') {
    kind = r < 0.5 ? 'sos_ship' : r < 0.8 ? 'merchant_ship' : 'magnetic_storm';
  } else if (sector.id === 'toxic_nebula') {
    kind = r < 0.45 ? 'magnetic_storm' : r < 0.78 ? 'sos_ship' : 'merchant_ship';
  } else {
    kind = r < 0.38 ? 'sos_ship' : r < 0.7 ? 'merchant_ship' : 'magnetic_storm';
  }

  const id = `evt_${now.toString(36)}_${Math.floor(rng() * 999)}`;
  let event: VoyageEventState;
  if (kind === 'magnetic_storm') {
    event = {
      id,
      kind,
      title: 'Bão từ vũ trụ',
      description: 'Sóng điện từ làm nhiễu Camera và Bản đồ. Vào Phòng Liên lạc hoặc nhấn Ổn định trong bảng Hành trình để khắc phục!',
      startedAt: now,
      expiresAt: now + VOYAGE_EVENT_DURATION_MS,
      resolved: false,
    };
  } else if (kind === 'sos_ship') {
    const survivors = 1 + Math.floor(rng() * 3); // 1..3 survivors joining the crew!
    const hasRisk = rng() < 0.35;
    event = {
      id,
      kind,
      title: 'Tàu hoang phát tín hiệu SOS',
      description: `Phát hiện ${survivors} người sống sót đang mắc kẹt! Cử tàu con thoi giải cứu để tăng dân số & thu chiến lợi phẩm.`,
      startedAt: now,
      expiresAt: now + VOYAGE_EVENT_DURATION_MS,
      resolved: false,
      survivorCount: survivors,
      hasRisk,
    };
  } else {
    event = {
      id,
      kind,
      title: 'Thương nhân du hành ghé bến',
      description: 'Tàu buôn liên ngân hà đang mở giao dịch tại Bến tiếp tế. Dùng Quặng & Tinh thể để đổi đồ hiếm!',
      startedAt: now,
      expiresAt: now + VOYAGE_EVENT_DURATION_MS,
      resolved: false,
    };
    voyage.merchantTradesLeft = 5;
  }

  voyage.activeEvent = event;
  voyage.nextEventAt = now + VOYAGE_EVENT_DURATION_MS + NEXT_VOYAGE_EVENT_DELAY_MS;
  return event;
}

export function advanceCampaignProgress(
  voyage: VoyageState,
  baseAmount: number
): { sectorCleared?: SectorMeta; bossSpawned?: string } {
  const c = voyage.campaign;
  if (c.bossActive) return {};
  const mul = ROUTE_META[c.selectedRoute].progressMul;
  c.sectorProgress = Math.min(100, Math.round((c.sectorProgress + baseAmount * mul) * 10) / 10);
  if (c.sectorProgress >= 100) {
    const meta = getSectorMeta(c.sectorIndex);
    c.bossActive = true;
    c.bossName = meta.bossName;
    c.bossMaxHp = meta.bossMaxHp;
    c.bossHp = meta.bossMaxHp;
    c.planetStopAvailable = true;
    return { bossSpawned: meta.bossName };
  }
  return {};
}

export function damageCampaignBoss(
  voyage: VoyageState,
  dmg: number
): { defeated: boolean; clearedSector?: SectorMeta; nextSector?: SectorMeta } {
  const c = voyage.campaign;
  if (!c.bossActive) return { defeated: false };
  c.bossHp = Math.max(0, c.bossHp - dmg);
  if (c.bossHp > 0) return { defeated: false };

  const cleared = getSectorMeta(c.sectorIndex);
  c.bossActive = false;
  c.sectorProgress = 0;
  c.planetStopAvailable = true;
  c.completedChapters += 1;
  c.sectorIndex = (c.sectorIndex + 1) % CAMPAIGN_SECTORS.length;
  const next = getSectorMeta(c.sectorIndex);
  c.sectorId = next.id;
  c.bossName = next.bossName;
  c.bossMaxHp = next.bossMaxHp;
  c.bossHp = next.bossMaxHp;
  return { defeated: true, clearedSector: cleared, nextSector: next };
}

export function hasResourceCost(
  res: ShipResources,
  cost: Partial<ShipResources>
): boolean {
  for (const [k, v] of Object.entries(cost) as [keyof ShipResources, number][]) {
    if ((res[k] ?? 0) < (v ?? 0)) return false;
  }
  return true;
}

export function spendResourceCost(
  res: ShipResources,
  cost: Partial<ShipResources>
): void {
  for (const [k, v] of Object.entries(cost) as [keyof ShipResources, number][]) {
    res[k] = Math.max(0, (res[k] ?? 0) - (v ?? 0));
  }
}

export function buildShipDrone(
  voyage: VoyageState,
  resources: ShipResources,
  kind: DroneKind,
  now = Date.now()
): { ok: boolean; error?: string; drone?: ShipDrone } {
  if (voyage.drones.length >= MAX_DRONES_TOTAL) {
    return { ok: false, error: `Tàu chỉ hỗ trợ tối đa ${MAX_DRONES_TOTAL} drone cùng lúc.` };
  }
  const meta = DRONE_META[kind];
  if (!hasResourceCost(resources, meta.buildCost)) {
    return { ok: false, error: 'Chưa đủ Quặng/Tinh thể để chế tạo drone này.' };
  }
  spendResourceCost(resources, meta.buildCost);
  const bay = getRoomById('robotics_bay') ?? ROOMS[0];
  const idx = voyage.drones.length + 1;
  const drone: ShipDrone = {
    id: `drone_${kind}_${now.toString(36)}_${idx}`,
    kind,
    name: `${meta.shortName} #${idx}`,
    level: 1,
    x: bay.waypointX,
    y: bay.waypointY,
    targetX: bay.waypointX,
    targetY: bay.waypointY,
    roomId: bay.id,
    lastActionAt: now,
    statusLabel: 'Khởi động',
  };
  voyage.drones.push(drone);
  return { ok: true, drone };
}

export function upgradeShipDrone(
  voyage: VoyageState,
  resources: ShipResources,
  kind: DroneKind
): { ok: boolean; error?: string; drone?: ShipDrone } {
  const candidates = voyage.drones
    .filter((d) => d.kind === kind && d.level < MAX_DRONE_LEVEL)
    .sort((a, b) => a.level - b.level);
  if (candidates.length === 0) {
    return { ok: false, error: 'Không có drone nào cần nâng cấp (hoặc đã đạt cấp tối đa).' };
  }
  const meta = DRONE_META[kind];
  if (!hasResourceCost(resources, meta.upgradeCost)) {
    return { ok: false, error: 'Chưa đủ Quặng/Tinh thể để nâng cấp.' };
  }
  spendResourceCost(resources, meta.upgradeCost);
  const target = candidates[0];
  target.level += 1;
  return { ok: true, drone: target };
}

export function tickShipDrones(
  voyage: VoyageState,
  hazards: ShipHazardState,
  repairs: RepairRoundState | null,
  now: number,
  dtSec: number,
  players?: Iterable<PlayerState>
): {
  repairedStationId?: string;
  repairedStationIds?: string[];
  weldedBreachId?: string;
  weldedBreachIds?: string[];
  collectedOre?: number;
  scoutAlert?: { roomId: RoomId; label: string };
  medicHealTick?: { amount: number; x: number; y: number; playerId?: string };
  medicHealTicks?: Array<{ amount: number; x: number; y: number; playerId?: string }>;
} {
  const repairedStationIds: string[] = [];
  const weldedBreachIds: string[] = [];
  const medicHealTicks: Array<{ amount: number; x: number; y: number; playerId?: string }> = [];
  const out: {
    repairedStationId?: string;
    repairedStationIds?: string[];
    weldedBreachId?: string;
    weldedBreachIds?: string[];
    collectedOre?: number;
    scoutAlert?: { roomId: RoomId; label: string };
    medicHealTick?: { amount: number; x: number; y: number; playerId?: string };
    medicHealTicks?: Array<{ amount: number; x: number; y: number; playerId?: string }>;
  } = {};

  const breaches = hazards.hullBreaches ?? [];
  const activeTasks = repairs?.status === 'active' ? repairs.tasks.filter((t) => !t.fixed) : [];
  const criticalRooms = new Set<RoomId>(['electrical', 'main_engine', 'zen_oxygen', 'shields', 'helm']);

  // Track claimed targets so drones NEVER waste time/effort piling into the same room!
  const claimedBreachIds = new Set<string>();
  const claimedStationIds = new Set<string>();
  const claimedRepairRooms = new Set<RoomId>();
  const claimedScoutRooms = new Set<RoomId>();
  const claimedCollectorRooms = new Set<RoomId>();
  const claimedMedicTargets = new Set<string>();
  const claimedMedicRooms = new Set<RoomId>();

  const validBreachIds = new Set(breaches.map((b) => b.id));
  const validStationIds = new Set(activeTasks.map((t) => t.stationId));

  // First pass: preserve valid existing reservations so drones don't flip-flop between rooms
  for (const d of voyage.drones) {
    if (d.kind === 'repair' && d.targetEntityId) {
      if (validBreachIds.has(d.targetEntityId) && !claimedBreachIds.has(d.targetEntityId)) {
        const b = breaches.find((x) => x.id === d.targetEntityId)!;
        claimedBreachIds.add(b.id);
        claimedRepairRooms.add(b.roomId);
      } else if (validStationIds.has(d.targetEntityId) && !claimedStationIds.has(d.targetEntityId)) {
        const t = activeTasks.find((x) => x.stationId === d.targetEntityId)!;
        if (!claimedRepairRooms.has(t.roomId)) {
          claimedStationIds.add(t.stationId);
          claimedRepairRooms.add(t.roomId);
        } else {
          d.targetEntityId = undefined;
        }
      } else {
        d.targetEntityId = undefined;
      }
    }
  }

  const injuredPlayers: PlayerState[] = [];
  if (players) {
    for (const p of players) {
      if (p.isDead || p.isDowned || (p.shipId ?? 'k8') !== 'k8') continue;
      if ((p.vitals?.hp ?? 100) < 95) injuredPlayers.push(p);
    }
  }

  for (let i = 0; i < voyage.drones.length; i++) {
    const d = voyage.drones[i];
    const speed = (150 + d.level * 45) * dtSec;
    const dx = d.targetX - d.x;
    const dy = d.targetY - d.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 8) {
      const step = Math.min(dist, speed);
      d.x += (dx / dist) * step;
      d.y += (dy / dist) * step;
    }

    if (d.kind === 'repair') {
      const cd = Math.max(4500, 11000 - d.level * 2200);
      let chosenBreach = d.targetEntityId ? breaches.find((b) => b.id === d.targetEntityId) : undefined;
      let chosenTask = !chosenBreach && d.targetEntityId ? activeTasks.find((t) => t.stationId === d.targetEntityId) : undefined;

      if (!chosenBreach && !chosenTask) {
        // Pick closest unclaimed breach first (never duplicate if another drone already claimed it!)
        const unclaimedBreaches = breaches
          .filter((b) => !claimedBreachIds.has(b.id))
          .sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y));
        if (unclaimedBreaches.length > 0) {
          chosenBreach = unclaimedBreaches[0];
          d.targetEntityId = chosenBreach.id;
          claimedBreachIds.add(chosenBreach.id);
          claimedRepairRooms.add(chosenBreach.roomId);
        } else {
          // Next pick highest-urgency unclaimed broken station in an unclaimed room
          const unclaimedTasks = activeTasks
            .filter((t) => !claimedStationIds.has(t.stationId) && !claimedRepairRooms.has(t.roomId))
            .sort((a, b) => {
              const aCrit = criticalRooms.has(a.roomId) ? -500 : 0;
              const bCrit = criticalRooms.has(b.roomId) ? -500 : 0;
              const rmA = getRoomById(a.roomId);
              const rmB = getRoomById(b.roomId);
              const dA = rmA ? Math.hypot(rmA.waypointX - d.x, rmA.waypointY - d.y) : 9999;
              const dB = rmB ? Math.hypot(rmB.waypointX - d.x, rmB.waypointY - d.y) : 9999;
              return (aCrit + dA * 0.4) - (bCrit + dB * 0.4);
            });
          if (unclaimedTasks.length > 0) {
            chosenTask = unclaimedTasks[0];
            d.targetEntityId = chosenTask.stationId;
            claimedStationIds.add(chosenTask.stationId);
            claimedRepairRooms.add(chosenTask.roomId);
          } else {
            // Fallback: pick another unclaimed station even in same room if different station
            const altTask = activeTasks.find((t) => !claimedStationIds.has(t.stationId));
            if (altTask) {
              chosenTask = altTask;
              d.targetEntityId = altTask.stationId;
              claimedStationIds.add(altTask.stationId);
            }
          }
        }
      }

      if (chosenBreach) {
        d.targetX = chosenBreach.x;
        d.targetY = chosenBreach.y;
        d.roomId = chosenBreach.roomId;
        d.statusLabel = `Hàn nứt · ${getRoomById(chosenBreach.roomId)?.shortName ?? ''}`;
        if (Math.hypot(chosenBreach.x - d.x, chosenBreach.y - d.y) < 36 && now - d.lastActionAt >= cd) {
          d.lastActionAt = now;
          weldedBreachIds.push(chosenBreach.id);
          d.targetEntityId = undefined;
        }
      } else if (chosenTask) {
        const rm = getRoomById(chosenTask.roomId);
        if (rm) {
          d.targetX = rm.waypointX;
          d.targetY = rm.waypointY;
          d.roomId = rm.id;
          d.statusLabel = `Sửa · ${rm.shortName}`;
          if (Math.hypot(rm.waypointX - d.x, rm.waypointY - d.y) < 42 && now - d.lastActionAt >= cd) {
            d.lastActionAt = now;
            repairedStationIds.push(chosenTask.stationId);
            d.targetEntityId = undefined;
          }
        }
      } else {
        d.targetEntityId = undefined;
        const bay = getRoomById('robotics_bay');
        if (bay) {
          d.targetX = bay.waypointX + (i % 3) * 38;
          d.targetY = bay.waypointY + Math.floor(i / 3) * 28;
          d.roomId = bay.id;
        }
        d.statusLabel = 'Chờ việc (đã phân công)';
      }
    } else if (d.kind === 'collector') {
      const collectorRooms: RoomId[] = ['asteroid_collector', 'cargo_bay', 'ore_refinery', 'supply_dock'];
      const chosenRoomId =
        collectorRooms.find((rid) => !claimedCollectorRooms.has(rid)) ??
        collectorRooms[i % collectorRooms.length];
      claimedCollectorRooms.add(chosenRoomId);
      const room = getRoomById(chosenRoomId) ?? ROOMS[0];
      d.targetX = room.waypointX;
      d.targetY = room.waypointY;
      d.roomId = room.id;
      const cd = Math.max(9000, 20000 - d.level * 3800);
      d.statusLabel = `Thu gom · ${room.shortName}`;
      if (now - d.lastActionAt >= cd) {
        d.lastActionAt = now;
        const ore = d.level >= 3 ? 2 : 1;
        out.collectedOre = (out.collectedOre ?? 0) + ore;
      }
    } else if (d.kind === 'scout') {
      // Scout drone patrols DISTINCT key rooms & flags zombies
      const patrolRooms: RoomId[] = ['lounge', 'electrical', 'medbay', 'map_room', 'helm', 'dining', 'cargo_bay', 'main_engine'];
      const baseIdx = (Math.floor(now / 7000) + i * 2) % patrolRooms.length;
      let targetRoomId = patrolRooms[baseIdx];
      for (let off = 0; off < patrolRooms.length; off++) {
        const cand = patrolRooms[(baseIdx + off) % patrolRooms.length];
        if (!claimedScoutRooms.has(cand)) {
          targetRoomId = cand;
          break;
        }
      }
      claimedScoutRooms.add(targetRoomId);
      const rm = getRoomById(targetRoomId);
      if (rm) {
        d.targetX = rm.waypointX;
        d.targetY = rm.waypointY;
        d.roomId = rm.id;
        d.statusLabel = `Soi · ${rm.shortName}`;
      }
      const cd = Math.max(8000, 16000 - d.level * 2500);
      const zombie = hazards.outbreak?.zombies?.[i % Math.max(1, hazards.outbreak?.zombies?.length ?? 1)];
      if (zombie?.roomId && now - d.lastActionAt >= cd) {
        d.lastActionAt = now;
        out.scoutAlert = {
          roomId: zombie.roomId,
          label: `Drone báo zombie tại ${getRoomById(zombie.roomId)?.shortName ?? zombie.roomId}!`,
        };
      }
    } else if (d.kind === 'medic') {
      const targetPlayer = injuredPlayers
        .filter((p) => !claimedMedicTargets.has(p.id))
        .sort((a, b) => (a.vitals?.hp ?? 100) - (b.vitals?.hp ?? 100))[0];
      if (targetPlayer) {
        claimedMedicTargets.add(targetPlayer.id);
        if (targetPlayer.roomId) claimedMedicRooms.add(targetPlayer.roomId);
        d.targetEntityId = targetPlayer.id;
        d.targetX = targetPlayer.x;
        d.targetY = targetPlayer.y;
        d.roomId = targetPlayer.roomId;
        d.statusLabel = `Hồi · ${targetPlayer.name.split(' ').slice(-1)[0]}`;
      } else {
        d.targetEntityId = undefined;
        const medicRooms: RoomId[] = ['medbay', 'lounge', 'dining', 'helm', 'main_engine'];
        const chosenRoomId =
          medicRooms.find((rid) => !claimedMedicRooms.has(rid)) ??
          medicRooms[(Math.floor(now / 8000) + i) % medicRooms.length];
        claimedMedicRooms.add(chosenRoomId);
        const target = getRoomById(chosenRoomId) ?? ROOMS[0];
        d.targetX = target.waypointX + (i % 2) * 32;
        d.targetY = target.waypointY;
        d.roomId = target.id;
        d.statusLabel = `Hồi máu · ${target.shortName}`;
      }
      const cd = Math.max(4500, 9500 - d.level * 1800);
      if (now - d.lastActionAt >= cd) {
        d.lastActionAt = now;
        medicHealTicks.push({
          amount: 6 + d.level * 4,
          x: d.x,
          y: d.y,
          playerId: targetPlayer?.id,
        });
      }
    }
  }

  if (repairedStationIds.length > 0) {
    out.repairedStationId = repairedStationIds[0];
    out.repairedStationIds = repairedStationIds;
  }
  if (weldedBreachIds.length > 0) {
    out.weldedBreachId = weldedBreachIds[0];
    out.weldedBreachIds = weldedBreachIds;
  }
  if (medicHealTicks.length > 0) {
    out.medicHealTick = medicHealTicks[0];
    out.medicHealTicks = medicHealTicks;
  }

  return out;
}

export function assignSubRoles(
  playerIds: string[],
  roles: Map<string, PlayerRole>,
  rng: () => number = Math.random
): Map<string, SubRole> {
  const result = new Map<string, SubRole>();
  const crewIds = playerIds.filter((id) => (roles.get(id) ?? 'crew') === 'crew');
  for (const id of playerIds) result.set(id, 'normal');
  if (crewIds.length >= 3) {
    const pickEng = crewIds[Math.floor(rng() * crewIds.length)];
    result.set(pickEng, 'underground_engineer');
    const rest = crewIds.filter((id) => id !== pickEng);
    if (rest.length >= 3) {
      const pickDouble = rest[Math.floor(rng() * rest.length)];
      result.set(pickDouble, 'double_agent');
    }
  }
  return result;
}

export function pickUnusedSuitColor(players: Iterable<PlayerState>, allColorIds: string[]): string {
  const used = new Set<string>();
  for (const p of players) used.add(p.colorId);
  const avail = allColorIds.filter((id) => !used.has(id));
  if (avail.length > 0) return avail[Math.floor(Math.random() * avail.length)];
  return allColorIds[Math.floor(Math.random() * allColorIds.length)];
}

export function canRescuedCrewJoin(currentCount: number, maxCap: number): number {
  return Math.max(0, maxCap - currentCount);
}

export const LOCKDOWN_SECTORS: { id: string; label: string; rooms: RoomId[] }[] = [
  { id: 'north', label: 'Khóa khu Bắc (Điện · Ngủ · Ăn)', rooms: ['electrical', 'dorm', 'dining'] },
  { id: 'mid', label: 'Khóa Trung tâm (Khách · Thiên · Lá chắn)', rooms: ['lounge', 'zen_oxygen', 'shields'] },
  { id: 'bow', label: 'Khóa Mũi tàu (Lái · Kháng virus · Kho)', rooms: ['helm', 'bio_lab', 'cargo_bay'] },
  { id: 'stern', label: 'Khóa Đuôi tàu (ĐC chính · Phụ 1 · Phụ 2)', rooms: ['main_engine', 'aux_engine_1', 'aux_engine_2'] },
];

export const OBSERVATORY_SCAN_COOLDOWN_MS = 25_000;

export function canPlayerUseVent(role: PlayerRole | undefined, subRole?: SubRole): boolean {
  return role === 'impostor' || subRole === 'underground_engineer' || subRole === 'double_agent';
}

export function canSabotageCctv(
  role: PlayerRole | undefined,
  subRole: SubRole | undefined,
  powerOutage: boolean,
  voyage: VoyageState | undefined,
  now: number
): { ok: boolean; reason?: string } {
  const allowed = role === 'impostor' || subRole === 'double_agent';
  if (!allowed) return { ok: false, reason: 'Chỉ Sát nhân hoặc Đặc vụ hai mang mới cắt được Camera!' };
  if (!powerOutage) return { ok: false, reason: 'Chỉ cắt được nguồn Camera khi tàu đang mất điện!' };
  if ((voyage?.cctvSabotageCooldownUntil ?? 0) > now) {
    const sec = Math.ceil(((voyage?.cctvSabotageCooldownUntil ?? 0) - now) / 1000);
    return { ok: false, reason: `Hồi chiêu cắt Camera: ${sec}s` };
  }
  return { ok: true };
}

