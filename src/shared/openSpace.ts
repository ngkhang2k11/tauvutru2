export const SHARED_GALAXY_CODE = '000';
export const GALAXY_SIZE = 1000;
export const GALAXY_RADAR_RANGE = 260;
export const GALAXY_IDENTIFY_RANGE = 125;
export const GALAXY_SCAN_DURATION_MS = 12_000;
export const GALAXY_DOCK_RANGE = 85;
export const GALAXY_SHIP_SPEED = 110; // coordinate units per second
export const GALAXY_ENEMY_RESPAWN_MS = 45_000;

export interface GalaxyEnemyNode {
  id: string;
  name: string;
  x: number;
  y: number;
  maxHullHp: number;
  threat: 1 | 2 | 3;
  isBoss?: boolean;
  respawnAt?: number;
}

export interface GalaxyShipSummary {
  shipCode: string;
  shipName: string;
  captainName: string;
  captainColorId: string;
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
  return {
    x: clampGalaxyCoord(120 + Math.random() * (GALAXY_SIZE - 240)),
    y: clampGalaxyCoord(120 + Math.random() * (GALAXY_SIZE - 240)),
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

export function createInitialGalaxyEnemies(now: number): GalaxyEnemyNode[] {
  const nodes: GalaxyEnemyNode[] = [];
  for (let i = 0; i < GALAXY_ENEMY_TEMPLATES.length; i++) {
    const tpl = GALAXY_ENEMY_TEMPLATES[i];
    const angle = (i / GALAXY_ENEMY_TEMPLATES.length) * Math.PI * 2 + 0.35;
    const radius = tpl.isBoss ? 340 : 180 + (i % 3) * 105;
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
  allShips: {
    shipCode: string;
    shipName: string;
    captainName: string;
    captainColorId: string;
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
  const ships: GalaxyShipSummary[] = [];
  for (const s of params.allShips) {
    const isSelf = s.shipCode === params.selfShipCode;
    const dist = Math.round(Math.hypot(s.x - params.selfX, s.y - params.selfY));
    const inRadar = isSelf || scanActive || dist <= GALAXY_RADAR_RANGE;
    // Players discover each other organically when flying/scanning near their coordinates
    if (!inRadar && dist > GALAXY_RADAR_RANGE * 1.75) continue;
    const identified = isSelf || scanActive || dist <= GALAXY_IDENTIFY_RANGE;
    ships.push({
      shipCode: s.shipCode,
      shipName: identified ? s.shipName : 'Tín hiệu tàu lạ',
      captainName: identified ? s.captainName : '???',
      captainColorId: identified ? s.captainColorId : 'slate',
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
  }

  const enemies: GalaxyEnemySummary[] = [];
  for (const en of params.enemies) {
    if (en.respawnAt && params.now < en.respawnAt) continue;
    const dist = Math.round(Math.hypot(en.x - params.selfX, en.y - params.selfY));
    const visible = scanActive || dist <= GALAXY_RADAR_RANGE * 1.55;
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
    ships,
    enemies,
  };
}
