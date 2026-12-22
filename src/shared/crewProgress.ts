import type {
  BoardingBattleReport,
  BoardingState,
  CrewRankId,
  EscortFormation,
  EscortShip,
  PlayerState,
  ShipHazardState,
} from './types';

// ============================================================
// 1. AI PERFORMANCE & ADAPTIVE THROTTLING (Chống lag khi nhiều AI)
// ============================================================
export const ECO_TARGET_CREW_CLASSIC = 7;
export const ECO_TARGET_CREW_ZOMBIE = 9;
export const SOFT_AI_CAP_NORMAL = 12;
export const SOFT_AI_CAP_ECO = 8;
export const BOT_THROTTLE_DIST_PX = 1050;

export function getSoftAiCap(perfMode?: 'normal' | 'eco'): number {
  return perfMode === 'eco' ? SOFT_AI_CAP_ECO : SOFT_AI_CAP_NORMAL;
}

/**
 * Decides whether a bot should skip this AI simulation tick to save CPU.
 * Bots close to any real player (or on the same ship during combat) always update smoothly;
 * distant bots on another ship or >1050px away run at 1/2 rate (normal) or 1/3 rate (eco).
 */
export function shouldThrottleBot(
  bot: PlayerState,
  humans: { x: number; y: number; shipId: 'k8' | 'enemy' }[],
  tickIndex: number,
  perfMode: 'normal' | 'eco' = 'normal'
): boolean {
  if (humans.length === 0) return false;
  if (bot.isDowned || bot.carryingEnemyId) return false;
  const botShip = bot.shipId ?? 'k8';
  let minDist = Infinity;
  let anySameShip = false;
  for (const h of humans) {
    if (h.shipId === botShip) {
      anySameShip = true;
      const d = Math.hypot(bot.x - h.x, bot.y - h.y);
      if (d < minDist) minDist = d;
    }
  }
  const hash = bot.id.charCodeAt(bot.id.length - 1) || 0;
  if (!anySameShip || minDist > BOT_THROTTLE_DIST_PX) {
    return perfMode === 'eco' ? (tickIndex + hash) % 3 !== 0 : (tickIndex + hash) % 2 !== 0;
  }
  if (perfMode === 'eco' && minDist > 520) {
    return (tickIndex + hash) % 2 !== 0;
  }
  return false;
}

// ============================================================
// 2. HỆ THỐNG DANH HIỆU & CẤP BẬC PHI HÀNH ĐOÀN
// ============================================================
export interface CrewRankMeta {
  id: CrewRankId;
  label: string;
  shortLabel: string;
  minPoints: number;
  color: string;
  speedBonus: number;
  damageBonus: number;
  icon: string;
}

export const CREW_RANKS: CrewRankMeta[] = [
  { id: 'rookie', label: 'Tân binh', shortLabel: 'TB', minPoints: 0, color: '#94a3b8', speedBonus: 0, damageBonus: 0, icon: '•' },
  { id: 'spacer', label: 'Thủy thủ', shortLabel: 'TT', minPoints: 35, color: '#38bdf8', speedBonus: 0.03, damageBonus: 0, icon: '★' },
  { id: 'officer', label: 'Sĩ quan', shortLabel: 'SQ', minPoints: 95, color: '#34d399', speedBonus: 0.05, damageBonus: 0, icon: '★★' },
  { id: 'commander', label: 'Thuyền phó', shortLabel: 'TP', minPoints: 190, color: '#fbbf24', speedBonus: 0.07, damageBonus: 1, icon: '◆' },
  { id: 'admiral', label: 'Đại tướng', shortLabel: 'ĐT', minPoints: 340, color: '#f472b6', speedBonus: 0.09, damageBonus: 1, icon: '♛' },
];

export function getRankForPoints(points = 0): CrewRankMeta {
  let rank = CREW_RANKS[0];
  for (const r of CREW_RANKS) {
    if (points >= r.minPoints) rank = r;
  }
  return rank;
}

export function getNextRankMeta(points = 0): CrewRankMeta | null {
  for (const r of CREW_RANKS) {
    if (r.minPoints > points) return r;
  }
  return null;
}

export function awardRankPoints(
  player: PlayerState,
  delta: number
): { rankedUp: boolean; rank: CrewRankMeta; points: number } {
  const prevPoints = player.rankPoints ?? 0;
  const prevRank = getRankForPoints(prevPoints);
  const nextPoints = Math.max(0, prevPoints + Math.round(delta));
  player.rankPoints = nextPoints;
  const nextRank = getRankForPoints(nextPoints);
  return {
    rankedUp: nextRank.id !== prevRank.id && nextRank.minPoints > prevRank.minPoints,
    rank: nextRank,
    points: nextPoints,
  };
}

// ============================================================
// 3. ĐỘI HÌNH & NÂNG CẤP TÀU HỘ TỐNG
// ============================================================
export const ESCORT_FORMATIONS: EscortFormation[] = ['defend', 'assault', 'harvest'];

export const ESCORT_FORMATION_META: Record<
  EscortFormation,
  { label: string; shortLabel: string; desc: string; color: string }
> = {
  defend: { label: 'Phòng thủ', shortLabel: 'Thủ', desc: 'Bay sát quanh K-8, bắn chặn địch gần nhất.', color: '#38bdf8' },
  assault: { label: 'Xung kích', shortLabel: 'Công', desc: 'Chủ động lao tới áp sát & bắn dồn tàu địch.', color: '#fb7185' },
  harvest: { label: 'Gom thiên thạch', shortLabel: 'Gom', desc: 'Bám theo và bắn vỡ thiên thạch để thu quặng/TT.', color: '#fbbf24' },
};

export const MAX_ESCORT_LEVEL = 3;

export function getEscortUpgradeCost(escort: EscortShip): {
  credits: number;
  rawOre: number;
  crystals: number;
} | null {
  const lv = escort.level ?? 1;
  if (lv >= MAX_ESCORT_LEVEL) return null;
  return {
    credits: 65 * lv,
    rawOre: 2 + lv,
    crystals: 1 + lv,
  };
}

// ============================================================
// 4. CHIÊU HÀNG TÙ BINH
// ============================================================
export const PRISONER_RECRUIT_COST = {
  credits: 80,
  rations: 1,
} as const;

// ============================================================
// 5. BÁO CÁO & BIỂU ĐỒ GIAO TRANH SAU TRẬN ĐỔ BỘ
// ============================================================
export function recordBattleContribution(
  boarding: BoardingState,
  unitId: string,
  unitName: string,
  isBot: boolean,
  damageDealt: number,
  kills = 0,
  minesTriggered = 0
): void {
  if (!boarding.battleStats) boarding.battleStats = {};
  const existing = boarding.battleStats[unitId] ?? {
    id: unitId,
    name: unitName,
    isBot,
    damageDealt: 0,
    kills: 0,
    minesTriggered: 0,
  };
  existing.name = unitName;
  existing.damageDealt += Math.max(0, Math.round(damageDealt));
  existing.kills += Math.max(0, kills);
  existing.minesTriggered += Math.max(0, minesTriggered);
  boarding.battleStats[unitId] = existing;
}

export function buildBattleReport(
  boarding: BoardingState,
  outcome: BoardingBattleReport['outcome'],
  now: number,
  idGen: () => string,
  prisonersCaptured = 0
): BoardingBattleReport {
  const entries = Object.values(boarding.battleStats ?? {})
    .sort((a, b) => b.damageDealt + b.kills * 4 - (a.damageDealt + a.kills * 4))
    .slice(0, 8);
  const report: BoardingBattleReport = {
    id: idGen(),
    enemyShipName: boarding.enemyShip?.name ?? 'Tàu địch',
    outcome,
    durationSec: boarding.startedAt > 0 ? Math.max(1, Math.round((now - boarding.startedAt) / 1000)) : 1,
    endedAt: now,
    isBoss: Boolean(boarding.isBossBattle || boarding.enemyShip?.isBoss),
    isCounterRaid: Boolean(boarding.isCounterRaid),
    enemiesDowned: boarding.enemiesDownedCount,
    sabotageCount: boarding.sabotageCount,
    prisonersCaptured,
    entries,
  };
  boarding.lastBattleReport = report;
  return report;
}

// ============================================================
// 6. ĐỘT KÍCH PHẢN CÔNG GIẢI CỨU TÙ BINH
// ============================================================
export const COUNTER_RAID_NAMES = [
  'Biệt đội Giải cứu Hắc Lang',
  'Hạm đội Phản công Xích Quỷ',
  'Tàu Đột kích Bão Thép',
];

export function bumpCounterRaidThreat(hazards: ShipHazardState, amount: number): number {
  const next = Math.max(0, Math.min(100, Math.round((hazards.counterRaidThreat ?? 0) + amount)));
  hazards.counterRaidThreat = next;
  return next;
}
