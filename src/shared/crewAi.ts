import {
  MIN_SLEEP_HOURS_PER_DAY,
  getSleepDebtHours,
  getSleepHoursToday,
  isBotSleepShift,
} from './dayNight';
import {
  CANTEEN_MENU,
  INITIAL_CREDITS,
  canBuyCanteenItem,
  canJobDoMission,
  canJobRepair,
  canJobWeldBreach,
  getJobMeta,
} from './jobs';
import { ROOM_MISSIONS, getMissionById } from './missions';
import { findShipPath } from './pathfinding';
import {
  clampToWalkable,
  getRoomAtPoint,
  isPositionClear,
  moveWithCollision,
} from './physics';

export { findShipPath };

/**
 * Picks a walkable spot around an anchor (e.g., player) so AI stops beside the player
 * on the open side of a room instead of pushing straight into walls or corners.
 */
export function findClearFollowPoint(
  anchorX: number,
  anchorY: number,
  preferredAngle = 0,
  distance = 72
): { x: number; y: number } {
  const offsets = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, -(3 * Math.PI) / 4, Math.PI];
  for (const off of offsets) {
    const a = preferredAngle + off;
    const tx = anchorX + Math.cos(a) * distance;
    const ty = anchorY + Math.sin(a) * distance;
    if (isPositionClear(tx, ty, PLAYER_RADIUS)) {
      return { x: tx, y: ty };
    }
  }
  return clampToWalkable(anchorX, anchorY, anchorX, anchorY);
}
import { REPAIR_STATION_MAP } from './repairs';
import {
  BLADDER_URGENT_THRESHOLD,
  SPRAY_RANGE,
  checkMissionResourceCost,
  getBladderValue,
  getShipResources,
} from './shipHazards';
import { ROOMS, getRoomById } from './shipLayout';
import {
  KILL_RANGE,
  REPORT_RANGE,
  findNearestReportableBody,
} from './socialDeduction';
import {
  VENT_COOLDOWN_MS,
  VENT_INTERACT_RANGE,
  findNearestVent,
  getConnectedVents,
  getVentByRoom,
} from './vents';
import {
  ALL_ITEM_TYPES,
  ITEM_CATALOG,
  canCraftItem,
  getActiveItemByType,
  getBestAntiZombieWeapon,
} from './inventory';
import {
  MAX_PLAYERS_PER_ROOM,
  PLAYER_RADIUS,
  SUIT_COLORS,
  type DeadBody,
  type DoorLockEntry,
  type EmoteId,
  type EmergencySabotageState,
  type GameMode,
  type ItemType,
  type MeetingState,
  type PlayerRole,
  type PlayerState,
  type RepairRoundState,
  type RoomId,
  type ShipHazardState,
} from './types';

/** Total players (humans + AI) maintained when a room has few real players. */
export const MIN_CREW_WITH_BOTS = 9;
/** Total players (humans + AI) maintained in Zombie mode for intense co-op defense. */
export const ZOMBIE_MIN_CREW_WITH_BOTS = 11;
/** Delay before a replacement AI joins after a human leaves. */
export const BOT_REFILL_DELAY_MS = 2500;
/** Smooth simulation step interval for AI movement/actions (optimized to prevent lag). */
export const BOT_TICK_INTERVAL_MS = 220;

const REPAIR_URGENT_MS = 55_000;
const REPAIR_CRITICAL_MS = 30_000;
const MAX_BOTS_PER_GATHER_ROOM = 2;

export function getTargetCrewCount(gameMode: GameMode = 'classic', customTarget?: number): number {
  if (typeof customTarget === 'number' && Number.isFinite(customTarget)) {
    return Math.max(6, Math.min(MAX_PLAYERS_PER_ROOM, Math.round(customTarget)));
  }
  return gameMode === 'zombie' ? ZOMBIE_MIN_CREW_WITH_BOTS : MIN_CREW_WITH_BOTS;
}

const BOT_NAMES = [
  'Minh',
  'Linh',
  'Huy',
  'Trang',
  'Khoa',
  'Nhi',
  'Đức',
  'Vy',
  'Phúc',
  'An',
  'Tùng',
  'Mai',
  'Long',
  'Thảo',
  'Nam',
  'Hà',
  'Quân',
  'Ngọc',
  'Bảo',
  'Dũng',
  'Khang',
  'Lan',
  'Sơn',
  'Yến',
  'Bình',
  'Châu',
  'Duy',
  'Giang',
  'Hải',
  'Khánh',
  'My',
  'Nga',
  'Phát',
  'Quỳnh',
  'Tâm',
  'Tú',
  'Uyên',
  'Vũ',
];

const BOT_GREETINGS = [
  'Mình vào hỗ trợ tàu K-8 đây!',
  'Xin chào cả đội, chia nhau sửa phòng nhé!',
  'Có mặt! Để mình phụ một tay.',
];

const BOT_YIELD_MESSAGES = [
  'Mình nhường chỗ cho bạn mới nhé!',
  'Đủ người rồi, mình rút đây. Chúc cả đội vui!',
  'Có đồng đội mới vào rồi, mình nhường ghế nha!',
];

const BOT_REPAIR_CHAT = [
  'Để mình qua sửa',
  'Mình đang chạy tới sửa',
  'Mình lo trạm ở',
];

const BOT_OUTBREAK_CHAT = [
  'Có ổ virus rồi, để mình quét radar dò vị trí!',
  'Mình đi lấy thuốc kháng virus xử lý ổ dịch nhé.',
];

const BOT_EMERGENCY_CHAT = [
  'Lỗi khẩn cấp rồi! Mọi người chạy tới xử lý ngay!',
  'Để mình chạy qua sửa lỗi khẩn cấp!',
];

const BOT_MEETING_CREW_CHAT = [
  'Ai vừa ở gần khu vực đó vậy?',
  'Mọi người đang làm nhiệm vụ ở phòng nào thế?',
  'Mình thấy hơi nghi ngờ, bỏ phiếu cẩn thận nhé!',
  'Hồi nãy mình đi sửa trạm suốt mà.',
];

export type BotGoalKind =
  | 'idle'
  | 'repair'
  | 'fake_repair'
  | 'mission'
  | 'buy_food'
  | 'restroom'
  | 'spray_zombie'
  | 'spray_nest'
  | 'weld_breach'
  | 'scan_map'
  | 'sleep'
  | 'report_body'
  | 'hunt'
  | 'patrol';

export interface BotPoint {
  x: number;
  y: number;
}

export interface BotBrainState {
  id: string;
  speed: number;
  goalKind: BotGoalKind;
  targetId: string | null;
  targetRoomId: RoomId | null;
  path: BotPoint[];
  pathIndex: number;
  /** Time when the bot finishes its current task (simulates human solving time). */
  workingUntil: number;
  /** Next time the bot may re-evaluate its goal. */
  nextThinkAt: number;
  /** Cooldown for emotes so bots feel expressive without spamming. */
  nextEmoteAt: number;
  /** Last timestamp this bot sent a chat message. */
  lastChatAt: number;
  /** Tracks stuck detection so bot repaths around obstacles cleanly. */
  lastProgressX: number;
  lastProgressY: number;
  stuckCount: number;
  /** Preferred role focus so crew bots naturally divide work across the ship. */
  specialty: 'repair' | 'defense' | 'support' | 'medical';
  /** Cooldown for impostor AI sabotage/door actions. */
  nextSabotageThinkAt: number;
}

export type BotAction =
  | { type: 'move'; botId: string; x: number; y: number; vx: number; vy: number; facing: number; isMoving: boolean }
  | { type: 'emote'; botId: string; emote: EmoteId }
  | { type: 'chat'; botId: string; text: string }
  | { type: 'repair_complete'; botId: string; stationId: string }
  | { type: 'mission_complete'; botId: string; missionId: string }
  | { type: 'spray_antivirus'; botId: string; targetKind: 'nest' | 'zombie'; targetId: string }
  | { type: 'impostor_kill'; botId: string; targetId: string }
  | { type: 'toggle_door'; botId: string; roomId: RoomId; closed: boolean }
  | { type: 'trigger_emergency'; botId: string }
  | { type: 'report_body'; botId: string; bodyId: string }
  | { type: 'cast_vote'; botId: string; targetId: string }
  | { type: 'vent_travel'; botId: string; fromVentId: string; toVentId: string }
  | { type: 'craft_item'; botId: string; itemType: ItemType }
  | { type: 'use_item'; botId: string; itemId: string }
  | { type: 'weld_breach'; botId: string; breachId: string }
  | { type: 'scan_map'; botId: string }
  | { type: 'sleep'; botId: string; sleeping: boolean }
  | { type: 'buy_food'; botId: string; itemId: string }
  | { type: 'use_restroom'; botId: string };

export interface BotSocialContext {
  roles: Map<string, PlayerRole>;
  deadBodies: DeadBody[];
  doorLocks: Partial<Record<RoomId, DoorLockEntry>>;
  closedRooms: Set<RoomId>;
  emergency: EmergencySabotageState | null;
  emergencyCooldownUntil: number;
  killCooldowns: Map<string, number>;
  lastVentAt?: Map<string, number>;
  meeting: MeetingState | null;
  matchEnded: boolean;
  gameMode?: GameMode;
}

// Pathfinding is shared via ./pathfinding (re-exported above as findShipPath).

export function pickBotIdentity(
  existingPlayers: Iterable<PlayerState>,
  rng: () => number = Math.random
): { name: string; colorId: string } {
  const usedNames = new Set<string>();
  const usedColors = new Set<string>();
  for (const p of existingPlayers) {
    usedNames.add(p.name);
    usedColors.add(p.colorId);
  }
  const availableNames = BOT_NAMES.filter((n) => !usedNames.has(n));
  const name =
    availableNames.length > 0
      ? availableNames[Math.floor(rng() * availableNames.length)]
      : BOT_NAMES[Math.floor(rng() * BOT_NAMES.length)];

  const availableColors = SUIT_COLORS.map((c) => c.id).filter((id) => !usedColors.has(id));
  const colorId =
    availableColors.length > 0
      ? availableColors[Math.floor(rng() * availableColors.length)]
      : SUIT_COLORS[Math.floor(rng() * SUIT_COLORS.length)].id;

  return { name, colorId };
}

const SPECIALTIES: BotBrainState['specialty'][] = ['repair', 'defense', 'support', 'medical'];

export function pickBalancedSpecialty(index: number): BotBrainState['specialty'] {
  return SPECIALTIES[Math.abs(index) % SPECIALTIES.length];
}

export function createBotBrain(
  id: string,
  x: number,
  y: number,
  now: number,
  rng: () => number = Math.random,
  immediateThink = false,
  preferredSpecialty?: BotBrainState['specialty']
): BotBrainState {
  return {
    id,
    speed: 202 + Math.round(rng() * 52),
    goalKind: 'idle',
    targetId: null,
    targetRoomId: null,
    path: [],
    pathIndex: 0,
    workingUntil: 0,
    nextThinkAt: immediateThink ? now : now + 220 + Math.round(rng() * 1900),
    nextEmoteAt: now + 7000 + Math.round(rng() * 9000),
    lastChatAt: now - 15000,
    lastProgressX: x,
    lastProgressY: y,
    stuckCount: 0,
    specialty: preferredSpecialty ?? SPECIALTIES[Math.floor(rng() * SPECIALTIES.length)],
    nextSabotageThinkAt: now + 18000 + Math.round(rng() * 14000),
  };
}

export function pickRandomGreeting(rng: () => number = Math.random): string {
  return BOT_GREETINGS[Math.floor(rng() * BOT_GREETINGS.length)];
}

export function pickRandomYieldMessage(rng: () => number = Math.random): string {
  return BOT_YIELD_MESSAGES[Math.floor(rng() * BOT_YIELD_MESSAGES.length)];
}

/** Computes how many bots should leave immediately when a real human is about to join. */
export function howManyBotsShouldYield(
  humanCountBeforeJoin: number,
  botCount: number,
  targetCrew = MIN_CREW_WITH_BOTS
): number {
  if (botCount <= 0) return 0;
  const cappedTarget = Math.min(MAX_PLAYERS_PER_ROOM, targetCrew);
  const futureHumans = humanCountBeforeJoin + 1;
  const desiredBots = Math.max(0, cappedTarget - futureHumans);
  const mustLeaveForCap = Math.max(0, futureHumans + botCount - MAX_PLAYERS_PER_ROOM);
  const excessOverTarget = Math.max(0, botCount - desiredBots);
  return Math.min(botCount, Math.max(mustLeaveForCap, excessOverTarget));
}

/** Computes how many bots are missing to keep the room lively (0 if no humans remain). */
export function howManyBotsToAdd(
  humanCount: number,
  botCount: number,
  targetCrew = MIN_CREW_WITH_BOTS
): number {
  if (humanCount <= 0) return 0;
  const cappedTarget = Math.min(MAX_PLAYERS_PER_ROOM, targetCrew);
  const total = humanCount + botCount;
  if (total >= cappedTarget) return 0;
  return Math.min(MAX_PLAYERS_PER_ROOM - total, cappedTarget - total);
}

function getMissionByRoom(roomId: RoomId) {
  return ROOM_MISSIONS.find((m) => m.roomId === roomId) ?? null;
}

function setBotGoal(
  bot: BotBrainState,
  startX: number,
  startY: number,
  kind: BotGoalKind,
  targetId: string | null,
  targetRoomId: RoomId | null,
  goalX: number,
  goalY: number
): boolean {
  const path = findShipPath(startX, startY, goalX, goalY);
  if (path.length === 0 && Math.hypot(goalX - startX, goalY - startY) > 90) {
    return false;
  }
  bot.goalKind = kind;
  bot.targetId = targetId;
  bot.targetRoomId = targetRoomId;
  bot.path = path;
  bot.pathIndex = 0;
  bot.workingUntil = 0;
  bot.lastProgressX = startX;
  bot.lastProgressY = startY;
  bot.stuckCount = 0;
  return true;
}

/**
 * Computes global greedy nearest-unclaimed repair assignments across all living
 * crew bots so bots split up efficiently. When time runs low (urgent/critical),
 * recruits patrolling/mission bots and assigns backup helpers to finish repairs in time.
 */
/**
 * During active boarding/war, AI bots left behind on K-8 ('stay_behind' / 'caretaker')
 * switch into emergency damage-control mode: they may repair ANY broken station and weld
 * ANY hull breach (even when spare parts run out or radar hasn't scanned yet) so the ship
 * does not come back ruined.
 */
export const OXYGEN_EMERGENCY_THRESHOLD = 48;
export const OXYGEN_CRITICAL_THRESHOLD = 28;

/**
 * True when ship oxygen is dangerously low (approaching or already causing HP drain).
 * Used to prioritize root-cause survival (hull breaches + O2 generation) over carrying downed mates.
 */
export function isOxygenEmergency(
  hazards: Pick<ShipHazardState, 'oxygenLevel'> | null | undefined
): boolean {
  return (hazards?.oxygenLevel ?? 100) < OXYGEN_EMERGENCY_THRESHOLD;
}

export function isOxygenCritical(
  hazards: Pick<ShipHazardState, 'oxygenLevel'> | null | undefined
): boolean {
  return (hazards?.oxygenLevel ?? 100) < OXYGEN_CRITICAL_THRESHOLD;
}

/**
 * During an oxygen emergency, any crew bot may operate zen_oxygen / hydroponics
 * so the ship does not suffocate just because the dedicated specialist is busy or downed.
 */
export function canEmergencyOverrideOxygen(
  player: Pick<PlayerState, 'isBot'> | null | undefined,
  hazards: Pick<ShipHazardState, 'oxygenLevel'> | null | undefined,
  roomId?: RoomId | null
): boolean {
  return Boolean(
    player?.isBot &&
      isOxygenEmergency(hazards) &&
      (roomId === 'zen_oxygen' || roomId === 'hydroponics')
  );
}

/**
 * During an oxygen emergency with active hull breaches, any crew bot may seal leaks
 * (even if spareParts ran out) so the crew stops bleeding out from 0% O2.
 */
export function isOxygenBreachOverride(
  player: Pick<PlayerState, 'isBot'> | null | undefined,
  hazards: Pick<ShipHazardState, 'oxygenLevel' | 'hullBreaches'> | null | undefined
): boolean {
  return Boolean(
    player?.isBot &&
      isOxygenEmergency(hazards) &&
      (hazards?.hullBreaches?.length ?? 0) > 0
  );
}

export const ASTEROID_EMERGENCY_MS = 22_000;
export const SHIELD_LOW_HITS = 2;

export function isShieldBelowFull(
  hazards: Pick<ShipHazardState, 'shieldHitsLeft' | 'maxShieldLayers' | 'hitsPerLayer'> | null | undefined
): boolean {
  if (!hazards) return false;
  return hazards.shieldHitsLeft < hazards.maxShieldLayers * hazards.hitsPerLayer;
}

/**
 * True when incoming asteroids pose an imminent collision threat (arriving soon,
 * swarming with weak shields, or flying while shields are depleted).
 */
export function isAsteroidEmergency(
  hazards:
    | Pick<ShipHazardState, 'asteroids' | 'shieldHitsLeft' | 'maxShieldLayers' | 'hitsPerLayer'>
    | null
    | undefined,
  now = Date.now()
): boolean {
  if (!hazards || !hazards.asteroids || hazards.asteroids.length === 0) return false;
  const soonest = Math.min(...hazards.asteroids.map((a) => a.impactAt));
  if (soonest - now <= ASTEROID_EMERGENCY_MS) return true;
  if (hazards.shieldHitsLeft <= SHIELD_LOW_HITS) return true;
  return hazards.asteroids.length >= 2 && hazards.shieldHitsLeft < hazards.maxShieldLayers * hazards.hitsPerLayer;
}

/**
 * Allows any crew bot to step into shields, turret, helm (or upstream ore_refinery / armory /
 * asteroid_collector) when asteroids threaten Tàu K-8 or shields are critically low.
 */
export function canEmergencyOverrideDefense(
  player: Pick<PlayerState, 'isBot'> | null | undefined,
  hazards:
    | Pick<ShipHazardState, 'asteroids' | 'shieldHitsLeft' | 'maxShieldLayers' | 'hitsPerLayer'>
    | null
    | undefined,
  roomId: RoomId | null | undefined,
  now = Date.now()
): boolean {
  if (!player?.isBot || !hazards || !roomId) return false;
  const defenseEmergency = isAsteroidEmergency(hazards, now) || hazards.shieldHitsLeft <= SHIELD_LOW_HITS;
  if (!defenseEmergency) return false;
  return (
    roomId === 'shields' ||
    roomId === 'turret' ||
    roomId === 'helm' ||
    roomId === 'armory' ||
    roomId === 'ore_refinery' ||
    roomId === 'asteroid_collector'
  );
}

export function isWartimeCaretaker(
  player: Pick<PlayerState, 'isBot' | 'boardingRole' | 'squadRole'> | null | undefined,
  hazards: Pick<ShipHazardState, 'boarding'> | null | undefined
): boolean {
  return Boolean(
    player?.isBot &&
      hazards?.boarding?.active &&
      (player.boardingRole === 'stay_behind' || player.squadRole === 'caretaker')
  );
}

function buildRepairAssignments(
  brains: Map<string, BotBrainState>,
  players: Map<string, PlayerState>,
  repairs: RepairRoundState,
  roles: Map<string, PlayerRole> | undefined,
  now: number,
  sparePartsAvailable: number,
  boardingActive = false
): Map<string, string> {
  const assignments = new Map<string, string>(); // botId -> stationId
  if (repairs.status !== 'active') return assignments;
  if (sparePartsAvailable < 1 && !boardingActive) return assignments;
  const broken = repairs.tasks.filter((t) => !t.fixed);
  if (broken.length === 0) return assignments;

  const timeLeftMs = repairs.endsAt - now;
  const isUrgent = timeLeftMs <= REPAIR_URGENT_MS;
  const isCritical = timeLeftMs <= REPAIR_CRITICAL_MS;

  const stationClaimCounts = new Map<string, number>();
  const candidateBots: PlayerState[] = [];

  for (const bot of brains.values()) {
    const p = players.get(bot.id);
    if (!p || p.isDead) continue;
    if ((roles?.get(bot.id) ?? 'crew') === 'impostor') continue;
    const currentTaskSt =
      bot.goalKind === 'repair' && bot.targetId ? REPAIR_STATION_MAP.get(bot.targetId) : undefined;
    const isCaretakerEmergency =
      boardingActive && (p.boardingRole === 'stay_behind' || p.squadRole === 'caretaker');
    if (
      bot.goalKind === 'repair' &&
      bot.targetId &&
      broken.some((t) => t.stationId === bot.targetId) &&
      currentTaskSt &&
      (isCaretakerEmergency || (sparePartsAvailable >= 1 && canJobRepair(p.job, currentTaskSt.roomId).ok))
    ) {
      stationClaimCounts.set(bot.targetId, (stationClaimCounts.get(bot.targetId) ?? 0) + 1);
      assignments.set(bot.id, bot.targetId);
    } else if (
      bot.goalKind === 'idle' ||
      bot.goalKind === 'patrol' ||
      ((isUrgent || isCaretakerEmergency || p.squadRole === 'caretaker') && bot.goalKind === 'mission')
    ) {
      candidateBots.push(p);
    }
  }

  const maxPerStation = isCritical ? 2 : 1;
  const availableTasks = broken.filter((t) => (stationClaimCounts.get(t.stationId) ?? 0) < maxPerStation);
  if (availableTasks.length === 0 || candidateBots.length === 0) return assignments;

  // First pass: strictly assign ONLY bots whose job allows repairing that station
  const pairs: { botId: string; stationId: string; score: number }[] = [];
  for (const p of candidateBots) {
    const bot = brains.get(p.id);
    const jobMeta = getJobMeta(p.job);
    const isCaretakerEmergency =
      boardingActive && (p.boardingRole === 'stay_behind' || p.squadRole === 'caretaker');
    const specBonus = isCaretakerEmergency || p.squadRole === 'caretaker' ? 0.65 : bot?.specialty === 'repair' ? 0.82 : 1.0;
    for (const task of availableTasks) {
      const st = REPAIR_STATION_MAP.get(task.stationId);
      if (!st) continue;
      if (!isCaretakerEmergency && (sparePartsAvailable < 1 || !canJobRepair(p.job, st.roomId).ok)) continue;
      const homeBonus = jobMeta?.homeRoomId === st.roomId ? 0.72 : specBonus;
      pairs.push({
        botId: p.id,
        stationId: task.stationId,
        score: Math.hypot(st.x - p.x, st.y - p.y) * homeBonus,
      });
    }
  }
  pairs.sort((a, b) => a.score - b.score);

  const usedBots = new Set<string>();
  const passClaims = new Map<string, number>(stationClaimCounts);
  for (const pair of pairs) {
    if (usedBots.has(pair.botId)) continue;
    if ((passClaims.get(pair.stationId) ?? 0) >= 1) continue;
    usedBots.add(pair.botId);
    passClaims.set(pair.stationId, (passClaims.get(pair.stationId) ?? 0) + 1);
    assignments.set(pair.botId, pair.stationId);
  }

  // Second pass when critical (<=30s left): send backup helper bots to still-unfixed stations
  if (isCritical) {
    for (const pair of pairs) {
      if (usedBots.has(pair.botId)) continue;
      if ((passClaims.get(pair.stationId) ?? 0) >= maxPerStation) continue;
      usedBots.add(pair.botId);
      passClaims.set(pair.stationId, (passClaims.get(pair.stationId) ?? 0) + 1);
      assignments.set(pair.botId, pair.stationId);
    }
  }

  return assignments;
}

function pickImpostorGoal(
  bot: BotBrainState,
  self: PlayerState,
  players: Map<string, PlayerState>,
  repairs: RepairRoundState,
  social: BotSocialContext,
  now: number,
  rng: () => number
): void {
  const killReadyAt = social.killCooldowns.get(self.id) ?? 0;

  // If kill cooldown is ready or nearly ready, stalk an isolated living crewmate
  if (now >= killReadyAt - 3000) {
    const victims: { p: PlayerState; d: number }[] = [];
    for (const p of players.values()) {
      if (p.id === self.id || p.isDead) continue;
      if ((social.roles.get(p.id) ?? 'crew') === 'impostor') continue;
      victims.push({ p, d: Math.hypot(p.x - self.x, p.y - self.y) });
    }
    victims.sort((a, b) => a.d - b.d);
    if (victims.length > 0) {
      const target = victims[rng() < 0.7 || victims.length === 1 ? 0 : 1].p;
      if (setBotGoal(bot, self.x, self.y, 'hunt', target.id, target.roomId, target.x, target.y)) {
        bot.nextThinkAt = now + 2200;
        return;
      }
    }
  }

  // Blend in by pretending to fix a broken station (never completes it!)
  if (repairs.status === 'active' && rng() < 0.55) {
    const broken = repairs.tasks.filter((t) => !t.fixed);
    if (broken.length > 0) {
      const pick = broken[Math.floor(rng() * broken.length)];
      const st = REPAIR_STATION_MAP.get(pick.stationId);
      if (st && setBotGoal(bot, self.x, self.y, 'fake_repair', st.id, st.roomId, st.x, st.y)) {
        return;
      }
    }
  }

  // Patrol ship naturally
  const room = ROOMS[Math.floor(rng() * ROOMS.length)];
  if (room) {
    setBotGoal(bot, self.x, self.y, 'patrol', null, room.id, room.waypointX, room.waypointY);
  }
  bot.nextThinkAt = now + 2400;
}

function pickBestGoal(
  bot: BotBrainState,
  self: PlayerState,
  allBrains: Map<string, BotBrainState>,
  players: Map<string, PlayerState>,
  repairs: RepairRoundState,
  hazards: ShipHazardState,
  repairAssignments: Map<string, string>,
  social: BotSocialContext | undefined,
  now: number,
  rng: () => number,
  actions: BotAction[],
  canBotChat: () => boolean,
  markBotChat: () => void
): void {
  const isImpostor = (social?.roles.get(bot.id) ?? 'crew') === 'impostor';
  if (isImpostor && social) {
    pickImpostorGoal(bot, self, players, repairs, social, now, rng);
    return;
  }

  // 0. HIGHEST PRIORITY: Active emergency sabotage (technicians WITH spareParts, or any stay-behind caretaker during war!)
  const resources = getShipResources(hazards);
  const emergencyCaretaker = isWartimeCaretaker(self, hazards);
  if (social?.emergency?.active && (emergencyCaretaker || (resources.spareParts ?? 0) >= 1)) {
    const emSt = REPAIR_STATION_MAP.get(social.emergency.stationId);
    if (emSt && !social.closedRooms.has(emSt.roomId) && (emergencyCaretaker || canJobRepair(self.job, emSt.roomId).ok)) {
      if (setBotGoal(bot, self.x, self.y, 'repair', emSt.id, emSt.roomId, emSt.x, emSt.y)) {
        if (canBotChat() && rng() < 0.35) {
          markBotChat();
          actions.push({
            type: 'chat',
            botId: bot.id,
            text: BOT_EMERGENCY_CHAT[Math.floor(rng() * BOT_EMERGENCY_CHAT.length)],
          });
        }
        return;
      }
    }
  }

  const vitals = self.vitals ?? { hp: 100, hunger: 100, stamina: 100, antivirusCharges: 0 };

  const claimedMissions = new Set<string>();
  const claimedRoomCounts = new Map<RoomId, number>();
  const claimedNestCounts = new Map<string, number>();
  let totalCombatBots = 0;
  for (const other of allBrains.values()) {
    if (other.id === bot.id) continue;
    const otherP = players.get(other.id);
    if (!otherP || otherP.isDead) continue;
    if (other.goalKind === 'mission' && other.targetId) {
      claimedMissions.add(other.targetId);
      if (other.targetRoomId) {
        claimedRoomCounts.set(other.targetRoomId, (claimedRoomCounts.get(other.targetRoomId) ?? 0) + 1);
      }
    }
    if (other.goalKind === 'spray_nest' && other.targetId) {
      claimedNestCounts.set(other.targetId, (claimedNestCounts.get(other.targetId) ?? 0) + 1);
      totalCombatBots += 1;
    } else if (other.goalKind === 'spray_zombie') {
      totalCombatBots += 1;
    }
  }

  const getRoomBotCap = (roomId: RoomId, allowClaimed: boolean): number => {
    if (roomId === 'asteroid_collector' || roomId === 'supply_dock' || roomId === 'ore_refinery') {
      return allowClaimed ? MAX_BOTS_PER_GATHER_ROOM : 1;
    }
    return allowClaimed ? 2 : 1;
  };

  const canRunMission = (roomId: RoomId) => {
    const m = getMissionByRoom(roomId);
    if (!m) return null;
    // Bác sĩ AI không tự khám bệnh cho bản thân để tránh tiêu hao hết Bộ y tế; chỉ chữa trị bệnh nhân!
    if (self.job === 'doctor' && roomId === 'medbay') return null;
    if (!canJobDoMission(self.job, roomId).ok) return null;
    if (!checkMissionResourceCost(hazards, m.type, now).ok) return null;
    return m;
  };

  const tryGoalRoom = (roomId: RoomId, allowClaimed = true): boolean => {
    const m = canRunMission(roomId);
    if (!m) return false;
    const currentCount = claimedRoomCounts.get(roomId) ?? 0;
    if (currentCount >= getRoomBotCap(roomId, allowClaimed)) return false;
    if (!allowClaimed && claimedMissions.has(m.id)) return false;
    return setBotGoal(bot, self.x, self.y, 'mission', m.id, m.roomId, m.x, m.y);
  };

  /**
   * Resolves a desired mission room, routing upstream to ore_refinery,
   * supply_dock, hydroponics, or asteroid_collector while respecting per-room caps
   * so bots never dogpile onto asteroid collecting.
   */
  const tryMissionOrUpstream = (roomId: RoomId, allowClaimed = true): boolean => {
    if (tryGoalRoom(roomId, allowClaimed)) return true;
    const m = getMissionByRoom(roomId);
    if (!m) return false;
    switch (m.type) {
      case 'recharge_shield':
      case 'craft_antivirus':
      case 'reactor_boost':
      case 'turbine_tune':
        return tryGoalRoom('ore_refinery', allowClaimed) || tryGoalRoom('asteroid_collector', false);
      case 'cook':
        return tryGoalRoom('supply_dock', allowClaimed) || tryGoalRoom('hydroponics', allowClaimed);
      case 'heal':
      case 'sort_cargo':
        return tryGoalRoom('supply_dock', allowClaimed);
      case 'ammo_reload':
      case 'shoot_asteroids':
        return (
          tryGoalRoom('ore_refinery', allowClaimed) ||
          tryGoalRoom('supply_dock', allowClaimed) ||
          tryGoalRoom('asteroid_collector', false)
        );
      default:
        return false;
    }
  };

  const gameMode: GameMode = social?.gameMode ?? 'classic';
  const isZombieMode = gameMode === 'zombie';
  const isZombiePrep = isZombieMode && !hazards.outbreak?.started;
  const bestWeapon = getBestAntiZombieWeapon(self.inventory);
  const hasAntiZombieGear = Boolean(bestWeapon) || vitals.antivirusCharges > 0;

  // Helper: craft an item when ship resources allow and bot lacks it
  const tryCraftItem = (itemType: ItemType): boolean => {
    if (getActiveItemByType(self.inventory, itemType)) return false;
    if (!canCraftItem(hazards, self.inventory, itemType).ok) return false;
    actions.push({ type: 'craft_item', botId: bot.id, itemType });
    return true;
  };

  const o2Emergency = isOxygenEmergency(hazards);
  const o2Critical = isOxygenCritical(hazards);
  const hullBreachesEarly = hazards.hullBreaches ?? [];

  // 0.5 ROOT-CAUSE OXYGEN CRISIS: Before healing/sleeping/dogpiling into rescue, stop hull leaks and pump O₂!
  if (o2Emergency) {
    const claimedBreaches = new Set<string>();
    let claimedO2Count = 0;
    for (const other of allBrains.values()) {
      if (other.id === bot.id) continue;
      const otherP = players.get(other.id);
      if (!otherP || otherP.isDead || otherP.isDowned) continue;
      if (other.goalKind === 'weld_breach' && other.targetId) {
        claimedBreaches.add(other.targetId);
      } else if (
        other.goalKind === 'mission' &&
        (other.targetRoomId === 'zen_oxygen' || other.targetRoomId === 'hydroponics')
      ) {
        claimedO2Count++;
      }
    }

    // Seal active hull breaches first because open leaks drain O₂ faster than rooms can refill it
    const needBreachWelders = Math.min(hullBreachesEarly.length, o2Critical ? 2 : 1);
    if (
      hullBreachesEarly.length > 0 &&
      (canJobWeldBreach(self.job).ok || claimedBreaches.size < needBreachWelders) &&
      (emergencyCaretaker || isOxygenBreachOverride(self, hazards))
    ) {
      const targetBreach =
        hullBreachesEarly.find((b) => !claimedBreaches.has(b.id) && !social?.closedRooms.has(b.roomId)) ??
        (claimedBreaches.size < 2 ? hullBreachesEarly.find((b) => !social?.closedRooms.has(b.roomId)) : null);
      if (
        targetBreach &&
        setBotGoal(bot, self.x, self.y, 'weld_breach', targetBreach.id, targetBreach.roomId, targetBreach.x, targetBreach.y)
      ) {
        if (canBotChat() && rng() < 0.45) {
          markBotChat();
          actions.push({
            type: 'chat',
            botId: bot.id,
            text: `Ô xi còn ${Math.round(hazards.oxygenLevel)}% do thủng vỏ! Mình đi hàn vết nứt trước!`,
          });
        }
        return;
      }
    }

    // Dispatch enough crew directly to zen_oxygen / hydroponics (even overriding job lock during crisis)
    const maxO2Workers = o2Critical ? 3 : 2;
    if (claimedO2Count < maxO2Workers || self.job === 'botanist' || self.job === 'zen_keeper') {
      const o2Order: RoomId[] =
        self.job === 'botanist'
          ? ['hydroponics', 'zen_oxygen']
          : self.job === 'zen_keeper'
          ? ['zen_oxygen', 'hydroponics']
          : rng() < 0.65
          ? ['zen_oxygen', 'hydroponics']
          : ['hydroponics', 'zen_oxygen'];
      for (const o2RoomId of o2Order) {
        if (social?.closedRooms.has(o2RoomId)) continue;
        const m = getMissionByRoom(o2RoomId);
        if (!m) continue;
        const roomWorkers = claimedRoomCounts.get(o2RoomId) ?? 0;
        if (roomWorkers >= (o2Critical ? 2 : 1) && o2Order.some((alt) => alt !== o2RoomId && (claimedRoomCounts.get(alt) ?? 0) === 0 && !social?.closedRooms.has(alt))) {
          continue;
        }
        if (setBotGoal(bot, self.x, self.y, 'mission', m.id, m.roomId, m.x, m.y)) {
          if (canBotChat() && rng() < 0.45) {
            markBotChat();
            actions.push({
              type: 'chat',
              botId: bot.id,
              text: `Ô xi tụt còn ${Math.round(hazards.oxygenLevel)}% (lý do đồng đội cạn máu)! Mình đi nạp O₂ ngay!`,
            });
          }
          return;
        }
      }
    }
  }

  // 0.6 INCOMING ASTEROID & SHIELD DEFENSE: Charge shields, fire turrets, and dodge at helm — even overriding job locks!
  const asteroidEmergency = isAsteroidEmergency(hazards, now);
  const maxShieldHitsEarly = hazards.maxShieldLayers * hazards.hitsPerLayer;
  const shieldsLowEarly = hazards.shieldHitsLeft <= SHIELD_LOW_HITS;
  if (asteroidEmergency || (shieldsLowEarly && hazards.asteroids.length > 0)) {
    const shieldWorkers = claimedRoomCounts.get('shields') ?? 0;
    const turretWorkers = claimedRoomCounts.get('turret') ?? 0;
    const helmWorkers = claimedRoomCounts.get('helm') ?? 0;
    const armoryWorkers = claimedRoomCounts.get('armory') ?? 0;
    const refineryWorkers = claimedRoomCounts.get('ore_refinery') ?? 0;
    const tryDefenseRoom = (roomId: RoomId): boolean => {
      if (social?.closedRooms.has(roomId)) return false;
      const m = getMissionByRoom(roomId);
      if (!m) return false;
      if (!checkMissionResourceCost(hazards, m.type, now).ok) return false;
      return setBotGoal(bot, self.x, self.y, 'mission', m.id, m.roomId, m.x, m.y);
    };

    const sayDefense = (text: string) => {
      if (canBotChat() && rng() < 0.42) {
        markBotChat();
        actions.push({ type: 'chat', botId: bot.id, text });
      }
    };

    // Priority A: If shields are missing hits, assign up to 2 bots to recharge shields (or refine crystals first!)
    if (hazards.shieldHitsLeft < maxShieldHitsEarly && shieldWorkers < (shieldsLowEarly ? 2 : 1)) {
      if (resources.crystals >= 1 && tryDefenseRoom('shields')) {
        sayDefense(`Khiên chỉ còn ${hazards.shieldHitsLeft}/${maxShieldHitsEarly}! Mình chạy vào nạp khiên ngay!`);
        return;
      }
      if (resources.crystals < 1 && refineryWorkers < 1 && resources.rawOre >= 1 && tryDefenseRoom('ore_refinery')) {
        sayDefense('Hết Tinh thể nạp khiên rồi! Mình đi luyện quặng tạo Tinh thể!');
        return;
      }
      if (resources.crystals < 1 && resources.rawOre < 1 && (claimedRoomCounts.get('asteroid_collector') ?? 0) < 1 && tryDefenseRoom('asteroid_collector')) {
        return;
      }
    }

    // Priority B: Shoot down incoming asteroids from turret (or restock ammo at armory!)
    if (hazards.asteroids.length > 0) {
      if (hazards.ammoCount > 0 && turretWorkers < (hazards.asteroids.length >= 2 ? 2 : 1)) {
        if (tryDefenseRoom('turret')) {
          sayDefense(`Có ${hazards.asteroids.length} thiên thạch đang lao tới! Mình lên ụ pháo bắn hạ!`);
          return;
        }
      } else if (hazards.ammoCount <= 0 && armoryWorkers < 1) {
        if (tryDefenseRoom('armory')) {
          sayDefense('Hết đạn pháo rồi! Mình vào Phòng Vũ khí nạp đạn ngay!');
          return;
        }
      }

      // Priority C: Always keep a pilot dodging asteroids at the helm — even when shields are FULL!
      if (helmWorkers < 1 && tryDefenseRoom('helm')) {
        sayDefense('Mình vào Buồng lái né thiên thạch bảo vệ vỏ tàu!');
        return;
      }
    }
  }

  // 1. Personal survival priorities (use inventory consumables, WC, canteen, rest!)
  if (getBladderValue(vitals) <= BLADDER_URGENT_THRESHOLD + 8 && !social?.closedRooms.has('restroom')) {
    const wcRoom = getRoomById('restroom');
    if (wcRoom && setBotGoal(bot, self.x, self.y, 'restroom', null, 'restroom', wcRoom.waypointX, wcRoom.waypointY)) {
      return;
    }
  }
  const healThreshold = isZombieMode ? 65 : 45;
  // Don't waste medkits / loop medbay when low O2 is actively draining HP — only use injector if critically low!
  if (vitals.hp < (isZombieMode ? 70 : 55)) {
    const med = getActiveItemByType(self.inventory, 'med_injector');
    if (med && (!o2Emergency || vitals.hp < 35)) {
      actions.push({ type: 'use_item', botId: bot.id, itemId: med.id });
    } else if (!o2Emergency && vitals.hp < healThreshold && self.job !== 'doctor') {
      if (tryCraftItem('med_injector')) return;
      if (tryMissionOrUpstream('medbay')) return;
    }
  }
  if (vitals.hunger < 42) {
    const rat = getActiveItemByType(self.inventory, 'ration_pack');
    if (rat) {
      actions.push({ type: 'use_item', botId: bot.id, itemId: rat.id });
    } else if (vitals.hunger < 38) {
      if (self.job === 'chef') {
        if (tryGoalRoom('dining')) return;
      } else {
        const botCredits = self.credits ?? INITIAL_CREDITS;
        const canAffordCookedFood = CANTEEN_MENU.some(
          (item) => (item.mealCost ?? 0) > 0 && item.hunger >= 18 && canBuyCanteenItem(botCredits, item.id, resources).ok
        );
        const diningRoom = getRoomById('dining');
        if (
          canAffordCookedFood &&
          diningRoom &&
          !social?.closedRooms.has('dining') &&
          setBotGoal(bot, self.x, self.y, 'buy_food', null, 'dining', diningRoom.waypointX, diningRoom.waypointY)
        ) {
          return;
        }
      }
      if (tryGoalRoom('hydroponics')) return;
    }
  }
  if (vitals.stamina < 26) {
    const restRoom: RoomId = rng() < 0.55 ? 'dorm' : 'lounge';
    if (tryGoalRoom(restRoom)) return;
  }

  // 1.05 Self-sustaining supply-chain priority: keep cookedMeals, rations, medkits, and spareParts stocked!
  if (self.job === 'chef' && (resources.cookedMeals ?? 0) < 4 && resources.rations >= 1) {
    if (tryGoalRoom('dining', true)) return;
  }
  if (self.job === 'botanist' && resources.rations < 3) {
    if (tryGoalRoom('hydroponics', true)) return;
  }
  if (
    self.job === 'logistics_officer' &&
    now >= (hazards.supplyShipReadyAt ?? 0) &&
    (resources.supplyCrates < 2 || resources.rations < 2 || resources.medkits < 2)
  ) {
    if (tryGoalRoom('supply_dock', true)) return;
  }
  if (
    self.job === 'quartermaster' &&
    resources.supplyCrates >= 1 &&
    (resources.rations < 2 || resources.medkits < 2 || (resources.spareParts ?? 0) < 2)
  ) {
    if (tryGoalRoom('cargo_bay', true)) return;
  }
  if (
    self.job === 'refinery_worker' &&
    resources.rawOre >= 1 &&
    ((resources.spareParts ?? 0) < 2 || resources.crystals < 2 || resources.engineOil < 2 || hazards.ammoCount < 6)
  ) {
    if (tryGoalRoom('ore_refinery', true)) return;
  }
  if (self.job === 'robotics_engineer' && ((resources.spareParts ?? 0) < 3 || resources.supplyCrates < 1)) {
    if (tryGoalRoom('robotics_bay', true)) return;
  }
  if (self.job === 'miner' && resources.rawOre < 2) {
    if (tryGoalRoom('asteroid_collector', true)) return;
  }

  // 1.1 URGENT: Weld hull breaches (technicians WITH spareParts, or any stay-behind caretaker during war!)
  const hullBreaches = hazards.hullBreaches ?? [];
  if (
    hullBreaches.length > 0 &&
    (emergencyCaretaker || (canJobWeldBreach(self.job).ok && (resources.spareParts ?? 0) >= 1))
  ) {
    const claimedBreaches = new Set<string>();
    for (const other of allBrains.values()) {
      if (other.id !== bot.id && other.goalKind === 'weld_breach' && other.targetId) {
        claimedBreaches.add(other.targetId);
      }
    }
    const targetBreach =
      hullBreaches.find((b) => !claimedBreaches.has(b.id) && !social?.closedRooms.has(b.roomId)) ??
      (claimedBreaches.size < 2 ? hullBreaches[0] : null);
    if (
      targetBreach &&
      setBotGoal(bot, self.x, self.y, 'weld_breach', targetBreach.id, targetBreach.roomId, targetBreach.x, targetBreach.y)
    ) {
      return;
    }
  }

  // 1.15 When mapScanRequired is active, send a bot to map_room to reveal round faults!
  const needsMapScan =
    Boolean(hazards.mapScanRequired) &&
    repairs.status === 'active' &&
    hazards.faultsRevealedRound !== repairs.roundNumber;
  if (needsMapScan && !social?.closedRooms.has('map_room') && self.job === 'radar_scanner') {
    const alreadyScanning = Array.from(allBrains.values()).some(
      (b) => b.id !== bot.id && b.goalKind === 'scan_map'
    );
    const mapRoom = getRoomById('map_room');
    if (!alreadyScanning && mapRoom) {
      if (setBotGoal(bot, self.x, self.y, 'scan_map', null, 'map_room', mapRoom.waypointX, mapRoom.waypointY)) {
        return;
      }
    }
  }

  // 1.2 Ship repair priority! Always repair broken stations before gathering/zombie prep,
  // especially when repair countdown is running low so the ship never fails by neglect.
  const repairTimeLeftMs = repairs.status === 'active' ? repairs.endsAt - now : Infinity;
  const assignedStationId = repairAssignments.get(bot.id);
  const assignRepair = (): boolean => {
    if (!assignedStationId || repairs.status !== 'active') return false;
    if (needsMapScan && !emergencyCaretaker) return false; // Wait until radar scan UNLESS emergency wartime repair
    const st = REPAIR_STATION_MAP.get(assignedStationId);
    if (!st || social?.closedRooms.has(st.roomId)) return false;
    if (!emergencyCaretaker && !canJobRepair(self.job, st.roomId).ok) return false;
    if (setBotGoal(bot, self.x, self.y, 'repair', st.id, st.roomId, st.x, st.y)) {
      if (canBotChat() && rng() < 0.2) {
        const roomName = getRoomById(st.roomId)?.shortName ?? 'trạm';
        const prefix = BOT_REPAIR_CHAT[Math.floor(rng() * BOT_REPAIR_CHAT.length)];
        markBotChat();
        actions.push({ type: 'chat', botId: bot.id, text: `${prefix} ${roomName} nhé.` });
      }
      return true;
    }
    return false;
  };
  if (
    assignedStationId &&
    (emergencyCaretaker || self.squadRole === 'caretaker' || repairTimeLeftMs <= REPAIR_URGENT_MS || !isZombieMode || isZombiePrep || bot.specialty === 'repair')
  ) {
    if (assignRepair()) return;
  }

  // 1.3 Mandatory 6h/day sleep shift (paused for stay-behind caretakers during active war!)
  const dayHour = hazards.dayClock?.hour ?? 7;
  const sleptToday = getSleepHoursToday(vitals);
  const sleepDebt = getSleepDebtHours(vitals);
  if (
    !emergencyCaretaker &&
    sleptToday < MIN_SLEEP_HOURS_PER_DAY &&
    (isBotSleepShift(bot.id, dayHour) || sleepDebt >= 1) &&
    !social?.emergency?.active &&
    repairTimeLeftMs > REPAIR_CRITICAL_MS
  ) {
    const hash = bot.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const preferredSleepRoom: RoomId = hash % 2 === 0 ? 'dorm' : 'sleep_bay';
    const altSleepRoom: RoomId = preferredSleepRoom === 'dorm' ? 'sleep_bay' : 'dorm';
    const chosenRoom = !social?.closedRooms.has(preferredSleepRoom)
      ? preferredSleepRoom
      : !social?.closedRooms.has(altSleepRoom)
      ? altSleepRoom
      : null;
    if (chosenRoom) {
      const rm = getRoomById(chosenRoom);
      if (rm) {
        const offsetX = ((hash % 5) - 2) * 34;
        const offsetY = (((hash >> 2) % 3) - 1) * 28;
        if (setBotGoal(bot, self.x, self.y, 'sleep', null, chosenRoom, rm.waypointX + offsetX, rm.waypointY + offsetY)) {
          return;
        }
      }
    }
  }

  // 1.5 Zombie Mode 3-minute preparation phase: craft gear carefully without hoarding every ship crystal/ammo!
  if (isZombiePrep) {
    const canTakeLaser =
      bot.specialty === 'defense' || (resources.crystals >= 5 && hazards.ammoCount >= 10);
    if (canTakeLaser && !getActiveItemByType(self.inventory, 'laser_rifle') && tryCraftItem('laser_rifle')) {
      bot.nextThinkAt = now + 1100;
      return;
    }
    if (!hasAntiZombieGear && tryCraftItem('plasma_sprayer')) {
      bot.nextThinkAt = now + 1100;
      return;
    }
    if (
      (bot.specialty === 'defense' || resources.crystals >= 5) &&
      !getActiveItemByType(self.inventory, 'nano_shield') &&
      tryCraftItem('nano_shield')
    ) {
      bot.nextThinkAt = now + 1100;
      return;
    }
    if (self.job !== 'doctor' && !getActiveItemByType(self.inventory, 'med_injector') && tryCraftItem('med_injector')) {
      bot.nextThinkAt = now + 1100;
      return;
    }
    if (hazards.shieldHitsLeft < hazards.maxShieldLayers * hazards.hitsPerLayer) {
      if (tryGoalRoom('shields', false)) return;
    }
    const myHomeRoom = getJobMeta(self.job)?.homeRoomId;
    if (myHomeRoom && tryGoalRoom(myHomeRoom, false)) return;
    const basePrepRooms: RoomId[] =
      bot.specialty === 'defense'
        ? ['armory', 'shields', 'ore_refinery', 'turret', 'helm', 'asteroid_collector']
        : bot.specialty === 'medical'
        ? ['bio_lab', 'supply_dock', 'hydroponics', 'zen_oxygen', 'ore_refinery']
        : bot.specialty === 'support'
        ? ['supply_dock', 'cargo_bay', 'comms', 'map_room', 'dining', 'hydroponics']
        : ['main_engine', 'electrical', 'ore_refinery', 'aux_engine_1', 'gym', 'dorm', 'asteroid_collector'];
    // Rotate starting index per bot so everyone fans out instead of marching to the same first room
    const rot = Math.floor(rng() * basePrepRooms.length);
    for (let i = 0; i < basePrepRooms.length; i++) {
      const rid = basePrepRooms[(rot + i) % basePrepRooms.length];
      if (tryGoalRoom(rid, false)) return;
    }
  }

  // 2. Active viral outbreak / Zombie Mode response (prioritize highest-level nests!)
  if (hazards.outbreak?.active) {
    const unrevealed = hazards.outbreak.nests.some((n) => !n.revealed);
    const revealedNests = hazards.outbreak.nests
      .filter((n) => n.revealed)
      .slice()
      .sort((a, b) => (b.level ?? 1) - (a.level ?? 1) || Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y));

    const canJoinCombat = !isZombieMode || totalCombatBots < Math.max(6, Math.ceil(players.size * 0.5));
    if (!hasAntiZombieGear) {
      if (canJoinCombat && (tryCraftItem('plasma_sprayer') || (bot.specialty === 'defense' && tryCraftItem('laser_rifle')))) {
        bot.nextThinkAt = now + 800;
        return;
      }
      if (bot.specialty === 'medical' || (!isZombieMode && rng() < 0.65)) {
        if (tryMissionOrUpstream('bio_lab')) {
          if (canBotChat() && rng() < 0.3) {
            markBotChat();
            actions.push({ type: 'chat', botId: bot.id, text: BOT_OUTBREAK_CHAT[1] });
          }
          return;
        }
      }
    } else if (
      isZombieMode &&
      canJoinCombat &&
      bot.specialty === 'defense' &&
      !getActiveItemByType(self.inventory, 'laser_rifle') &&
      tryCraftItem('laser_rifle')
    ) {
      bot.nextThinkAt = now + 800;
      return;
    }

    const nearbyUnrevealedNests = hazards.outbreak.nests
      .filter((n) => !n.revealed && (n.roomId === self.roomId || Math.hypot(n.x - self.x, n.y - self.y) <= 520))
      .sort((a, b) => (b.level ?? 1) - (a.level ?? 1) || Math.hypot(a.x - self.x, a.y - self.y) - Math.hypot(b.x - self.x, b.y - self.y));
    const assaultableNests = revealedNests.length > 0 ? revealedNests : nearbyUnrevealedNests;

    if (assaultableNests.length > 0 && hasAntiZombieGear && canJoinCombat) {
      const maxPerNest = isZombieMode ? 3 : 4;
      const targetNest =
        assaultableNests.find((n) => (claimedNestCounts.get(n.id) ?? 0) < maxPerNest) ??
        assaultableNests[0];
      if (
        targetNest &&
        setBotGoal(
          bot,
          self.x,
          self.y,
          'spray_nest',
          targetNest.id,
          targetNest.roomId,
          targetNest.x,
          targetNest.y
        )
      ) {
        if (canBotChat() && rng() < 0.35) {
          markBotChat();
          const rn = getRoomById(targetNest.roomId)?.shortName ?? targetNest.roomId;
          actions.push({
            type: 'chat',
            botId: bot.id,
            text: `Tập trung tấn công ổ zombie Lv.${targetNest.level ?? 1} tại ${rn}!`,
          });
        }
        return;
      }
    }

    if (unrevealed) {
      const scanRooms: RoomId[] = ['map_room', 'comms', 'bio_lab'];
      const scanMis = scanRooms
        .map((r) => canRunMission(r))
        .find((m) => m && !claimedMissions.has(m.id));
      if (
        scanMis &&
        setBotGoal(bot, self.x, self.y, 'mission', scanMis.id, scanMis.roomId, scanMis.x, scanMis.y)
      ) {
        if (canBotChat() && rng() < 0.25) {
          markBotChat();
          actions.push({ type: 'chat', botId: bot.id, text: BOT_OUTBREAK_CHAT[0] });
        }
        return;
      }
    }

    if (hazards.outbreak.zombies.length > 0 && hasAntiZombieGear && canJoinCombat) {
      const aggroRadius = isZombieMode ? 780 : Infinity;
      let nearest = null as (typeof hazards.outbreak.zombies)[number] | null;
      let bestD = aggroRadius;
      for (const z of hazards.outbreak.zombies) {
        const d = Math.hypot(z.x - self.x, z.y - self.y);
        if (d < bestD) {
          bestD = d;
          nearest = z;
        }
      }
      if (nearest && setBotGoal(bot, self.x, self.y, 'spray_zombie', nearest.id, nearest.roomId, nearest.x, nearest.y)) {
        return;
      }
    }
  }

  // Opportunistic gear crafting in classic/survival modes when resources are plentiful
  if (
    !isZombieMode &&
    ALL_ITEM_TYPES.length > 0 &&
    resources.crystals >= 1 &&
    resources.engineOil >= 1 &&
    resources.rawOre >= 3 &&
    rng() < 0.12
  ) {
    if (!getActiveItemByType(self.inventory, 'nano_shield') && tryCraftItem('nano_shield')) return;
    if (bot.specialty === 'repair' && !getActiveItemByType(self.inventory, 'repair_wrench') && tryCraftItem('repair_wrench')) return;
    if (bot.specialty === 'defense' && !getActiveItemByType(self.inventory, 'mining_drill') && tryCraftItem('mining_drill')) return;
  }

  // 2.8 Urgent ship power / engine oil recovery during blackout or low battery
  const powerLevel = hazards.powerLevel ?? 100;
  if (hazards.powerOutage || powerLevel < 35) {
    // Prioritize crafting a flashlight during blackout so the bot lights the way
    if (hazards.powerOutage && !getActiveItemByType(self.inventory, 'flashlight') && tryCraftItem('flashlight')) {
      bot.nextThinkAt = now + 600;
      return;
    }
    if (resources.engineOil >= 1) {
      if (tryGoalRoom('main_engine', false) || tryGoalRoom('electrical', false)) return;
    } else if (tryGoalRoom('ore_refinery', true) || tryGoalRoom('asteroid_collector', true)) {
      return;
    }
  }

  // 2.9 React to recent player map pings ('zombie', 'need_oil', 'help')
  const activePings = (hazards.pings ?? []).filter((p) => p.expiresAt > now);
  if (activePings.length > 0 && rng() < 0.45) {
    const ping = activePings[activePings.length - 1];
    if (ping.kind === 'need_oil') {
      if (resources.rawOre >= 1 && tryGoalRoom('ore_refinery', false)) return;
      if (tryGoalRoom('asteroid_collector', false)) return;
    } else if ((ping.kind === 'help' || ping.kind === 'zombie') && !social?.closedRooms.has(ping.roomId)) {
      if (setBotGoal(bot, self.x, self.y, 'patrol', null, ping.roomId, ping.x, ping.y)) {
        bot.nextThinkAt = now + 1800;
        return;
      }
    }
  }

  // 3. Urgent oxygen refill
  if (hazards.oxygenLevel < 52) {
    const o2Room: RoomId = rng() < 0.7 ? 'zen_oxygen' : 'hydroponics';
    if (tryGoalRoom(o2Room, false)) return;
  }

  // 4. Proactive shield & turret/helm defense (even before an asteroid enters emergency range!)
  const maxShieldHits = hazards.maxShieldLayers * hazards.hitsPerLayer;
  if (hazards.shieldHitsLeft < maxShieldHits && (bot.specialty === 'defense' || (claimedRoomCounts.get('shields') ?? 0) === 0 || hazards.shieldHitsLeft <= SHIELD_LOW_HITS)) {
    if (resources.crystals >= 1) {
      if (tryGoalRoom('shields', false)) return;
    } else if (tryGoalRoom('ore_refinery', false) || tryGoalRoom('asteroid_collector', false)) {
      return;
    }
  }
  if (hazards.asteroids.length > 0 && (bot.specialty === 'defense' || rng() < 0.72)) {
    if (hazards.ammoCount > 0 && (claimedRoomCounts.get('turret') ?? 0) < 1) {
      if (tryGoalRoom('turret', false)) return;
    }
    if ((claimedRoomCounts.get('helm') ?? 0) < 1) {
      if (tryGoalRoom('helm', false)) return;
    }
    if (hazards.shieldHitsLeft < maxShieldHits) {
      if (tryMissionOrUpstream('shields', false)) return;
    }
  }
  // Keep turret ammo stocked proactively so bots can always shoot asteroids
  if (hazards.ammoCount < 6 && (bot.specialty === 'defense' || rng() < 0.5)) {
    if (tryGoalRoom('armory', false) || tryGoalRoom('ore_refinery', false)) return;
  }

  // 5. Fallback repair assignment (in case an outbreak paused it earlier)
  if (assignRepair()) return;

  // 5.5 Supply chain bootstrap: capped to 1-2 bots per room so crew stays balanced
  if (now >= (hazards.supplyShipReadyAt ?? 0) && (resources.supplyCrates < 2 || resources.rations < 2 || resources.medkits < 2)) {
    if (tryGoalRoom('supply_dock', false)) return;
  }
  if (resources.rawOre >= 1 && (resources.crystals < 2 || resources.engineOil < 2 || hazards.ammoCount < 6)) {
    if (tryGoalRoom('ore_refinery', false)) return;
  }
  if (resources.rawOre < 2 && (resources.crystals < 2 || resources.engineOil < 2 || hazards.ammoCount < 6)) {
    if (tryGoalRoom('asteroid_collector', false)) return;
  }

  // 6. Specialty-driven ship maintenance with randomized rotation so bots spread across all 31 rooms
  const maintenanceQueue: RoomId[] = [];
  if (hazards.shieldHitsLeft < hazards.maxShieldLayers * hazards.hitsPerLayer) {
    maintenanceQueue.push('shields');
  }
  if (hazards.oxygenLevel < 85) maintenanceQueue.push('zen_oxygen', 'hydroponics', 'water_plant');
  if (resources.rawOre >= 1 && (resources.crystals < 3 || resources.engineOil < 3)) {
    maintenanceQueue.push('ore_refinery');
  }
  if (now >= (hazards.supplyShipReadyAt ?? 0)) maintenanceQueue.push('supply_dock');
  if (resources.rawOre < 2) maintenanceQueue.push('asteroid_collector', 'shuttle_bay');
  if (hazards.ammoCount < 18) maintenanceQueue.push('armory');
  if (vitals.antivirusCharges < 2) maintenanceQueue.push('bio_lab');

  const specialtyRooms: RoomId[] =
    bot.specialty === 'support'
      ? ['supply_dock', 'cargo_bay', 'map_room', 'comms', 'dining', 'lounge', 'navigation_archive', 'observatory', 'shuttle_bay', 'career_hall']
      : bot.specialty === 'medical'
      ? ['bio_lab', 'hydroponics', 'zen_oxygen', 'dining', 'water_plant', 'sleep_bay', 'career_hall']
      : bot.specialty === 'defense'
      ? ['shields', 'turret', 'armory', 'helm', 'ore_refinery', 'asteroid_collector', 'shuttle_bay', 'observatory']
      : ['main_engine', 'electrical', 'aux_engine_1', 'aux_engine_2', 'aux_engine_3', 'ore_refinery', 'gym', 'dorm', 'robotics_bay', 'sleep_bay', 'water_plant'];

  const specRot = Math.floor(rng() * specialtyRooms.length);
  for (let i = 0; i < specialtyRooms.length; i++) {
    maintenanceQueue.push(specialtyRooms[(specRot + i) % specialtyRooms.length]);
  }

  const myHomeRoom = getJobMeta(self.job)?.homeRoomId;
  if (myHomeRoom) maintenanceQueue.unshift(myHomeRoom);

  for (const rid of maintenanceQueue) {
    if (tryMissionOrUpstream(rid, false)) return;
  }

  // 7. Buddy-pairing during blackout or active outbreak; otherwise stay near own room or lounge
  if ((hazards.powerOutage || hazards.outbreak?.active) && rng() < 0.72) {
    const buddy = Array.from(players.values()).find(
      (p) => p.id !== self.id && !p.isDead && p.roomId && !social?.closedRooms.has(p.roomId)
    );
    if (buddy && buddy.roomId) {
      setBotGoal(bot, self.x, self.y, 'patrol', buddy.id, buddy.roomId, buddy.x, buddy.y);
      bot.nextThinkAt = now + 2200;
      return;
    }
  }
  const idleTargetRoom =
    myHomeRoom && !social?.closedRooms.has(myHomeRoom) && rng() < 0.65
      ? getRoomById(myHomeRoom)
      : ROOMS[Math.floor(rng() * ROOMS.length)];
  if (idleTargetRoom) {
    setBotGoal(bot, self.x, self.y, 'patrol', null, idleTargetRoom.id, idleTargetRoom.waypointX, idleTargetRoom.waypointY);
  }
  bot.nextThinkAt = now + 2000;
}

/**
 * Casts AI votes during an active meeting. Living impostors never vote fellow
 * impostors; crewmates never vote themselves.
 */
export function tickBotMeetingVotes(
  brains: Map<string, BotBrainState>,
  players: Map<string, PlayerState>,
  meeting: MeetingState,
  roles: Map<string, PlayerRole>,
  now: number,
  rng: () => number = Math.random
): BotAction[] {
  const actions: BotAction[] = [];
  const elapsedMs = now - meeting.startedAt;
  if (elapsedMs < 3500) return actions;

  const living = [...players.values()].filter((p) => !p.isDead);
  if (living.length < 2) return actions;

  for (const bot of brains.values()) {
    const self = players.get(bot.id);
    if (!self || self.isDead) continue;
    if (meeting.votes[bot.id]) continue;

    // Stagger votes realistically across 3.5s..15s
    const voteProgress = elapsedMs / 15000;
    if (rng() > Math.min(0.45, 0.08 + voteProgress * 0.35)) continue;

    const myRole = roles.get(bot.id) ?? 'crew';
    let candidates = living.filter((p) => p.id !== bot.id);
    if (myRole === 'impostor') {
      const nonImpostors = candidates.filter((p) => (roles.get(p.id) ?? 'crew') !== 'impostor');
      if (nonImpostors.length > 0) candidates = nonImpostors;
    }
    if (candidates.length === 0) continue;

    const chosen = candidates[Math.floor(rng() * candidates.length)];
    actions.push({ type: 'cast_vote', botId: bot.id, targetId: chosen.id });

    // Occasional short meeting discussion message
    if (now - bot.lastChatAt >= 20000 && rng() < 0.16) {
      bot.lastChatAt = now;
      actions.push({
        type: 'chat',
        botId: bot.id,
        text: BOT_MEETING_CREW_CHAT[Math.floor(rng() * BOT_MEETING_CREW_CHAT.length)],
      });
    }
  }
  return actions;
}

/**
 * Advances all AI crewmates & AI impostors in a room by `dtSec` seconds, returning
 * authoritative actions (move, emote, chat, repair_complete, mission_complete,
 * spray_antivirus, impostor_kill, toggle_door, trigger_emergency, report_body, cast_vote).
 */
export function tickCrewBots(
  brains: Map<string, BotBrainState>,
  players: Map<string, PlayerState>,
  repairs: RepairRoundState,
  hazards: ShipHazardState,
  now: number,
  dtSec: number,
  rng: () => number = Math.random,
  social?: BotSocialContext
): BotAction[] {
  const actions: BotAction[] = [];

  if (social?.matchEnded) return actions;

  // During a meeting, nobody walks or kills — bots only discuss and vote!
  if (social?.meeting?.active) {
    return tickBotMeetingVotes(brains, players, social.meeting, social.roles, now, rng);
  }

  const clampedDt = Math.max(0.05, Math.min(0.4, dtSec));
  const shipResources = getShipResources(hazards);
  const repairAssignments = buildRepairAssignments(
    brains,
    players,
    repairs,
    social?.roles,
    now,
    shipResources.spareParts ?? 0,
    Boolean(hazards.boarding?.active)
  );
  const repairTimeLeftMs = repairs.status === 'active' ? repairs.endsAt - now : Infinity;
  const repairUrgent = repairTimeLeftMs <= REPAIR_URGENT_MS;
  const repairCritical = repairTimeLeftMs <= REPAIR_CRITICAL_MS;

  let mostRecentRoomBotChat = 0;
  for (const b of brains.values()) {
    if (b.lastChatAt > mostRecentRoomBotChat) mostRecentRoomBotChat = b.lastChatAt;
  }
  const canBotChat = () => now - mostRecentRoomBotChat >= 28000;
  const markBotChat = (bot: BotBrainState) => {
    bot.lastChatAt = now;
    mostRecentRoomBotChat = now;
  };

  for (const bot of brains.values()) {
    const self = players.get(bot.id);
    if (!self || self.isDead || self.isDowned || self.shipId === 'enemy') continue;

    const myRole = social?.roles.get(bot.id) ?? 'crew';

    // --- IMPOSTOR AI ACTIONS ---
    if (myRole === 'impostor' && social) {
      const killReadyAt = social.killCooldowns.get(bot.id) ?? 0;
      if (now >= killReadyAt) {
        // Look for an isolated living crewmate in kill range
        let bestTarget: PlayerState | null = null;
        let bestDist = Infinity;
        for (const p of players.values()) {
          if (p.id === self.id || p.isDead) continue;
          if ((social.roles.get(p.id) ?? 'crew') === 'impostor') continue;
          const d = Math.hypot(p.x - self.x, p.y - self.y);
          if (d <= KILL_RANGE - 8 && d < bestDist) {
            bestDist = d;
            bestTarget = p;
          }
        }
        if (bestTarget) {
          let nearbyWitnesses = 0;
          for (const w of players.values()) {
            if (w.id === self.id || w.id === bestTarget.id || w.isDead) continue;
            if ((social.roles.get(w.id) ?? 'crew') === 'impostor') continue;
            if (Math.hypot(w.x - self.x, w.y - self.y) < 360) nearbyWitnesses++;
          }
          if (nearbyWitnesses === 0 || (nearbyWitnesses === 1 && rng() < 0.08)) {
            actions.push({ type: 'impostor_kill', botId: bot.id, targetId: bestTarget.id });
            bot.goalKind = 'idle';
            bot.path = [];
            bot.nextThinkAt = now + 500;
            // Often close the current room's door briefly to cover escape!
            if (self.roomId && rng() < 0.6) {
              const lock = social.doorLocks[self.roomId];
              if (!lock || now >= lock.cooldownUntil) {
                actions.push({ type: 'toggle_door', botId: bot.id, roomId: self.roomId, closed: true });
              }
            }
            // If standing near a vent after a kill, immediately slip through the vent to flee
            const lastVent = social.lastVentAt?.get(bot.id) ?? 0;
            if (now - lastVent >= VENT_COOLDOWN_MS) {
              const nearVent = findNearestVent(self.x, self.y, VENT_INTERACT_RANGE);
              if (nearVent && rng() < 0.75) {
                const targets = getConnectedVents(nearVent.id);
                const openTargets = targets.filter((t) => !social.closedRooms.has(t.roomId));
                const pool = openTargets.length > 0 ? openTargets : targets;
                if (pool.length > 0) {
                  const dest = pool[Math.floor(rng() * pool.length)];
                  actions.push({
                    type: 'vent_travel',
                    botId: bot.id,
                    fromVentId: nearVent.id,
                    toVentId: dest.id,
                  });
                }
              }
            }
            continue;
          }
        }
      }

      // If trapped inside a locked room, navigate to the room's vent and escape!
      const lastVentAt = social.lastVentAt?.get(bot.id) ?? 0;
      if (self.roomId && social.closedRooms.has(self.roomId) && now - lastVentAt >= VENT_COOLDOWN_MS) {
        const roomVent = getVentByRoom(self.roomId);
        if (roomVent) {
          const distToVent = Math.hypot(self.x - roomVent.x, self.y - roomVent.y);
          if (distToVent <= VENT_INTERACT_RANGE) {
            const targets = getConnectedVents(roomVent.id);
            const openTargets = targets.filter((t) => !social.closedRooms.has(t.roomId));
            const pool = openTargets.length > 0 ? openTargets : targets;
            if (pool.length > 0) {
              const dest = pool[Math.floor(rng() * pool.length)];
              actions.push({
                type: 'vent_travel',
                botId: bot.id,
                fromVentId: roomVent.id,
                toVentId: dest.id,
              });
              continue;
            }
          } else if (bot.targetRoomId !== self.roomId || bot.path.length === 0) {
            setBotGoal(bot, self.x, self.y, 'patrol', null, self.roomId, roomVent.x, roomVent.y);
          }
        }
      }

      // Occasional strategic emergency sabotage or door lock (balanced cooldown & lower chance)
      if (now >= bot.nextSabotageThinkAt) {
        bot.nextSabotageThinkAt = now + 42000 + Math.round(rng() * 32000);
        if (!social.emergency?.active && now >= social.emergencyCooldownUntil && rng() < 0.25) {
          actions.push({ type: 'trigger_emergency', botId: bot.id });
        } else if (self.roomId && rng() < 0.2) {
          const lock = social.doorLocks[self.roomId];
          if (!lock || now >= lock.cooldownUntil) {
            actions.push({ type: 'toggle_door', botId: bot.id, roomId: self.roomId, closed: true });
          }
        }
      }
    }

    // --- CREWMATE AI AUTO-REPORT NEARBY BODY (classic mode only) ---
    if (
      myRole === 'crew' &&
      social &&
      (social.gameMode ?? 'classic') === 'classic' &&
      social.deadBodies.length > 0
    ) {
      const body = findNearestReportableBody(self, social.deadBodies, REPORT_RANGE - 5);
      if (body && rng() < 0.72) {
        actions.push({ type: 'report_body', botId: bot.id, bodyId: body.id });
        return actions;
      }
    }

    const vitals = self.vitals ?? { hp: 100, hunger: 100, stamina: 100, antivirusCharges: 0 };

    // Immediate self-defense: fire weapon or spray any zombie/nest within weapon range
    const activeWeapon = getBestAntiZombieWeapon(self.inventory);
    const hasWeaponOrSpray = Boolean(activeWeapon) || vitals.antivirusCharges > 0;
    const attackRange = activeWeapon
      ? (ITEM_CATALOG[activeWeapon.type].range ?? SPRAY_RANGE)
      : SPRAY_RANGE;

    const isZombieModeActive = (social?.gameMode ?? 'classic') === 'zombie';
    if (hazards.outbreak?.active && hasWeaponOrSpray && myRole === 'crew') {
      const canSeeTarget = (tx: number, ty: number, tRoom: RoomId | null) => {
        const d = Math.hypot(tx - self.x, ty - self.y);
        if (d > attackRange - 12) return false;
        if (!isZombieModeActive) return true;
        return d <= 115 || !self.roomId || !tRoom || self.roomId === tRoom;
      };
      const zombieFireCd = isZombieModeActive
        ? activeWeapon?.type === 'laser_rifle'
          ? 850
          : 1150
        : activeWeapon?.type === 'laser_rifle'
        ? 550
        : 780;
      const nestFireCd = isZombieModeActive
        ? activeWeapon?.type === 'laser_rifle'
          ? 900
          : 1200
        : activeWeapon?.type === 'laser_rifle'
        ? 600
        : 850;

      const closeNest = hazards.outbreak.nests.find((n) => canSeeTarget(n.x, n.y, n.roomId));
      const closeZombie = hazards.outbreak.zombies.find((z) => canSeeTarget(z.x, z.y, z.roomId));
      const zombieVeryClose = closeZombie && Math.hypot(closeZombie.x - self.x, closeZombie.y - self.y) <= 85;

      // Prioritize destroying the zombie nest so it stops spawning — unless a zombie is right in melee range!
      if (closeNest && (!zombieVeryClose || bot.goalKind === 'spray_nest') && now >= bot.workingUntil) {
        actions.push({
          type: 'spray_antivirus',
          botId: bot.id,
          targetKind: 'nest',
          targetId: closeNest.id,
        });
        bot.workingUntil = now + nestFireCd;
        if (now >= bot.nextEmoteAt) {
          bot.nextEmoteAt = now + 9000 + Math.round(rng() * 6000);
          actions.push({ type: 'emote', botId: bot.id, emote: 'alert' });
        }
        continue;
      }
      if (closeZombie && now >= bot.workingUntil) {
        actions.push({
          type: 'spray_antivirus',
          botId: bot.id,
          targetKind: 'zombie',
          targetId: closeZombie.id,
        });
        bot.workingUntil = now + zombieFireCd;
        if (now >= bot.nextEmoteAt) {
          bot.nextEmoteAt = now + 9000 + Math.round(rng() * 6000);
          actions.push({ type: 'emote', botId: bot.id, emote: 'alert' });
        }
        continue;
      }
    }

    // Drop stale repair goal if already fixed
    if ((bot.goalKind === 'repair' || bot.goalKind === 'fake_repair') && bot.targetId) {
      const task = repairs.tasks.find((t) => t.stationId === bot.targetId && !t.fixed);
      const isEmergencyTarget = social?.emergency?.active && social.emergency.stationId === bot.targetId;
      if ((!task && !isEmergencyTarget) || (repairs.status !== 'active' && !isEmergencyTarget)) {
        bot.goalKind = 'idle';
        bot.targetId = null;
        bot.workingUntil = 0;
        bot.path = [];
        bot.nextThinkAt = now + 350;
      }
    }

    // Drop stale hunt goal if target died or disappeared
    if (bot.goalKind === 'hunt' && bot.targetId) {
      const target = players.get(bot.targetId);
      if (!target || target.isDead) {
        bot.goalKind = 'idle';
        bot.targetId = null;
        bot.path = [];
        bot.nextThinkAt = now + 400;
      } else if (now >= bot.nextThinkAt) {
        // Refresh path toward moving target
        bot.nextThinkAt = now + 2200;
        setBotGoal(bot, self.x, self.y, 'hunt', target.id, target.roomId, target.x, target.y);
      }
    }

    // Drop stale nest/zombie goals if cleared or unarmed
    if (bot.goalKind === 'spray_nest' && bot.targetId) {
      const nest = hazards.outbreak?.nests.find((n) => n.id === bot.targetId);
      if (!nest || !hasWeaponOrSpray) {
        bot.goalKind = 'idle';
        bot.targetId = null;
        bot.path = [];
        bot.nextThinkAt = now + 300;
      }
    }
    if (bot.goalKind === 'spray_zombie' && bot.targetId) {
      const z = hazards.outbreak?.zombies.find((item) => item.id === bot.targetId);
      if (!z || !hasWeaponOrSpray) {
        bot.goalKind = 'idle';
        bot.targetId = null;
        bot.path = [];
        bot.nextThinkAt = now + 300;
      }
    }

    // Currently performing a task (pause realistically like a human doing a minigame)
    if (bot.workingUntil > 0) {
      if (self.isMoving) {
        actions.push({
          type: 'move',
          botId: bot.id,
          x: self.x,
          y: self.y,
          vx: 0,
          vy: 0,
          facing: self.facing,
          isMoving: false,
        });
      }
      if (now >= bot.workingUntil) {
        const finishedKind = bot.goalKind;
        const finishedTarget = bot.targetId;
        bot.workingUntil = 0;
        bot.goalKind = 'idle';
        bot.targetId = null;
        bot.path = [];
        bot.nextThinkAt = now + 600 + Math.round(rng() * 900);

        if (finishedKind === 'repair' && finishedTarget) {
          const st = REPAIR_STATION_MAP.get(finishedTarget);
          const warCaretaker = isWartimeCaretaker(self, hazards);
          if (st && (warCaretaker || (canJobRepair(self.job, st.roomId).ok && (getShipResources(hazards).spareParts ?? 0) >= 1))) {
            actions.push({ type: 'repair_complete', botId: bot.id, stationId: finishedTarget });
            if (now >= bot.nextEmoteAt && rng() < 0.55) {
              bot.nextEmoteAt = now + 9000 + Math.round(rng() * 8000);
              actions.push({ type: 'emote', botId: bot.id, emote: 'ok' });
            }
          }
        } else if (finishedKind === 'weld_breach' && finishedTarget && myRole === 'crew') {
          const warCaretaker = isWartimeCaretaker(self, hazards);
          const o2BreachFix = isOxygenBreachOverride(self, hazards);
          if (warCaretaker || o2BreachFix || (canJobWeldBreach(self.job).ok && (getShipResources(hazards).spareParts ?? 0) >= 1)) {
            actions.push({ type: 'weld_breach', botId: bot.id, breachId: finishedTarget });
          }
        } else if (finishedKind === 'scan_map' && myRole === 'crew') {
          if (self.job === 'radar_scanner') {
            actions.push({ type: 'scan_map', botId: bot.id });
          }
        } else if (finishedKind === 'mission' && finishedTarget && myRole === 'crew') {
          const mis = getMissionById(finishedTarget);
          if (
            mis &&
            (canJobDoMission(self.job, mis.roomId).ok ||
              canEmergencyOverrideOxygen(self, hazards, mis.roomId) ||
              canEmergencyOverrideDefense(self, hazards, mis.roomId, now))
          ) {
            actions.push({ type: 'mission_complete', botId: bot.id, missionId: finishedTarget });
          }
        } else if (finishedKind === 'restroom') {
          actions.push({ type: 'use_restroom', botId: bot.id });
        } else if (finishedKind === 'buy_food') {
          const botCredits = self.credits ?? INITIAL_CREDITS;
          const resStock = getShipResources(hazards);
          const preferredIds = ['zero_g_pho', 'space_bento', 'energy_bar'];
          const pick = preferredIds.find((id) => canBuyCanteenItem(botCredits, id, resStock).ok);
          if (pick) {
            actions.push({ type: 'buy_food', botId: bot.id, itemId: pick });
          }
        }
        // Note: 'fake_repair' deliberately does NOT emit repair_complete!
      }
      continue;
    }

    // Wake sleeping bot when quota met, emergency/breach/low-O2 hits, or zombie is very close
    if (bot.goalKind === 'sleep' && self.vitals?.isSleeping) {
      const hasCloseZombie = Boolean(
        hazards.outbreak?.zombies.some((z) => Math.hypot(z.x - self.x, z.y - self.y) < 220)
      );
      const urgentInterrupt =
        Boolean(social?.emergency?.active) ||
        isWartimeCaretaker(self, hazards) ||
        isOxygenEmergency(hazards) ||
        isAsteroidEmergency(hazards, now) ||
        (hazards.hullBreaches?.length ?? 0) > 0 ||
        hasCloseZombie ||
        (repairs.status === 'active' && repairs.endsAt - now <= REPAIR_CRITICAL_MS);
      if (getSleepHoursToday(self.vitals) >= MIN_SLEEP_HOURS_PER_DAY || urgentInterrupt) {
        actions.push({ type: 'sleep', botId: bot.id, sleeping: false });
        bot.goalKind = 'idle';
        bot.nextThinkAt = isOxygenEmergency(hazards) || isAsteroidEmergency(hazards, now) ? now : now + 400;
      } else {
        continue;
      }
    }

    // Interrupt non-O2 goals immediately when oxygen drops dangerously low so bots fix root cause!
    if (myRole === 'crew' && isOxygenEmergency(hazards)) {
      const doingO2Task =
        bot.goalKind === 'weld_breach' ||
        (bot.goalKind === 'mission' &&
          (bot.targetRoomId === 'zen_oxygen' || bot.targetRoomId === 'hydroponics'));
      const doingEmergencyRepair =
        Boolean(social?.emergency?.active) &&
        bot.goalKind === 'repair' &&
        bot.targetId === social?.emergency?.stationId;
      if (
        !doingO2Task &&
        !doingEmergencyRepair &&
        (bot.goalKind === 'patrol' ||
          bot.goalKind === 'sleep' ||
          bot.goalKind === 'buy_food' ||
          bot.goalKind === 'mission' ||
          (isOxygenCritical(hazards) && bot.goalKind === 'repair'))
      ) {
        bot.goalKind = 'idle';
        bot.targetId = null;
        bot.path = [];
        bot.nextThinkAt = now;
      }
    }

    // Interrupt low-priority goals when an incoming asteroid threatens the hull!
    if (myRole === 'crew' && !isOxygenEmergency(hazards) && isAsteroidEmergency(hazards, now)) {
      const doingDefense =
        bot.goalKind === 'mission' &&
        (bot.targetRoomId === 'shields' ||
          bot.targetRoomId === 'turret' ||
          bot.targetRoomId === 'helm' ||
          bot.targetRoomId === 'armory' ||
          bot.targetRoomId === 'ore_refinery');
      const doingEmergencyRepair =
        Boolean(social?.emergency?.active) &&
        bot.goalKind === 'repair' &&
        bot.targetId === social?.emergency?.stationId;
      if (
        !doingDefense &&
        !doingEmergencyRepair &&
        (bot.goalKind === 'patrol' || bot.goalKind === 'sleep' || bot.goalKind === 'buy_food')
      ) {
        bot.goalKind = 'idle';
        bot.targetId = null;
        bot.path = [];
        bot.nextThinkAt = now;
      }
    }

    // Emergency sabotage overrides idle/patrol/mission goals for technicians WITH spareParts OR stay-behind caretakers during war
    const warCaretakerHere = isWartimeCaretaker(self, hazards);
    if (
      myRole === 'crew' &&
      social?.emergency?.active &&
      bot.targetId !== social.emergency.stationId &&
      (warCaretakerHere || (shipResources.spareParts ?? 0) >= 1)
    ) {
      const emSt = REPAIR_STATION_MAP.get(social.emergency.stationId);
      if (emSt && !social.closedRooms.has(emSt.roomId) && (warCaretakerHere || canJobRepair(self.job, emSt.roomId).ok)) {
        setBotGoal(bot, self.x, self.y, 'repair', emSt.id, emSt.roomId, emSt.x, emSt.y);
      }
    } else if (myRole === 'crew' && repairs.status === 'active') {
      // Redirect assigned specialist bots (and stay-behind caretakers during war) to broken stations!
      const assignedRepairId = repairAssignments.get(bot.id);
      if (
        assignedRepairId &&
        bot.goalKind !== 'repair' &&
        (bot.goalKind === 'patrol' || ((repairUrgent || warCaretakerHere || self.squadRole === 'caretaker') && bot.goalKind === 'mission')) &&
        (repairCritical || warCaretakerHere || self.squadRole === 'caretaker' || bot.workingUntil === 0)
      ) {
        const st = REPAIR_STATION_MAP.get(assignedRepairId);
        if (st && !social?.closedRooms.has(st.roomId) && (warCaretakerHere || canJobRepair(self.job, st.roomId).ok)) {
          setBotGoal(bot, self.x, self.y, 'repair', st.id, st.roomId, st.x, st.y);
        }
      }
    }

    // Smart follow behavior when ordered to follow a living human player:
    // keep a BFS route to an open spot around the player instead of walking straight into corners!
    if (bot.goalKind === 'idle' && bot.targetId && now < bot.nextThinkAt) {
      const followTarget = players.get(bot.targetId);
      if (
        followTarget &&
        !followTarget.isDead &&
        !followTarget.isDowned &&
        (followTarget.shipId ?? 'k8') === (self.shipId ?? 'k8')
      ) {
        const distToTarget = Math.hypot(followTarget.x - self.x, followTarget.y - self.y);
        const finalWp = bot.path[bot.path.length - 1];
        const targetMoved =
          !finalWp || Math.hypot(finalWp.x - followTarget.x, finalWp.y - followTarget.y) > 125;
        if (distToTarget <= 88) {
          bot.path = [];
          bot.pathIndex = 0;
        } else if (distToTarget > 105 && (bot.pathIndex >= bot.path.length || targetMoved)) {
          const prefAngle = Math.atan2(self.y - followTarget.y, self.x - followTarget.x);
          const spot = findClearFollowPoint(followTarget.x, followTarget.y, prefAngle, 72);
          const replanned = findShipPath(self.x, self.y, spot.x, spot.y);
          bot.path = replanned.length > 0 ? replanned : [spot];
          bot.pathIndex = 0;
          bot.stuckCount = 0;
        }
      }
    }

    // Pick a new goal if idle
    if (bot.goalKind === 'idle' && now >= bot.nextThinkAt) {
      pickBestGoal(
        bot,
        self,
        brains,
        players,
        repairs,
        hazards,
        repairAssignments,
        social,
        now,
        rng,
        actions,
        canBotChat,
        () => markBotChat(bot)
      );
    }

    // Move along BFS waypoints (respecting closed room doors!)
    if (bot.pathIndex < bot.path.length) {
      const wp = bot.path[bot.pathIndex];
      const dx = wp.x - self.x;
      const dy = wp.y - self.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 28) {
        bot.pathIndex++;
        continue;
      }

      const step = Math.min(dist, bot.speed * clampedDt);
      const baseAngle = Math.atan2(dy, dx);
      let vx = Math.cos(baseAngle) * bot.speed;
      let vy = Math.sin(baseAngle) * bot.speed;
      let facing = baseAngle;
      let moved = moveWithCollision(
        self.x,
        self.y,
        Math.cos(baseAngle) * step,
        Math.sin(baseAngle) * step,
        undefined,
        social?.closedRooms
      );
      let stepMoved = Math.hypot(moved.x - self.x, moved.y - self.y);

      // Corner-unstick whisker steering: slide around corners/doorframes immediately instead of staring at a wall
      if (stepMoved < Math.min(2.0, step * 0.35)) {
        const offsets = [0.68, -0.68, 1.3, -1.3, 1.9, -1.9];
        let bestMoved = moved;
        let bestDist = stepMoved;
        let bestAngle = baseAngle;
        for (const off of offsets) {
          const ang = baseAngle + off;
          const cand = moveWithCollision(
            self.x,
            self.y,
            Math.cos(ang) * step,
            Math.sin(ang) * step,
            undefined,
            social?.closedRooms
          );
          const cd = Math.hypot(cand.x - self.x, cand.y - self.y);
          if (cd > bestDist + 0.5) {
            bestDist = cd;
            bestMoved = cand;
            bestAngle = ang;
          }
        }
        if (bestDist > stepMoved + 0.5) {
          moved = bestMoved;
          stepMoved = bestDist;
          facing = bestAngle;
          vx = Math.cos(bestAngle) * bot.speed;
          vy = Math.sin(bestAngle) * bot.speed;
        }
      }

      if (Math.hypot(moved.x - bot.lastProgressX, moved.y - bot.lastProgressY) < 2.5) {
        bot.stuckCount++;
        if (bot.stuckCount === 2) {
          const finalWp = bot.path[bot.path.length - 1];
          const replanned = finalWp ? findShipPath(moved.x, moved.y, finalWp.x, finalWp.y) : [];
          if (replanned.length > 0) {
            bot.path = replanned;
            bot.pathIndex = 0;
          }
        } else if (bot.stuckCount >= 5) {
          bot.goalKind = 'idle';
          bot.targetId = null;
          bot.path = [];
          bot.pathIndex = 0;
          bot.stuckCount = 0;
          bot.nextThinkAt = now + 250;
        }
      } else {
        bot.lastProgressX = moved.x;
        bot.lastProgressY = moved.y;
        bot.stuckCount = 0;
      }

      actions.push({
        type: 'move',
        botId: bot.id,
        x: Math.round(moved.x * 10) / 10,
        y: Math.round(moved.y * 10) / 10,
        vx: Math.round(vx),
        vy: Math.round(vy),
        facing,
        isMoving: true,
      });

      if (now >= bot.nextEmoteAt && rng() < 0.04) {
        for (const p of players.values()) {
          if (p.id === bot.id || p.isBot || p.isDead) continue;
          if (Math.hypot(p.x - self.x, p.y - self.y) < 160) {
            bot.nextEmoteAt = now + 14000 + Math.round(rng() * 12000);
            actions.push({ type: 'emote', botId: bot.id, emote: 'wave' });
            break;
          }
        }
      }
      continue;
    }

    // Arrived at destination
    if (self.isMoving) {
      actions.push({
        type: 'move',
        botId: bot.id,
        x: self.x,
        y: self.y,
        vx: 0,
        vy: 0,
        facing: self.facing,
        isMoving: false,
      });
    }

    if (bot.goalKind === 'repair' && bot.targetId) {
      bot.workingUntil = now + 4200 + Math.round(rng() * 3500);
      if (now >= bot.nextEmoteAt && rng() < 0.65) {
        bot.nextEmoteAt = now + 10000 + Math.round(rng() * 7000);
        actions.push({ type: 'emote', botId: bot.id, emote: 'wrench' });
      }
    } else if (bot.goalKind === 'fake_repair' && bot.targetId) {
      bot.workingUntil = now + 3500 + Math.round(rng() * 3000);
      if (now >= bot.nextEmoteAt && rng() < 0.45) {
        bot.nextEmoteAt = now + 11000 + Math.round(rng() * 7000);
        actions.push({ type: 'emote', botId: bot.id, emote: 'wrench' });
      }
    } else if (bot.goalKind === 'mission' && bot.targetId) {
      bot.workingUntil = now + 3200 + Math.round(rng() * 2800);
    } else if (bot.goalKind === 'weld_breach' && bot.targetId) {
      bot.workingUntil = now + 2600 + Math.round(rng() * 1400);
      actions.push({ type: 'emote', botId: bot.id, emote: 'wrench' });
    } else if (bot.goalKind === 'scan_map') {
      bot.workingUntil = now + 1800;
    } else if (bot.goalKind === 'restroom') {
      bot.workingUntil = now + 1900;
    } else if (bot.goalKind === 'buy_food') {
      bot.workingUntil = now + 1600;
    } else if (bot.goalKind === 'sleep') {
      actions.push({ type: 'sleep', botId: bot.id, sleeping: true });
    } else if (bot.goalKind === 'patrol' || bot.goalKind === 'hunt') {
      bot.goalKind = 'idle';
      bot.nextThinkAt = now + 1200 + Math.round(rng() * 1800);
    } else if (bot.goalKind === 'spray_nest' || bot.goalKind === 'spray_zombie') {
      bot.goalKind = 'idle';
      bot.nextThinkAt = now + 250;
    }
  }

  return actions;
}

export function getRoomSummary(x: number, y: number): RoomId | null {
  return getRoomAtPoint(x, y);
}
