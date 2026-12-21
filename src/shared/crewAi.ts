import { ROOM_MISSIONS } from './missions';
import {
  GRID_COLS,
  GRID_ROWS,
  getRoomAtPoint,
  isCellWalkable,
  isPositionClear,
  moveWithCollision,
} from './physics';
import { REPAIR_STATION_MAP } from './repairs';
import {
  SPRAY_RANGE,
  checkMissionResourceCost,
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
  CELL_SIZE,
  MAX_PLAYERS_PER_ROOM,
  SUIT_COLORS,
  type DeadBody,
  type DoorLockEntry,
  type EmoteId,
  type EmergencySabotageState,
  type MeetingState,
  type PlayerRole,
  type PlayerState,
  type RepairRoundState,
  type RoomId,
  type ShipHazardState,
} from './types';

/** Total players (humans + AI) maintained when a room has few real players. */
export const MIN_CREW_WITH_BOTS = 12;
/** Delay before a replacement AI joins after a human leaves. */
export const BOT_REFILL_DELAY_MS = 2500;
/** Smooth simulation step interval for AI movement/actions. */
export const BOT_TICK_INTERVAL_MS = 140;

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
  | 'spray_zombie'
  | 'spray_nest'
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
  | { type: 'vent_travel'; botId: string; fromVentId: string; toVentId: string };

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
}

// --- Cached clearance grid for ultra-fast BFS pathfinding ---
const BOT_PATH_RADIUS = 13;
let cachedClearGrid: Uint8Array | null = null;
let sharedVisited: Int32Array | null = null;
let sharedParent: Int32Array | null = null;
let sharedQueue: Int32Array | null = null;
let visitedStamp = 1;

function getClearGrid(): Uint8Array {
  if (!cachedClearGrid) {
    const size = GRID_COLS * GRID_ROWS;
    const grid = new Uint8Array(size);
    for (let row = 0; row < GRID_ROWS; row++) {
      const cy = row * CELL_SIZE + CELL_SIZE / 2;
      const base = row * GRID_COLS;
      for (let col = 0; col < GRID_COLS; col++) {
        if (!isCellWalkable(col, row)) continue;
        const cx = col * CELL_SIZE + CELL_SIZE / 2;
        if (isPositionClear(cx, cy, BOT_PATH_RADIUS)) {
          grid[base + col] = 1;
        }
      }
    }
    cachedClearGrid = grid;
  }
  return cachedClearGrid;
}

function nearestClearCell(col: number, row: number, grid: Uint8Array): number {
  const c0 = Math.max(0, Math.min(GRID_COLS - 1, col));
  const r0 = Math.max(0, Math.min(GRID_ROWS - 1, row));
  const idx0 = r0 * GRID_COLS + c0;
  if (grid[idx0] === 1) return idx0;
  for (let rad = 1; rad <= 6; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const nc = c0 + dc;
        const nr = r0 + dr;
        if (nc < 0 || nr < 0 || nc >= GRID_COLS || nr >= GRID_ROWS) continue;
        const idx = nr * GRID_COLS + nc;
        if (grid[idx] === 1) return idx;
      }
    }
  }
  return -1;
}

/**
 * Finds a walkable path avoiding walls and solid furniture using BFS on the
 * exact ship collision grid, then downsamples straight runs into smooth waypoints.
 */
export function findShipPath(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number
): BotPoint[] {
  const grid = getClearGrid();
  const totalCells = GRID_COLS * GRID_ROWS;
  if (!sharedVisited || !sharedParent || !sharedQueue) {
    sharedVisited = new Int32Array(totalCells);
    sharedParent = new Int32Array(totalCells);
    sharedQueue = new Int32Array(totalCells);
  }

  const startIdx = nearestClearCell(
    Math.floor(startX / CELL_SIZE),
    Math.floor(startY / CELL_SIZE),
    grid
  );
  const goalIdx = nearestClearCell(
    Math.floor(goalX / CELL_SIZE),
    Math.floor(goalY / CELL_SIZE),
    grid
  );
  if (startIdx === -1 || goalIdx === -1) return [];
  if (startIdx === goalIdx) return [{ x: goalX, y: goalY }];

  visitedStamp++;
  if (visitedStamp > 0x70000000) {
    sharedVisited.fill(0);
    visitedStamp = 1;
  }
  const stamp = visitedStamp;
  const visited = sharedVisited;
  const parent = sharedParent;
  const queue = sharedQueue;

  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  visited[startIdx] = stamp;
  parent[startIdx] = -1;

  let found = false;
  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const row = (cur / GRID_COLS) | 0;
    const col = cur - row * GRID_COLS;

    if (col + 1 < GRID_COLS) {
      const n = cur + 1;
      if (grid[n] === 1 && visited[n] !== stamp) {
        visited[n] = stamp;
        parent[n] = cur;
        queue[tail++] = n;
      }
    }
    if (col - 1 >= 0) {
      const n = cur - 1;
      if (grid[n] === 1 && visited[n] !== stamp) {
        visited[n] = stamp;
        parent[n] = cur;
        queue[tail++] = n;
      }
    }
    if (row + 1 < GRID_ROWS) {
      const n = cur + GRID_COLS;
      if (grid[n] === 1 && visited[n] !== stamp) {
        visited[n] = stamp;
        parent[n] = cur;
        queue[tail++] = n;
      }
    }
    if (row - 1 >= 0) {
      const n = cur - GRID_COLS;
      if (grid[n] === 1 && visited[n] !== stamp) {
        visited[n] = stamp;
        parent[n] = cur;
        queue[tail++] = n;
      }
    }
  }

  if (!found) return [];

  const reversed: BotPoint[] = [];
  let cur = goalIdx;
  let prevDirX = 0;
  let prevDirY = 0;
  let stepCounter = 0;

  while (cur !== -1 && cur !== startIdx) {
    const prev = parent[cur];
    const row = (cur / GRID_COLS) | 0;
    const col = cur - row * GRID_COLS;
    const px = col * CELL_SIZE + CELL_SIZE / 2;
    const py = row * CELL_SIZE + CELL_SIZE / 2;

    if (prev !== -1) {
      const prow = (prev / GRID_COLS) | 0;
      const pcol = prev - prow * GRID_COLS;
      const dx = col - pcol;
      const dy = row - prow;
      if (reversed.length === 0 || dx !== prevDirX || dy !== prevDirY || stepCounter >= 5) {
        reversed.push({ x: px, y: py });
        prevDirX = dx;
        prevDirY = dy;
        stepCounter = 0;
      } else {
        stepCounter++;
      }
    } else {
      reversed.push({ x: px, y: py });
    }
    cur = prev;
  }

  reversed.reverse();
  if (reversed.length > 0) {
    reversed[reversed.length - 1] = { x: goalX, y: goalY };
  }
  return reversed;
}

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

export function createBotBrain(
  id: string,
  x: number,
  y: number,
  now: number,
  rng: () => number = Math.random,
  immediateThink = false
): BotBrainState {
  return {
    id,
    speed: 205 + Math.round(rng() * 48),
    goalKind: 'idle',
    targetId: null,
    targetRoomId: null,
    path: [],
    pathIndex: 0,
    workingUntil: 0,
    nextThinkAt: immediateThink ? now : now + 350 + Math.round(rng() * 900),
    nextEmoteAt: now + 7000 + Math.round(rng() * 9000),
    lastChatAt: now - 15000,
    lastProgressX: x,
    lastProgressY: y,
    stuckCount: 0,
    specialty: SPECIALTIES[Math.floor(rng() * SPECIALTIES.length)],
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
export function howManyBotsShouldYield(humanCountBeforeJoin: number, botCount: number): number {
  if (botCount <= 0) return 0;
  const futureHumans = humanCountBeforeJoin + 1;
  const desiredBots = Math.max(0, MIN_CREW_WITH_BOTS - futureHumans);
  const mustLeaveForCap = Math.max(0, futureHumans + botCount - MAX_PLAYERS_PER_ROOM);
  const excessOverTarget = Math.max(0, botCount - desiredBots);
  return Math.min(botCount, Math.max(mustLeaveForCap, excessOverTarget));
}

/** Computes how many bots are missing to keep the room lively (0 if no humans remain). */
export function howManyBotsToAdd(humanCount: number, botCount: number): number {
  if (humanCount <= 0) return 0;
  const total = humanCount + botCount;
  if (total >= MIN_CREW_WITH_BOTS) return 0;
  return Math.min(MAX_PLAYERS_PER_ROOM - total, MIN_CREW_WITH_BOTS - total);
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
 * crew bots so bots split up efficiently without duplicating trips.
 */
function buildRepairAssignments(
  brains: Map<string, BotBrainState>,
  players: Map<string, PlayerState>,
  repairs: RepairRoundState,
  roles: Map<string, PlayerRole> | undefined
): Map<string, string> {
  const assignments = new Map<string, string>(); // botId -> stationId
  if (repairs.status !== 'active') return assignments;
  const broken = repairs.tasks.filter((t) => !t.fixed);
  if (broken.length === 0) return assignments;

  const alreadyClaimed = new Set<string>();
  const idleBots: PlayerState[] = [];

  for (const bot of brains.values()) {
    const p = players.get(bot.id);
    if (!p || p.isDead) continue;
    if ((roles?.get(bot.id) ?? 'crew') === 'impostor') continue;
    if (bot.goalKind === 'repair' && bot.targetId && broken.some((t) => t.stationId === bot.targetId)) {
      alreadyClaimed.add(bot.targetId);
      assignments.set(bot.id, bot.targetId);
    } else if (bot.goalKind === 'idle') {
      idleBots.push(p);
    }
  }

  const remainingTasks = broken.filter((t) => !alreadyClaimed.has(t.stationId));
  const pairs: { botId: string; stationId: string; dist: number }[] = [];
  for (const p of idleBots) {
    for (const task of remainingTasks) {
      const st = REPAIR_STATION_MAP.get(task.stationId);
      if (!st) continue;
      pairs.push({
        botId: p.id,
        stationId: task.stationId,
        dist: Math.hypot(st.x - p.x, st.y - p.y),
      });
    }
  }
  pairs.sort((a, b) => a.dist - b.dist);

  const usedBots = new Set<string>();
  const usedStations = new Set<string>(alreadyClaimed);
  for (const pair of pairs) {
    if (usedBots.has(pair.botId) || usedStations.has(pair.stationId)) continue;
    usedBots.add(pair.botId);
    usedStations.add(pair.stationId);
    assignments.set(pair.botId, pair.stationId);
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

  // 0. HIGHEST PRIORITY: Active emergency sabotage (60s or impostors win!)
  if (social?.emergency?.active) {
    const emSt = REPAIR_STATION_MAP.get(social.emergency.stationId);
    if (emSt && !social.closedRooms.has(emSt.roomId)) {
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
  const resources = getShipResources(hazards);

  const claimedMissions = new Set<string>();
  const claimedNests = new Set<string>();
  for (const other of allBrains.values()) {
    if (other.id === bot.id) continue;
    const otherP = players.get(other.id);
    if (!otherP || otherP.isDead) continue;
    if (other.goalKind === 'mission' && other.targetId) claimedMissions.add(other.targetId);
    if (other.goalKind === 'spray_nest' && other.targetId) claimedNests.add(other.targetId);
  }

  const canRunMission = (roomId: RoomId) => {
    const m = getMissionByRoom(roomId);
    if (!m) return null;
    if (!checkMissionResourceCost(hazards, m.type, now).ok) return null;
    return m;
  };

  const tryGoalRoom = (roomId: RoomId, allowClaimed = true): boolean => {
    const m = canRunMission(roomId);
    if (!m) return false;
    if (!allowClaimed && claimedMissions.has(m.id)) return false;
    return setBotGoal(bot, self.x, self.y, 'mission', m.id, m.roomId, m.x, m.y);
  };

  /**
   * Resolves a desired mission room, routing upstream to asteroid_collector,
   * ore_refinery, supply_dock, or hydroponics if required materials are missing.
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
        return tryGoalRoom('ore_refinery', allowClaimed) || tryGoalRoom('asteroid_collector', true);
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
          tryGoalRoom('asteroid_collector', true)
        );
      default:
        return false;
    }
  };

  // 1. Personal survival priorities
  if (vitals.hp < 45) {
    if (tryMissionOrUpstream('medbay')) return;
  }
  if (vitals.hunger < 38) {
    if (rng() < 0.65 ? tryMissionOrUpstream('dining') : tryGoalRoom('hydroponics')) return;
  }
  if (vitals.stamina < 26) {
    const restRoom: RoomId = rng() < 0.55 ? 'dorm' : 'lounge';
    if (tryGoalRoom(restRoom)) return;
  }

  // 2. Active viral outbreak response (split scanning, crafting spray, clearing nests)
  if (hazards.outbreak?.active) {
    const unrevealed = hazards.outbreak.nests.some((n) => !n.revealed);
    const revealedNests = hazards.outbreak.nests.filter((n) => n.revealed);

    if (vitals.antivirusCharges <= 0 && (bot.specialty === 'medical' || rng() < 0.65)) {
      if (tryMissionOrUpstream('bio_lab')) {
        if (canBotChat() && rng() < 0.3) {
          markBotChat();
          actions.push({ type: 'chat', botId: bot.id, text: BOT_OUTBREAK_CHAT[1] });
        }
        return;
      }
    }

    if (revealedNests.length > 0 && vitals.antivirusCharges > 0) {
      const targetNest = revealedNests.find((n) => !claimedNests.has(n.id)) ?? revealedNests[0];
      if (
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

    if (hazards.outbreak.zombies.length > 0 && vitals.antivirusCharges > 0) {
      let nearest = hazards.outbreak.zombies[0];
      let bestD = Infinity;
      for (const z of hazards.outbreak.zombies) {
        const d = Math.hypot(z.x - self.x, z.y - self.y);
        if (d < bestD) {
          bestD = d;
          nearest = z;
        }
      }
      if (setBotGoal(bot, self.x, self.y, 'spray_zombie', nearest.id, nearest.roomId, nearest.x, nearest.y)) {
        return;
      }
    }
  }

  // 3. Urgent oxygen refill
  if (hazards.oxygenLevel < 52) {
    const o2Room: RoomId = rng() < 0.7 ? 'zen_oxygen' : 'hydroponics';
    if (tryGoalRoom(o2Room, false)) return;
  }

  // 4. Incoming asteroid defense (defense-specialty bots prioritize turret/shields/helm)
  if (hazards.asteroids.length > 0 && (bot.specialty === 'defense' || rng() < 0.55)) {
    const maxHits = hazards.maxShieldLayers * hazards.hitsPerLayer;
    if (hazards.shieldHitsLeft <= 2) {
      if (tryMissionOrUpstream('shields', false)) return;
    }
    if (hazards.ammoCount > 0 && rng() < 0.65) {
      if (tryGoalRoom('turret', false)) return;
    } else if (hazards.shieldHitsLeft < maxHits) {
      if (tryGoalRoom('helm', false)) return;
    }
  }

  // 5. Divided repair assignment (global greedy nearest-unclaimed station!)
  const assignedStationId = repairAssignments.get(bot.id);
  if (assignedStationId && repairs.status === 'active') {
    const st = REPAIR_STATION_MAP.get(assignedStationId);
    if (st && !social?.closedRooms.has(st.roomId)) {
      if (setBotGoal(bot, self.x, self.y, 'repair', st.id, st.roomId, st.x, st.y)) {
        if (canBotChat() && rng() < 0.18) {
          const roomName = getRoomById(st.roomId)?.shortName ?? 'trạm';
          const prefix = BOT_REPAIR_CHAT[Math.floor(rng() * BOT_REPAIR_CHAT.length)];
          markBotChat();
          actions.push({ type: 'chat', botId: bot.id, text: `${prefix} ${roomName} nhé.` });
        }
        return;
      }
    }
  }

  // 5.5 Supply chain bootstrap: unassigned bots keep rawOre, crystals, engineOil, ammo & supply shipments flowing
  if (now >= (hazards.supplyShipReadyAt ?? 0) && (resources.supplyCrates < 2 || resources.rations < 2 || resources.medkits < 2)) {
    if (tryGoalRoom('supply_dock', false)) return;
  }
  if (resources.rawOre >= 1 && (resources.crystals < 2 || resources.engineOil < 2 || hazards.ammoCount < 6)) {
    if (tryGoalRoom('ore_refinery', false)) return;
  }
  if (resources.rawOre < 2 && (resources.crystals < 2 || resources.engineOil < 2 || hazards.ammoCount < 6)) {
    if (tryGoalRoom('asteroid_collector', false)) return;
  }

  // 6. Specialty-driven ship maintenance so crew bots cover distinct stations & full supply chain
  const maintenanceQueue: RoomId[] = [];
  if (hazards.shieldHitsLeft < hazards.maxShieldLayers * hazards.hitsPerLayer) {
    maintenanceQueue.push('shields');
  }
  if (resources.rawOre < 3) maintenanceQueue.push('asteroid_collector');
  if (resources.rawOre >= 1 && (resources.crystals < 3 || resources.engineOil < 3)) {
    maintenanceQueue.push('ore_refinery');
  }
  if (now >= (hazards.supplyShipReadyAt ?? 0)) maintenanceQueue.push('supply_dock');
  if (hazards.oxygenLevel < 85) maintenanceQueue.push('zen_oxygen', 'hydroponics');
  if (hazards.ammoCount < 18) maintenanceQueue.push('armory');
  if (vitals.antivirusCharges < 2) maintenanceQueue.push('bio_lab');
  if (bot.specialty === 'support') {
    maintenanceQueue.push('supply_dock', 'cargo_bay', 'map_room', 'comms');
  } else if (bot.specialty === 'medical') {
    maintenanceQueue.push('medbay', 'bio_lab', 'supply_dock', 'dining');
  } else if (bot.specialty === 'defense') {
    maintenanceQueue.push('asteroid_collector', 'ore_refinery', 'shields', 'turret', 'armory', 'helm');
  } else {
    maintenanceQueue.push('asteroid_collector', 'ore_refinery', 'main_engine', 'electrical', 'aux_engine_1', 'aux_engine_2');
  }

  for (const rid of maintenanceQueue) {
    if (tryMissionOrUpstream(rid, false)) return;
  }

  // 7. Gentle human-like patrol across rooms
  const room = ROOMS[Math.floor(rng() * ROOMS.length)];
  if (room) {
    setBotGoal(bot, self.x, self.y, 'patrol', null, room.id, room.waypointX, room.waypointY);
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
  const repairAssignments = buildRepairAssignments(brains, players, repairs, social?.roles);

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
    if (!self || self.isDead) continue;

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

      // Occasional strategic emergency sabotage or door lock
      if (now >= bot.nextSabotageThinkAt) {
        bot.nextSabotageThinkAt = now + 22000 + Math.round(rng() * 18000);
        if (!social.emergency?.active && now >= social.emergencyCooldownUntil && rng() < 0.45) {
          actions.push({ type: 'trigger_emergency', botId: bot.id });
        } else if (self.roomId && rng() < 0.35) {
          const lock = social.doorLocks[self.roomId];
          if (!lock || now >= lock.cooldownUntil) {
            actions.push({ type: 'toggle_door', botId: bot.id, roomId: self.roomId, closed: true });
          }
        }
      }
    }

    // --- CREWMATE AI AUTO-REPORT NEARBY BODY ---
    if (myRole === 'crew' && social && social.deadBodies.length > 0) {
      const body = findNearestReportableBody(self, social.deadBodies, REPORT_RANGE - 5);
      if (body && rng() < 0.72) {
        actions.push({ type: 'report_body', botId: bot.id, bodyId: body.id });
        return actions;
      }
    }

    const vitals = self.vitals ?? { hp: 100, hunger: 100, stamina: 100, antivirusCharges: 0 };

    // Immediate self-defense: spray any zombie within range while carrying antivirus
    if (hazards.outbreak?.active && vitals.antivirusCharges > 0 && myRole === 'crew') {
      const closeZombie = hazards.outbreak.zombies.find(
        (z) => Math.hypot(z.x - self.x, z.y - self.y) <= SPRAY_RANGE - 10
      );
      if (closeZombie) {
        actions.push({
          type: 'spray_antivirus',
          botId: bot.id,
          targetKind: 'zombie',
          targetId: closeZombie.id,
        });
        if (now >= bot.nextEmoteAt) {
          bot.nextEmoteAt = now + 9000 + Math.round(rng() * 6000);
          actions.push({ type: 'emote', botId: bot.id, emote: 'alert' });
        }
        continue;
      }
      const closeNest = hazards.outbreak.nests.find(
        (n) => Math.hypot(n.x - self.x, n.y - self.y) <= SPRAY_RANGE - 10
      );
      if (closeNest && now >= bot.workingUntil) {
        actions.push({
          type: 'spray_antivirus',
          botId: bot.id,
          targetKind: 'nest',
          targetId: closeNest.id,
        });
        bot.workingUntil = now + 1100;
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

    // Drop stale nest/zombie goals if cleared
    if (bot.goalKind === 'spray_nest' && bot.targetId) {
      const nest = hazards.outbreak?.nests.find((n) => n.id === bot.targetId);
      if (!nest || vitals.antivirusCharges <= 0) {
        bot.goalKind = 'idle';
        bot.targetId = null;
        bot.path = [];
        bot.nextThinkAt = now + 300;
      }
    }
    if (bot.goalKind === 'spray_zombie' && bot.targetId) {
      const z = hazards.outbreak?.zombies.find((item) => item.id === bot.targetId);
      if (!z || vitals.antivirusCharges <= 0) {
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
          actions.push({ type: 'repair_complete', botId: bot.id, stationId: finishedTarget });
          if (now >= bot.nextEmoteAt && rng() < 0.55) {
            bot.nextEmoteAt = now + 9000 + Math.round(rng() * 8000);
            actions.push({ type: 'emote', botId: bot.id, emote: 'ok' });
          }
        } else if (finishedKind === 'mission' && finishedTarget && myRole === 'crew') {
          actions.push({ type: 'mission_complete', botId: bot.id, missionId: finishedTarget });
        }
        // Note: 'fake_repair' deliberately does NOT emit repair_complete!
      }
      continue;
    }

    // Emergency sabotage overrides idle/patrol/mission goals for crew bots immediately
    if (
      myRole === 'crew' &&
      social?.emergency?.active &&
      bot.targetId !== social.emergency.stationId
    ) {
      const emSt = REPAIR_STATION_MAP.get(social.emergency.stationId);
      if (emSt) {
        setBotGoal(bot, self.x, self.y, 'repair', emSt.id, emSt.roomId, emSt.x, emSt.y);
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

      if (dist <= 22) {
        bot.pathIndex++;
        continue;
      }

      const step = Math.min(dist, bot.speed * clampedDt);
      const vx = (dx / dist) * bot.speed;
      const vy = (dy / dist) * bot.speed;
      const facing = Math.atan2(dy, dx);
      const moved = moveWithCollision(
        self.x,
        self.y,
        (dx / dist) * step,
        (dy / dist) * step,
        undefined,
        social?.closedRooms
      );

      if (Math.hypot(moved.x - bot.lastProgressX, moved.y - bot.lastProgressY) < 2.5) {
        bot.stuckCount++;
        if (bot.stuckCount >= 6) {
          bot.goalKind = 'idle';
          bot.path = [];
          bot.stuckCount = 0;
          bot.nextThinkAt = now + 500;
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
