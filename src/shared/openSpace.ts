export const SHARED_GALAXY_CODE = '000';
export const GALAXY_SIZE = 2400;
export const GALAXY_RADAR_RANGE = 340;
export const GALAXY_IDENTIFY_RANGE = 185;
export const GALAXY_SCAN_DURATION_MS = 12_000;
export const GALAXY_DOCK_RANGE = 95;
export const GALAXY_TRADE_RANGE = 260;
export const GALAXY_SHIP_SPEED = 155; // coordinate units per second
export const GALAXY_ENEMY_RESPAWN_MS = 45_000;
export const GALAXY_WORLD_BOSS_INTERVAL_MS = 210_000;
export const GALAXY_CHAT_MAX_MESSAGES = 40;

export type ShipCosmeticIcon = 'rocket' | 'shield' | 'crown' | 'skull' | 'bolt' | 'star';

export const SHIP_COSMETIC_ICONS: { id: ShipCosmeticIcon; emoji: string; label: string }[] = [
  { id: 'rocket', emoji: '🚀', label: 'Tên lửa' },
  { id: 'shield', emoji: '🛡', label: 'Khiên' },
  { id: 'crown', emoji: '👑', label: 'Vương miện' },
  { id: 'skull', emoji: '☠', label: 'Hải tặc' },
  { id: 'bolt', emoji: '⚡', label: 'Tia chớp' },
  { id: 'star', emoji: '⭐', label: 'Ngôi sao' },
];

export const SHIP_COLOR_PRESETS: { id: string; hex: string; label: string }[] = [
  { id: 'cyan', hex: '#22d3ee', label: 'Xanh băng' },
  { id: 'emerald', hex: '#34d399', label: 'Lục bảo' },
  { id: 'amber', hex: '#fbbf24', label: 'Vàng kim' },
  { id: 'rose', hex: '#fb7185', label: 'Hồng ngọc' },
  { id: 'violet', hex: '#a78bfa', label: 'Tím tinh vân' },
  { id: 'orange', hex: '#fb923c', label: 'Cam lửa' },
];

export const GALAXY_QUICK_CHAT_PRESETS = [
  'Xin hòa bình',
  'Gặp ở giữa',
  'Cứu viện!',
  'Lập liên minh?',
];

export type GalaxyTradeResourceKey = 'rawOre' | 'engineOil' | 'medkits' | 'rations' | 'crystals' | 'spareParts';

export const GALAXY_TRADE_OFFERS: {
  id: GalaxyTradeResourceKey;
  label: string;
  amount: number;
  emoji: string;
  rewardCredits: number;
}[] = [
  { id: 'rawOre', label: 'Quặng', amount: 2, emoji: '🪨', rewardCredits: 25 },
  { id: 'engineOil', label: 'Dầu máy', amount: 2, emoji: '🛢', rewardCredits: 30 },
  { id: 'medkits', label: 'Bộ y tế', amount: 2, emoji: '🧰', rewardCredits: 35 },
  { id: 'rations', label: 'Lương thực', amount: 2, emoji: '🍞', rewardCredits: 20 },
  { id: 'spareParts', label: 'Linh kiện', amount: 2, emoji: '⚙', rewardCredits: 30 },
  { id: 'crystals', label: 'Tinh thể', amount: 1, emoji: '💎', rewardCredits: 45 },
];

export type GalaxyShipUpgradeKind = 'hull' | 'turret' | 'radar';

export interface GalaxyShipUpgrades {
  hullLevel: number;
  turretLevel: number;
  radarLevel: number;
}

export function getGalaxyUpgradeCost(level: number): { credits: number; crystals: number; spareParts: number } {
  const safe = Math.max(1, Math.min(5, Math.floor(level)));
  return {
    credits: 40 + (safe - 1) * 35,
    crystals: safe >= 2 ? safe - 1 : 0,
    spareParts: 1 + safe,
  };
}

export interface GalaxyChatMessage {
  id: string;
  shipCode: string;
  shipName: string;
  senderName: string;
  colorHex: string;
  allianceName: string | null;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface GalaxyAllianceInvite {
  id: string;
  fromShipCode: string;
  fromShipName: string;
  allianceName: string;
  createdAt: number;
}

export interface GalaxyLeaderboardEntry {
  shipCode: string;
  shipName: string;
  captainName: string;
  icon: ShipCosmeticIcon;
  colorHex: string;
  allianceName: string | null;
  wins: number;
  kills: number;
  score: number;
  isSelf: boolean;
}

export interface GalaxyWorldEventState {
  kind: 'none' | 'world_boss' | 'meteor_belt';
  title: string;
  description: string;
  startedAt: number;
  endsAt: number;
  nextEventAt: number;
  bossNodeId?: string | null;
}

export interface GalaxyEnemyNode {
  id: string;
  name: string;
  x: number;
  y: number;
  maxHullHp: number;
  threat: 1 | 2 | 3;
  isBoss?: boolean;
  isWorldBoss?: boolean;
  respawnAt?: number;
}

export interface GalaxyShipSummary {
  shipCode: string;
  shipName: string;
  captainName: string;
  captainColorId: string;
  shipIcon: ShipCosmeticIcon;
  shipColorHex: string;
  allianceName: string | null;
  isAlly: boolean;
  upgrades: GalaxyShipUpgrades;
  wins: number;
  kills: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  crewCount: number;
  inBattle: boolean;
  isSelf: boolean;
  isPlayerShip: true;
  identified: boolean;
  distFromSelf: number;
}

export interface GalaxyEnemySummary extends GalaxyEnemyNode {
  distFromSelf: number;
  visible: boolean;
}

export interface GalaxySnapshot {
  galaxyCode: string;
  selfShipCode: string;
  selfX: number;
  selfY: number;
  selfTargetX: number;
  selfTargetY: number;
  scanActiveUntil: number;
  onlineShipsCount: number;
  selfAllianceName: string | null;
  selfIcon: ShipCosmeticIcon;
  selfColorHex: string;
  selfUpgrades: GalaxyShipUpgrades;
  pendingAllianceInvites: GalaxyAllianceInvite[];
  chatMessages: GalaxyChatMessage[];
  leaderboard: GalaxyLeaderboardEntry[];
  worldEvent: GalaxyWorldEventState | null;
  ships: GalaxyShipSummary[];
  enemies: GalaxyEnemySummary[];
}

const GALAXY_ENEMY_TEMPLATES: { name: string; maxHullHp: number; threat: 1 | 2 | 3; isBoss?: boolean }[] = [
  { name: 'Tuần dương Hỏa Lang', maxHullHp: 100, threat: 1 },
  { name: 'Tàu Cướp Biển Đỏ', maxHullHp: 105, threat: 1 },
  { name: 'Chiến hạm Xích Quỷ', maxHullHp: 120, threat: 2 },
  { name: 'Tàu Đột Kích Hắc Tinh', maxHullHp: 115, threat: 2 },
  { name: 'Thiết giáp hạm Vực Thẳm', maxHullHp: 135, threat: 2 },
  { name: 'Khu trục hạm Bóng Ma', maxHullHp: 110, threat: 2 },
  { name: 'Tàu Săn Mồi Sao Băng', maxHullHp: 95, threat: 1 },
  { name: 'Soái hạm Thiết Giáp Đen', maxHullHp: 155, threat: 3, isBoss: true },
  { name: 'Pháo đài Hủy Diệt Omega', maxHullHp: 170, threat: 3, isBoss: true },
  { name: 'Tàu Trinh Sát Lục Bảo', maxHullHp: 90, threat: 1 },
];

export function clampGalaxyCoord(value: number): number {
  if (!Number.isFinite(value)) return GALAXY_SIZE / 2;
  return Math.max(40, Math.min(GALAXY_SIZE - 40, Math.round(value)));
}

export function pickGalaxySpawnCoords(): { x: number; y: number } {
  const center = GALAXY_SIZE / 2;
  return {
    x: clampGalaxyCoord(center + (Math.random() - 0.5) * 420),
    y: clampGalaxyCoord(center + (Math.random() - 0.5) * 420),
  };
}

export function sanitizeShipName(raw: unknown, fallbackCaptainName?: string): string {
  const cleaned = typeof raw === 'string'
    ? raw.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 22)
    : '';
  if (cleaned.length > 0) return cleaned;
  const cap = typeof fallbackCaptainName === 'string' ? fallbackCaptainName.trim() : '';
  return cap ? `Tàu K-8 · ${cap}` : 'Tàu K-8';
}

export function sanitizeAllianceName(raw: unknown): string {
  return typeof raw === 'string'
    ? raw.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 14)
    : '';
}

export function sanitizeGalaxyChatText(raw: unknown): string {
  return typeof raw === 'string'
    ? raw.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)
    : '';
}

export function createDefaultGalaxyUpgrades(): GalaxyShipUpgrades {
  return { hullLevel: 1, turretLevel: 1, radarLevel: 1 };
}

export function createInitialGalaxyEnemies(now: number): GalaxyEnemyNode[] {
  const nodes: GalaxyEnemyNode[] = [];
  for (let i = 0; i < GALAXY_ENEMY_TEMPLATES.length; i++) {
    const tpl = GALAXY_ENEMY_TEMPLATES[i];
    const angle = (i / GALAXY_ENEMY_TEMPLATES.length) * Math.PI * 2 + 0.35;
    const radius = tpl.isBoss ? 760 : 280 + (i % 3) * 195;
    nodes.push({
      id: `en_${i}_${now % 10000}`,
      name: tpl.name,
      x: clampGalaxyCoord(GALAXY_SIZE / 2 + Math.cos(angle) * radius),
      y: clampGalaxyCoord(GALAXY_SIZE / 2 + Math.sin(angle) * radius),
      maxHullHp: tpl.maxHullHp,
      threat: tpl.threat,
      isBoss: tpl.isBoss,
    });
  }
  return nodes;
}

export function stepGalaxyShipPosition(
  curX: number,
  curY: number,
  targetX: number,
  targetY: number,
  dtSec: number
): { x: number; y: number; arrived: boolean } {
  const dx = targetX - curX;
  const dy = targetY - curY;
  const dist = Math.hypot(dx, dy);
  const step = Math.max(1, GALAXY_SHIP_SPEED * dtSec);
  if (dist <= step) {
    return { x: clampGalaxyCoord(targetX), y: clampGalaxyCoord(targetY), arrived: true };
  }
  return {
    x: curX + (dx / dist) * step,
    y: curY + (dy / dist) * step,
    arrived: false,
  };
}

export function buildGalaxySnapshot(params: {
  selfShipCode: string;
  selfX: number;
  selfY: number;
  selfTargetX: number;
  selfTargetY: number;
  scanActiveUntil: number;
  selfAllianceName?: string | null;
  selfIcon?: ShipCosmeticIcon;
  selfColorHex?: string;
  selfUpgrades?: GalaxyShipUpgrades;
  pendingAllianceInvites?: GalaxyAllianceInvite[];
  chatMessages?: GalaxyChatMessage[];
  worldEvent?: GalaxyWorldEventState | null;
  allShips: {
    shipCode: string;
    shipName: string;
    captainName: string;
    captainColorId: string;
    shipIcon?: ShipCosmeticIcon;
    shipColorHex?: string;
    allianceName?: string | null;
    upgrades?: GalaxyShipUpgrades;
    wins?: number;
    kills?: number;
    x: number;
    y: number;
    targetX: number;
    targetY: number;
    crewCount: number;
    inBattle: boolean;
  }[];
  enemies: GalaxyEnemyNode[];
  now: number;
}): GalaxySnapshot {
  const scanActive = params.now < params.scanActiveUntil;
  const selfUpgrades = params.selfUpgrades ?? createDefaultGalaxyUpgrades();
  const radarRange = GALAXY_RADAR_RANGE + (selfUpgrades.radarLevel - 1) * 110;
  const identifyRange = GALAXY_IDENTIFY_RANGE + (selfUpgrades.radarLevel - 1) * 90;
  const selfAlliance = params.selfAllianceName ?? null;
  const ships: GalaxyShipSummary[] = [];
  const leaderboard: GalaxyLeaderboardEntry[] = [];

  for (const s of params.allShips) {
    const isSelf = s.shipCode === params.selfShipCode;
    const allianceName = s.allianceName ?? null;
    const isAlly = !isSelf && Boolean(selfAlliance && allianceName && selfAlliance === allianceName);
    const dist = Math.round(Math.hypot(s.x - params.selfX, s.y - params.selfY));
    const identified = isSelf || isAlly || scanActive || dist <= identifyRange;
    const shipIcon = s.shipIcon ?? 'rocket';
    const shipColorHex = s.shipColorHex ?? '#22d3ee';
    const upgrades = s.upgrades ?? createDefaultGalaxyUpgrades();
    const wins = s.wins ?? 0;
    const kills = s.kills ?? 0;
    const score = wins * 100 + kills * 20 + (upgrades.hullLevel + upgrades.turretLevel + upgrades.radarLevel - 3) * 35;

    // Always include every online player ship so devices in Shared Galaxy 000 can ALWAYS spot & fly to each other
    ships.push({
      shipCode: s.shipCode,
      shipName: identified ? s.shipName : 'Tàu người chơi',
      captainName: identified ? s.captainName : '???',
      captainColorId: identified ? s.captainColorId : 'slate',
      shipIcon: identified ? shipIcon : 'rocket',
      shipColorHex: identified ? shipColorHex : '#94a3b8',
      allianceName: identified ? allianceName : null,
      isAlly,
      upgrades,
      wins,
      kills,
      x: Math.round(s.x),
      y: Math.round(s.y),
      targetX: Math.round(s.targetX),
      targetY: Math.round(s.targetY),
      crewCount: s.crewCount,
      inBattle: s.inBattle,
      isSelf,
      isPlayerShip: true,
      identified,
      distFromSelf: dist,
    });

    leaderboard.push({
      shipCode: s.shipCode,
      shipName: s.shipName,
      captainName: s.captainName,
      icon: shipIcon,
      colorHex: shipColorHex,
      allianceName,
      wins,
      kills,
      score,
      isSelf,
    });
  }

  leaderboard.sort((a, b) => b.score - a.score || b.wins - a.wins || b.kills - a.kills);

  const enemies: GalaxyEnemySummary[] = [];
  for (const en of params.enemies) {
    if (en.respawnAt && params.now < en.respawnAt) continue;
    const dist = Math.round(Math.hypot(en.x - params.selfX, en.y - params.selfY));
    const visible = Boolean(en.isWorldBoss) || scanActive || dist <= radarRange * 1.55;
    enemies.push({
      ...en,
      x: Math.round(en.x),
      y: Math.round(en.y),
      distFromSelf: dist,
      visible,
    });
  }

  return {
    galaxyCode: SHARED_GALAXY_CODE,
    selfShipCode: params.selfShipCode,
    selfX: Math.round(params.selfX),
    selfY: Math.round(params.selfY),
    selfTargetX: Math.round(params.selfTargetX),
    selfTargetY: Math.round(params.selfTargetY),
    scanActiveUntil: params.scanActiveUntil,
    onlineShipsCount: params.allShips.length,
    selfAllianceName: selfAlliance,
    selfIcon: params.selfIcon ?? 'rocket',
    selfColorHex: params.selfColorHex ?? '#22d3ee',
    selfUpgrades,
    pendingAllianceInvites: params.pendingAllianceInvites ?? [],
    chatMessages: params.chatMessages ?? [],
    leaderboard: leaderboard.slice(0, 12),
    worldEvent: params.worldEvent ?? null,
    ships,
    enemies,
  };
}
