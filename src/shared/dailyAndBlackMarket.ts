export type DailyMissionKind = 'fire' | 'asteroid' | 'enemy' | 'rescue' | 'wave' | 'match';

export interface DailyMissionItem {
  id: string;
  kind: DailyMissionKind;
  title: string;
  icon: string;
  target: number;
  progress: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface DailyState {
  dateKey: string;
  streakDays: number;
  streakClaimedToday: boolean;
  missions: DailyMissionItem[];
}

export type BlackMarketKey = 'laser_mk2' | 'rapid_foam' | 'jet_boots' | 'o2_exo';

export interface BlackMarketLevels {
  laser_mk2: number;
  rapid_foam: number;
  jet_boots: number;
  o2_exo: number;
}

export interface BlackMarketMeta {
  key: BlackMarketKey;
  name: string;
  desc: string;
  icon: string;
  maxLv: number;
  baseCost: number;
  stepCost: number;
  perkLabel: (lv: number) => string;
}

export const BLACK_MARKET_CATALOG: BlackMarketMeta[] = [
  {
    key: 'laser_mk2',
    name: 'Súng Laser Mk-II',
    desc: 'Tăng sát thương khi đổ bộ tàu địch và bắn thiên thạch.',
    icon: '🔫',
    maxLv: 3,
    baseCost: 140,
    stepCost: 100,
    perkLabel: (lv) => `+${lv * 25}% sát thương`,
  },
  {
    key: 'rapid_foam',
    name: 'Bình Bọt Siêu Tốc',
    desc: 'Dập cháy khoang nhanh hơn và cộng thêm xu vinh danh mỗi vụ cháy.',
    icon: '🧯',
    maxLv: 3,
    baseCost: 120,
    stepCost: 90,
    perkLabel: (lv) => `+${lv * 10} xu/đám cháy`,
  },
  {
    key: 'jet_boots',
    name: 'Giày Phản Lực Mini',
    desc: 'Tăng tốc chạy và độ linh hoạt khi di chuyển giữa các phòng.',
    icon: '🚀',
    maxLv: 3,
    baseCost: 180,
    stepCost: 120,
    perkLabel: (lv) => `+${lv * 8}% tốc độ`,
  },
  {
    key: 'o2_exo',
    name: 'Giáp Oxy Dự Phòng',
    desc: 'Tăng khả năng chống ngạt khi tàu mất oxy hoặc cháy lớn.',
    icon: '🫁',
    maxLv: 3,
    baseCost: 160,
    stepCost: 110,
    perkLabel: (lv) => `-${lv * 18}% hao oxy`,
  },
];

const DAILY_STORAGE_KEY = 'k8_daily_missions_v1';
const BM_STORAGE_KEY = 'k8_black_market_v1';

const DAILY_POOL: Omit<DailyMissionItem, 'id' | 'progress' | 'claimed'>[] = [
  { kind: 'asteroid', title: 'Bắn hạ / né 3 thiên thạch', icon: '☄️', target: 3, rewardCoins: 45 },
  { kind: 'fire', title: 'Dập tắt 2 đám cháy trên tàu', icon: '🧯', target: 2, rewardCoins: 50 },
  { kind: 'enemy', title: 'Hạ 2 tàu hoặc lính cướp biển', icon: '⚔️', target: 2, rewardCoins: 60 },
  { kind: 'rescue', title: 'Cứu 1 tín hiệu SOS khẩn cấp', icon: '🛟', target: 1, rewardCoins: 55 },
  { kind: 'wave', title: 'Vượt qua 1 đợt Thủ thành', icon: '🛡️', target: 1, rewardCoins: 65 },
  { kind: 'match', title: 'Hoàn thành 1 trận đấu bất kỳ', icon: '🏁', target: 1, rewardCoins: 50 },
];

export function getTodayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayKey(now = new Date()): string {
  const prev = new Date(now);
  prev.setDate(prev.getDate() - 1);
  return getTodayKey(prev);
}

function buildMissionsForDate(dateKey: string): DailyMissionItem[] {
  let seed = 0;
  for (let i = 0; i < dateKey.length; i++) {
    seed = (seed * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const picked: DailyMissionItem[] = [];
  const used = new Set<number>();
  for (let k = 0; k < 3; k++) {
    let idx = (seed + k * 7) % DAILY_POOL.length;
    while (used.has(idx)) {
      idx = (idx + 1) % DAILY_POOL.length;
    }
    used.add(idx);
    const tpl = DAILY_POOL[idx];
    picked.push({
      id: `${dateKey}_${tpl.kind}`,
      ...tpl,
      progress: 0,
      claimed: false,
    });
  }
  return picked;
}

export function getStreakRewardCoins(streakDays: number): number {
  return Math.min(90, 20 + Math.max(0, streakDays - 1) * 10);
}

export function loadDailyState(now = new Date()): DailyState {
  const today = getTodayKey(now);
  const yesterday = getYesterdayKey(now);
  const fresh: DailyState = {
    dateKey: today,
    streakDays: 1,
    streakClaimedToday: false,
    missions: buildMissionsForDate(today),
  };
  if (typeof window === 'undefined') return fresh;
  try {
    const raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<DailyState>;
    if (parsed.dateKey === today && Array.isArray(parsed.missions) && parsed.missions.length === 3) {
      return {
        dateKey: today,
        streakDays: Math.max(1, Math.min(999, parsed.streakDays ?? 1)),
        streakClaimedToday: Boolean(parsed.streakClaimedToday),
        missions: parsed.missions,
      };
    }
    const nextStreak = parsed.dateKey === yesterday ? Math.min(999, (parsed.streakDays ?? 1) + 1) : 1;
    const rolled: DailyState = {
      dateKey: today,
      streakDays: nextStreak,
      streakClaimedToday: false,
      missions: buildMissionsForDate(today),
    };
    saveDailyState(rolled);
    return rolled;
  } catch {
    return fresh;
  }
}

export function saveDailyState(state: DailyState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function advanceDailyMission(state: DailyState, kind: DailyMissionKind, delta = 1): DailyState {
  let changed = false;
  const missions = state.missions.map((m) => {
    if (m.kind !== kind || m.claimed || m.progress >= m.target) return m;
    changed = true;
    return { ...m, progress: Math.min(m.target, m.progress + delta) };
  });
  if (!changed) return state;
  const next = { ...state, missions };
  saveDailyState(next);
  return next;
}

export function claimDailyMission(state: DailyState, missionId: string): { state: DailyState; coins: number } {
  const target = state.missions.find((m) => m.id === missionId);
  if (!target || target.claimed || target.progress < target.target) {
    return { state, coins: 0 };
  }
  const next: DailyState = {
    ...state,
    missions: state.missions.map((m) => (m.id === missionId ? { ...m, claimed: true } : m)),
  };
  saveDailyState(next);
  return { state: next, coins: target.rewardCoins };
}

export function claimDailyStreak(state: DailyState): { state: DailyState; coins: number } {
  if (state.streakClaimedToday) return { state, coins: 0 };
  const reward = getStreakRewardCoins(state.streakDays);
  const next: DailyState = { ...state, streakClaimedToday: true };
  saveDailyState(next);
  return { state: next, coins: reward };
}

export function loadBlackMarketLevels(): BlackMarketLevels {
  const def: BlackMarketLevels = { laser_mk2: 0, rapid_foam: 0, jet_boots: 0, o2_exo: 0 };
  if (typeof window === 'undefined') return def;
  try {
    const raw = window.localStorage.getItem(BM_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<BlackMarketLevels>;
    return {
      laser_mk2: Math.min(3, Math.max(0, Math.round(parsed.laser_mk2 ?? 0))),
      rapid_foam: Math.min(3, Math.max(0, Math.round(parsed.rapid_foam ?? 0))),
      jet_boots: Math.min(3, Math.max(0, Math.round(parsed.jet_boots ?? 0))),
      o2_exo: Math.min(3, Math.max(0, Math.round(parsed.o2_exo ?? 0))),
    };
  } catch {
    return def;
  }
}

export function saveBlackMarketLevels(levels: BlackMarketLevels): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BM_STORAGE_KEY, JSON.stringify(levels));
  } catch {
    // ignore storage errors
  }
}

export function getBlackMarketCost(key: BlackMarketKey, currentLv: number): number {
  const meta = BLACK_MARKET_CATALOG.find((i) => i.key === key);
  if (!meta) return 9999;
  return meta.baseCost + currentLv * meta.stepCost;
}
