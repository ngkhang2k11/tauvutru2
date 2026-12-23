import type { CrewJobId, RoomId, ShipResources } from './types';

// --- Personal Credit Upgrades (bought with earned salary credits) ---
export interface PersonalUpgrades {
  bootsLv: number; // +10% move speed per level (max 3)
  comfortWcLv: number; // -22% WC drain per level (max 3)
  opticLampLv: number; // +22% night/blackout vision radius per level (max 3)
  radioLv: number; // boosts AI command effectiveness & cooldown (max 2)
}

export type PersonalUpgradeKey = keyof PersonalUpgrades;

export const PERSONAL_UPGRADE_CATALOG: Record<
  PersonalUpgradeKey,
  { name: string; shortName: string; desc: string; maxLv: number; baseCost: number; stepCost: number; icon: string }
> = {
  bootsLv: {
    name: 'Giày từ trường tăng tốc',
    shortName: 'Giày tốc độ',
    desc: 'Tăng +10% tốc độ chạy trên tàu mỗi cấp.',
    maxLv: 3,
    baseCost: 55,
    stepCost: 45,
    icon: '🥾',
  },
  comfortWcLv: {
    name: 'Hệ thống WC tự động',
    shortName: 'Tiện nghi WC',
    desc: 'Giảm 22% tốc độ tụt chỉ số WC mỗi cấp.',
    maxLv: 3,
    baseCost: 50,
    stepCost: 40,
    icon: '🚿',
  },
  opticLampLv: {
    name: 'Đèn pin quang học',
    shortName: 'Đèn quang học',
    desc: 'Mở rộng tầm nhìn ban đêm, mất điện và bão từ (+22%/cấp).',
    maxLv: 3,
    baseCost: 45,
    stepCost: 40,
    icon: '🔦',
  },
  radioLv: {
    name: 'Bộ đàm chỉ huy AI',
    shortName: 'Bộ đàm AI',
    desc: 'Tăng tốc phản hồi khi ra lệnh cho AI hỗ trợ.',
    maxLv: 2,
    baseCost: 65,
    stepCost: 60,
    icon: '📻',
  },
};

export function createInitialPersonalUpgrades(): PersonalUpgrades {
  return { bootsLv: 0, comfortWcLv: 0, opticLampLv: 0, radioLv: 0 };
}

export function getPersonalUpgradeCost(upgrades: PersonalUpgrades | undefined, key: PersonalUpgradeKey): number {
  const meta = PERSONAL_UPGRADE_CATALOG[key];
  const lv = upgrades?.[key] ?? 0;
  return meta.baseCost + lv * meta.stepCost;
}

export function getPersonalSpeedMul(upgrades?: PersonalUpgrades): number {
  return 1 + (upgrades?.bootsLv ?? 0) * 0.1;
}

export function getPersonalBladderDrainMul(upgrades?: PersonalUpgrades): number {
  const lv = upgrades?.comfortWcLv ?? 0;
  return Math.max(0.34, 1 - lv * 0.22);
}

export function getPersonalVisionMul(upgrades?: PersonalUpgrades): number {
  return 1 + (upgrades?.opticLampLv ?? 0) * 0.22;
}

export const PORTABLE_MEDKIT_COST = 40;

// --- Shift Log & Job Streak Bonuses ---
export type ShiftGoalKind = 'repair' | 'mission' | 'weld' | 'revive' | 'combat' | 'planet';

export interface ShiftGoal {
  id: string;
  kind: ShiftGoalKind;
  label: string;
  target: number;
  progress: number;
  rewardCredits: number;
  rewardMorale: number;
  claimed: boolean;
}

export function createShiftGoalsForJob(job?: CrewJobId): ShiftGoal[] {
  const isTech =
    job === 'electrician' ||
    job === 'mechanic' ||
    job === 'turbine_tech_1' ||
    job === 'turbine_tech_2' ||
    job === 'turbine_tech_3' ||
    job === 'robotics_engineer' ||
    job === 'water_engineer';
  const isDoc = job === 'doctor';
  const isFighter = job === 'patroller' || job === 'asteroid_breaker' || job === 'chief_pilot';

  return [
    {
      id: 'shift_work',
      kind: isTech ? 'repair' : isDoc ? 'revive' : isFighter ? 'combat' : 'mission',
      label: isTech
        ? 'Sửa 2 trạm hỏng trên tàu'
        : isDoc
        ? 'Cấp cứu / hỗ trợ 1 đồng đội'
        : isFighter
        ? 'Hạ 2 tàu địch / thiên thạch'
        : 'Hoàn thành 2 nhiệm vụ phòng',
      target: isDoc ? 1 : 2,
      progress: 0,
      rewardCredits: 55,
      rewardMorale: 10,
      claimed: false,
    },
    {
      id: 'shift_repair_or_weld',
      kind: isTech ? 'weld' : 'repair',
      label: isTech ? 'Hàn 1 vết nứt vỏ tàu' : 'Hoàn thành 1 ca sửa chữa',
      target: 1,
      progress: 0,
      rewardCredits: 40,
      rewardMorale: 6,
      claimed: false,
    },
    {
      id: 'shift_planet',
      kind: 'planet',
      label: 'Thu thập vật tư / cứu người tại hành tinh',
      target: 2,
      progress: 0,
      rewardCredits: 65,
      rewardMorale: 12,
      claimed: false,
    },
  ];
}

export function advanceShiftGoals(
  goals: ShiftGoal[],
  kind: ShiftGoalKind,
  amount = 1
): { goals: ShiftGoal[]; newlyCompleted: ShiftGoal[] } {
  const newlyCompleted: ShiftGoal[] = [];
  const next = goals.map((g) => {
    if (g.kind !== kind || g.claimed) return g;
    const progress = Math.min(g.target, g.progress + amount);
    if (progress >= g.target) {
      const done: ShiftGoal = { ...g, progress, claimed: true };
      newlyCompleted.push(done);
      return done;
    }
    return { ...g, progress };
  });
  return { goals: next, newlyCompleted };
}

// --- Quick AI Command System ---
export type AiCommandKind = 'follow' | 'repair' | 'rescue' | 'guard' | 'free';

export interface AiCommandMeta {
  id: AiCommandKind;
  label: string;
  shortLabel: string;
  icon: string;
  desc: string;
}

export const AI_COMMAND_LIST: AiCommandMeta[] = [
  { id: 'follow', label: 'Theo sát bảo vệ tôi', shortLabel: 'Theo tôi', icon: '🛡️', desc: 'Điều 2 AI gần nhất đi theo hỗ trợ bạn.' },
  { id: 'repair', label: 'Đi sửa lỗi tàu', shortLabel: 'Sửa lỗi', icon: '🔧', desc: 'Điều AI thợ/rảnh tới trạm hỏng gần nhất.' },
  { id: 'rescue', label: 'Cứu đồng đội gục', shortLabel: 'Cứu người', icon: '🆘', desc: 'Điều AI đi khiêng & đưa người gục về Y tế.' },
  { id: 'guard', label: 'Canh gác phòng này', shortLabel: 'Canh gác', icon: '👁️', desc: 'Điều AI tới đứng gác tại phòng bạn đang ở.' },
  { id: 'free', label: 'Tự do làm việc', shortLabel: 'Tự do', icon: '✅', desc: 'Trả toàn bộ AI về chế độ tự vận hành.' },
];

// --- Saboteur / Impostor Special Abilities (especially Survival mode) ---
export const DISGUISE_DURATION_MS = 10000;
export const DISGUISE_COOLDOWN_MS = 55000;
export const BLACKOUT_COOLDOWN_MS = 110000;
export const SABOTEUR_DAMAGE_COOLDOWN_MS = 55000;
export const SABOTEUR_KNOCKOUT_COOLDOWN_MS = 30000;
export const PLANET_TRAVEL_READY_PROGRESS = 100;

// --- End-Match Leaderboard & MVP Badges ---
export interface PlayerMatchStats {
  playerId: string;
  name: string;
  colorId: string;
  isBot?: boolean;
  repairsDone: number;
  missionsDone: number;
  breachesWelded: number;
  revivesDone: number;
  combatWins: number;
  creditsEarned: number;
  survivorsRescued: number;
  sabotagesDone: number;
}

export interface MvpBadgeAward {
  title: string;
  icon: string;
  playerId: string;
  playerName: string;
  metric: string;
  color: string;
}

export function createEmptyMatchStats(p: {
  id: string;
  name: string;
  colorId: string;
  isBot?: boolean;
}): PlayerMatchStats {
  return {
    playerId: p.id,
    name: p.name,
    colorId: p.colorId,
    isBot: p.isBot,
    repairsDone: 0,
    missionsDone: 0,
    breachesWelded: 0,
    revivesDone: 0,
    combatWins: 0,
    creditsEarned: 0,
    survivorsRescued: 0,
    sabotagesDone: 0,
  };
}

export function computeMvpAwards(stats: PlayerMatchStats[]): MvpBadgeAward[] {
  if (stats.length === 0) return [];
  const awards: MvpBadgeAward[] = [];

  const pickBest = (
    scoreFn: (s: PlayerMatchStats) => number,
    title: string,
    icon: string,
    fmt: (v: number) => string,
    color: string
  ) => {
    let best: PlayerMatchStats | null = null;
    let bestVal = 0;
    for (const s of stats) {
      const v = scoreFn(s);
      if (v > bestVal) {
        bestVal = v;
        best = s;
      }
    }
    if (best && bestVal > 0) {
      awards.push({
        title,
        icon,
        playerId: best.playerId,
        playerName: best.name,
        metric: fmt(bestVal),
        color,
      });
    }
  };

  pickBest((s) => s.repairsDone + s.breachesWelded, 'Thợ sửa thần tốc', '🔧', (v) => `${v} lỗi`, '#fbbf24');
  pickBest((s) => s.missionsDone, 'Bàn tay vàng', '✨', (v) => `${v} việc`, '#2dd4bf');
  pickBest((s) => s.revivesDone + s.survivorsRescued, 'Người hùng cứu hộ', '🩺', (v) => `${v} người`, '#34d399');
  pickBest((s) => s.combatWins, 'Vệ binh tinh hà', '🚀', (v) => `${v} hạ`, '#38bdf8');
  pickBest((s) => s.creditsEarned, 'Đại gia tàu K-8', '🪙', (v) => `${v}đ`, '#facc15');
  pickBest((s) => s.sabotagesDone, 'Bóng ma phá hoại', '🕶️', (v) => `${v} pha`, '#fb7185');

  return awards;
}

// --- Scenic Planet Exploration & Rescue Generator ---
export type PlanetBiomeId = 'emerald_lagoon' | 'amber_dusk' | 'crystal_aurora';

export interface PlanetSupplyNode {
  id: string;
  x: number;
  y: number;
  kind: 'ore' | 'crystal' | 'oil' | 'medkit' | 'ration' | 'crate';
  label: string;
  loot: Partial<ShipResources>;
  ammo?: number;
  collected: boolean;
}

export interface PlanetSurvivor {
  id: string;
  name: string;
  colorId: string;
  x: number;
  y: number;
  dialog: string;
  /** Secret chance to infiltrate as a Saboteur when rescued onto the ship */
  secretSaboteur: boolean;
  rescued: boolean;
}

export interface PlanetSite {
  id: string;
  name: string;
  subtitle: string;
  biome: PlanetBiomeId;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  groundColor: string;
  hillFar: string;
  hillNear: string;
  accent: string;
  supplies: PlanetSupplyNode[];
  survivors: PlanetSurvivor[];
  shipX: number;
  shipY: number;
}

const PLANET_TEMPLATES: Array<{
  name: string;
  subtitle: string;
  biome: PlanetBiomeId;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  groundColor: string;
  hillFar: string;
  hillNear: string;
  accent: string;
}> = [
  {
    name: 'Hành tinh Lục Bảo · Aether-7',
    subtitle: 'Rừng phát quang bên hồ tinh vân và bầu trời hai mặt trăng.',
    biome: 'emerald_lagoon',
    skyTop: '#061529',
    skyMid: '#0d3b4c',
    skyBottom: '#1c6d6e',
    groundColor: '#0e3033',
    hillFar: '#0a2530',
    hillNear: '#124240',
    accent: '#5eead4',
  },
  {
    name: 'Hành tinh Hoàng Hôn · Solis-4',
    subtitle: 'Cồn cát hổ phách lấp lánh dưới hành tinh có vành đai vàng.',
    biome: 'amber_dusk',
    skyTop: '#160d2c',
    skyMid: '#5a2847',
    skyBottom: '#c96f4a',
    groundColor: '#442429',
    hillFar: '#32182d',
    hillNear: '#5c2f2d',
    accent: '#fdba74',
  },
  {
    name: 'Hành tinh Cực Quang · Borealis-9',
    subtitle: 'Thung lũng pha lê tuyết xanh phản chiếu dải cực quang rực rỡ.',
    biome: 'crystal_aurora',
    skyTop: '#070f24',
    skyMid: '#182b5a',
    skyBottom: '#2d687d',
    groundColor: '#1b354d',
    hillFar: '#12223d',
    hillNear: '#234663',
    accent: '#7dd3fc',
  },
];

const SURVIVOR_NAMES = ['Minh An', 'Gia Huy', 'Lan Chi', 'Khánh Vy', 'Tuấn Kiệt', 'Hạ My', 'Bảo Nam', 'Thảo Linh'];
const SURVIVOR_COLORS = ['sky', 'amber', 'emerald', 'rose', 'violet', 'teal'];
const SURVIVOR_DIALOGS = [
  'Cảm ơn tàu K-8! Tôi bị mắc kẹt ở đây 3 ngày rồi!',
  'Hãy đưa tôi lên tàu, tôi có thể giúp sửa chữa & vận hành!',
  'Vật tư rơi đầy quanh bãi đáp, thu nhặt nhanh trước khi bão tới!',
  'Cẩn thận... tôi nghe thấy có ai đó lén theo dõi đoàn cứu hộ!',
];

export function generatePlanetSite(sectorIndex = 0, rng: () => number = Math.random): PlanetSite {
  const tpl = PLANET_TEMPLATES[Math.abs(sectorIndex) % PLANET_TEMPLATES.length];
  const supplyDefs: Array<{ kind: PlanetSupplyNode['kind']; label: string; loot: Partial<ShipResources>; ammo?: number }> = [
    { kind: 'ore', label: 'Quặng sáng (+4)', loot: { rawOre: 4 } },
    { kind: 'crystal', label: 'Tinh thể lam (+2)', loot: { crystals: 2 } },
    { kind: 'oil', label: 'Bình dầu nhiên liệu (+3)', loot: { engineOil: 3 } },
    { kind: 'medkit', label: 'Hộp y tế SOS (+2)', loot: { medkits: 2 } },
    { kind: 'ration', label: 'Lương khô sinh tồn (+4)', loot: { rations: 4 } },
    { kind: 'crate', label: 'Kiện vật tư (+2 · LK +2)', loot: { supplyCrates: 2, spareParts: 2 }, ammo: 5 },
    { kind: 'crystal', label: 'Cụm tinh thể (+2)', loot: { crystals: 2 } },
    { kind: 'ore', label: 'Mạch quặng thô (+3)', loot: { rawOre: 3 } },
  ];

  const supplies: PlanetSupplyNode[] = supplyDefs.map((d, i) => ({
    id: `ps_${sectorIndex}_${i}`,
    x: 110 + ((i * 105 + Math.floor(rng() * 35)) % 760),
    y: 300 + Math.floor(rng() * 140),
    kind: d.kind,
    label: d.label,
    loot: d.loot,
    ammo: d.ammo,
    collected: false,
  }));

  // Spawn 2-3 stranded survivors; in survival mode one of them may secretly be a Saboteur!
  const survivorCount = 2 + (rng() < 0.55 ? 1 : 0);
  const saboteurSlot = rng() < 0.65 ? Math.floor(rng() * survivorCount) : -1;
  const survivors: PlanetSurvivor[] = Array.from({ length: survivorCount }).map((_, i) => ({
    id: `surv_${sectorIndex}_${i}`,
    name: SURVIVOR_NAMES[(sectorIndex * 3 + i) % SURVIVOR_NAMES.length],
    colorId: SURVIVOR_COLORS[(sectorIndex + i * 2) % SURVIVOR_COLORS.length],
    x: 240 + i * 230 + Math.floor(rng() * 40),
    y: 315 + Math.floor(rng() * 100),
    dialog: SURVIVOR_DIALOGS[(sectorIndex + i) % SURVIVOR_DIALOGS.length],
    secretSaboteur: i === saboteurSlot,
    rescued: false,
  }));

  return {
    id: `planet_${sectorIndex}_${Date.now()}`,
    ...tpl,
    supplies,
    survivors,
    shipX: 165,
    shipY: 268,
  };
}

export function getSuggestedTargetRoom(
  workplaceRoomId: RoomId,
  myTaskRooms: RoomId[],
  faultRooms: RoomId[]
): RoomId {
  if (myTaskRooms.length > 0) return myTaskRooms[0];
  if (faultRooms.length > 0) return faultRooms[0];
  return workplaceRoomId;
}

// --- Scheduled Medical Checkup System (keeps Doctor actively working) ---
export const CHECKUP_INTERVAL_MS = 110_000;
export const INITIAL_CHECKUP_MIN_MS = 28_000;
export const INITIAL_CHECKUP_MAX_MS = 65_000;
export const CHECKUP_DOCTOR_PAY = 45;
export const CHECKUP_HEAL_HP = 30;
export const CHECKUP_HEAL_STAMINA = 25;
export const CHECKUP_HEAL_MORALE = 10;
export const CHECKUP_RANGE = 185;

export function getNextInitialCheckupAt(now: number, rng: () => number = Math.random): number {
  return now + INITIAL_CHECKUP_MIN_MS + Math.floor(rng() * (INITIAL_CHECKUP_MAX_MS - INITIAL_CHECKUP_MIN_MS));
}

export function isCheckupDue(nextCheckupAt: number | undefined, now: number): boolean {
  return typeof nextCheckupAt === 'number' && now >= nextCheckupAt;
}

// --- Armory Weapons Rack (free/issued combat gear for Boarding Battles) ---
export interface ArmoryWeaponOption {
  type: 'laser_rifle' | 'plasma_sprayer' | 'nano_shield';
  name: string;
  badge: string;
  desc: string;
  color: string;
}

export const ARMORY_WEAPON_RACK: ArmoryWeaponOption[] = [
  {
    type: 'laser_rifle',
    name: 'Súng Plasma hạng nặng',
    badge: 'ST cao · Tầm xa',
    desc: 'Trang bị chủ lực khi tràn sang tấn công chiến hạm địch.',
    color: '#38bdf8',
  },
  {
    type: 'plasma_sprayer',
    name: 'Súng Xịt Liên Thanh',
    badge: 'Bắn nhanh',
    desc: 'Tốc độ bắn cao, quét địch tầm gần trên cầu nối đổ bộ.',
    color: '#a3e635',
  },
  {
    type: 'nano_shield',
    name: 'Giáp Nano Chiến Đấu',
    badge: 'Giảm 60% ST',
    desc: 'Bảo vệ bản thân khi giáp lá cà hoặc chống zombie.',
    color: '#22d3ee',
  },
];

