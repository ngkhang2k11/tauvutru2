import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  BOT_REFILL_DELAY_MS,
  createBotBrain,
  getTargetCrewCount,
  howManyBotsShouldYield,
  howManyBotsToAdd,
  pickBalancedSpecialty,
  pickBotIdentity,
  pickRandomGreeting,
  pickRandomYieldMessage,
  tickCrewBots,
  type BotBrainState,
} from './src/shared/crewAi';
import {
  clampToWalkable,
  getRoomAtPoint,
  isBlockedByClosedDoor,
  isPositionClear,
  normalizeRoomCode,
  sanitizeChatText,
  sanitizePlayerName,
} from './src/shared/physics';
import { canUseVentTravel } from './src/shared/vents';
import { SPAWN_POINTS, getRoomById } from './src/shared/shipLayout';
import { getMissionById } from './src/shared/missions';
import {
  FAULT_TYPE_META,
  REPAIR_STATION_MAP,
  addBonusTime,
  createNextRepairRound,
  createRepairRound,
  markStationRepaired,
  resolveRoundStatus,
  shouldAutoStartNextRound,
  spawnImpactFaults,
} from './src/shared/repairs';
import {
  MEDBAY_RESPAWN_POINT,
  advanceShipHazards,
  applyAntivirusSpray,
  applyMissionResourceDelta,
  applyMissionRewardsToVitals,
  checkMissionResourceCost,
  computeShieldLayers,
  createInitialHazards,
  createInitialVitals,
  defeatNearestAsteroid,
  maybeSpawnOutbreakNest,
  rechargeShieldLayer,
  revealAllNests,
  spawnHullBreaches,
  spawnIncomingAsteroid,
  tickOutbreakAndZombies,
  tickPlayerVitals,
  tickShipPower,
  weldHullBreach,
} from './src/shared/shipHazards';
import {
  isSleepRoom,
  tickDayClock,
  tickPlayerSleep,
} from './src/shared/dayNight';
import {
  EMERGENCY_COOLDOWN_SEC,
  INITIAL_EMERGENCY_COOLDOWN_SEC,
  INITIAL_KILL_COOLDOWN_SEC,
  KILL_COOLDOWN_SEC,
  REPORT_RANGE,
  ROSTER_LOCK_DURATION_MS,
  allLivingPlayersVoted,
  applyDoorToggle,
  assignRoles,
  buildPublicSocialState,
  canKillTarget,
  createDeadBody,
  createEmergencySabotage,
  evaluateMatchWinner,
  getClosedRoomSet,
  resolveMeetingVotes,
  startMeetingFromBody,
  tickDoorLocks,
} from './src/shared/socialDeduction';
import {
  ITEM_CATALOG,
  addOrRefillInventoryItem,
  applyRecipeCost,
  canCraftItem,
  canRepairInventoryItem,
  consumeItemDurability,
  getActiveItemByType,
  getBestAntiZombieWeapon,
  removeInventoryItem,
  repairInventoryItem,
  useConsumableItem,
} from './src/shared/inventory';
import {
  DEFAULT_ROOM_SETTINGS,
  UPGRADE_CATALOG,
  activateDisinfectFog,
  applyMissionCombo,
  applyUpgradePurchase,
  assignCrewSpecialties,
  canActivateFog,
  canPlaceDefense,
  canPurchaseUpgrade,
  createMapPing,
  getDefaultSettingsForMode,
  placeShipDefense,
  pruneExpiredPings,
  sanitizeRoomSettings,
} from './src/shared/enhancements';
import {
  EMOTES,
  MAX_PLAYERS_PER_ROOM,
  PLAYER_RADIUS,
  SUIT_COLORS,
  type ChatMessage,
  type ClientToServerMessage,
  type CrewSpecialty,
  type DeadBody,
  type DefenseKind,
  type DoorLockEntry,
  type EjectionResult,
  type EmergencySabotageState,
  type EmoteId,
  type GameMode,
  type ItemType,
  type MapPingKind,
  type MatchEndState,
  type MeetingState,
  type PlayerRole,
  type PlayerState,
  type RepairRoundState,
  type RoomId,
  type RoomSettings,
  type RtcSignalPayload,
  type ServerToClientMessage,
  type ShipHazardState,
  type ShipUpgrades,
  type SocialState,
} from './src/shared/types';

const VALID_GAME_MODES = new Set<GameMode>(['classic', 'survival', 'zombie']);
function safeGameMode(raw: unknown): GameMode {
  return typeof raw === 'string' && VALID_GAME_MODES.has(raw as GameMode)
    ? (raw as GameMode)
    : 'classic';
}

const PORT = Number(process.env.PORT) || 3000;
const VALID_COLORS = new Set(SUIT_COLORS.map((c) => c.id));
const VALID_EMOTES = new Set<EmoteId>(EMOTES.map((e) => e.id));
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_CHAT_HISTORY = 40;

interface ClientRecord {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  lastMsgTime: number;
  msgCount: number;
}

const VALID_ROOM_IDS = new Set<RoomId>([
  'helm',
  'turret',
  'map_room',
  'shields',
  'dining',
  'lounge',
  'dorm',
  'medbay',
  'restroom',
  'zen_oxygen',
  'electrical',
  'armory',
  'aux_engine_1',
  'aux_engine_2',
  'aux_engine_3',
  'main_engine',
  'bio_lab',
  'cargo_bay',
  'hydroponics',
  'gym',
  'comms',
  'supply_dock',
  'asteroid_collector',
  'ore_refinery',
]);

interface RoomRecord {
  code: string;
  hostId: string;
  players: Map<string, { state: PlayerState; client: ClientRecord | null }>;
  botBrains: Map<string, BotBrainState>;
  nextBotSpawnAt: number;
  lastBotTickAt: number;
  botSeq: number;
  matchStartedAt: number;
  pendingBotRefills: number;
  chat: ChatMessage[];
  repairs: RepairRoundState;
  hazards: ShipHazardState;
  createdAt: number;
  roles: Map<string, PlayerRole>;
  killCooldowns: Map<string, number>;
  lastVentAt: Map<string, number>;
  deadBodies: DeadBody[];
  doorLocks: Partial<Record<RoomId, DoorLockEntry>>;
  emergency: EmergencySabotageState | null;
  emergencyCooldownUntil: number;
  meeting: MeetingState | null;
  lastEjection: EjectionResult | null;
  matchEnd: MatchEndState | null;
  rolesAssigned: boolean;
  gameMode: GameMode;
  settings: RoomSettings;
  specialties: Map<string, CrewSpecialty>;
  lastFlashlightDrainAt: number;
}

function isRosterLockedInRoom(room: RoomRecord, now: number): boolean {
  return !room.matchEnd && now - room.matchStartedAt >= ROSTER_LOCK_DURATION_MS;
}

function removeDeadBotInRoom(room: RoomRecord, playerId: string): void {
  const entry = room.players.get(playerId);
  if (!entry || !entry.state.isBot || !entry.state.isDead) return;
  room.players.delete(playerId);
  room.botBrains.delete(playerId);
  room.roles.delete(playerId);
  room.killCooldowns.delete(playerId);
  room.lastVentAt.delete(playerId);
  broadcast(room, { type: 'player_left', playerId });
}

const rooms = new Map<string, RoomRecord>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CHARS[crypto.randomInt(ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function safeColor(raw: unknown): string {
  if (typeof raw === 'string' && VALID_COLORS.has(raw)) return raw;
  return SUIT_COLORS[0].id;
}

function send(ws: WebSocket | null | undefined, msg: ServerToClientMessage): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: RoomRecord, msg: ServerToClientMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const [id, entry] of room.players) {
    if (excludeId && id === excludeId) continue;
    if (entry.client && entry.client.ws.readyState === WebSocket.OPEN) {
      entry.client.ws.send(payload);
    }
  }
}

function getRoomCounts(room: RoomRecord): { humans: number; bots: number } {
  let humans = 0;
  let bots = 0;
  for (const entry of room.players.values()) {
    if (entry.state.isBot) bots++;
    else humans++;
  }
  return { humans, bots };
}

function pickOpenSpawn(room: RoomRecord) {
  const used = new Set<string>();
  for (const entry of room.players.values()) {
    used.add(`${Math.round(entry.state.x / 30)}:${Math.round(entry.state.y / 30)}`);
  }
  for (const sp of SPAWN_POINTS) {
    if (!used.has(`${Math.round(sp.x / 30)}:${Math.round(sp.y / 30)}`)) return sp;
  }
  return SPAWN_POINTS[room.players.size % SPAWN_POINTS.length];
}

function getFellowImpostorIds(room: RoomRecord, playerId: string): string[] {
  if ((room.roles.get(playerId) ?? 'crew') !== 'impostor') return [];
  const list: string[] = [];
  for (const [id, role] of room.roles) {
    if (id !== playerId && role === 'impostor') list.push(id);
  }
  return list;
}

function buildSocialForRecipient(room: RoomRecord, recipientId: string): SocialState {
  const role = room.roles.get(recipientId) ?? 'crew';
  const recipientCooldowns: Record<string, number> = {};
  if (role === 'impostor') {
    const cd = room.killCooldowns.get(recipientId);
    if (typeof cd === 'number') recipientCooldowns[recipientId] = cd;
  }
  const states = Array.from(room.players.values()).map((e) => e.state);
  const now = Date.now();
  return buildPublicSocialState(
    {
      deadBodies: room.deadBodies,
      doorLocks: room.doorLocks,
      emergency: room.emergency,
      emergencyCooldownUntil: room.emergencyCooldownUntil,
      meeting: room.meeting,
      lastEjection: room.lastEjection,
      matchEnd: room.matchEnd,
      rosterLocked: isRosterLockedInRoom(room, now),
      rosterLockAt: room.matchStartedAt + ROSTER_LOCK_DURATION_MS,
      gameMode: room.gameMode,
    },
    states,
    room.roles,
    recipientCooldowns
  );
}

function broadcastSocialState(room: RoomRecord): void {
  for (const [id, entry] of room.players) {
    if (entry.client && entry.client.ws.readyState === WebSocket.OPEN) {
      send(entry.client.ws, {
        type: 'social_state',
        social: buildSocialForRecipient(room, id),
      });
    }
  }
}

function sendRoleToEntry(room: RoomRecord, playerId: string): void {
  const entry = room.players.get(playerId);
  if (!entry || !entry.client) return;
  const role = room.roles.get(playerId) ?? 'crew';
  const specialty = role === 'crew' ? room.specialties.get(playerId) : undefined;
  send(entry.client.ws, {
    type: 'role_assigned',
    role,
    fellowImpostorIds: getFellowImpostorIds(room, playerId),
    killCooldownUntil: role === 'impostor' ? room.killCooldowns.get(playerId) ?? 0 : 0,
    ...(specialty ? { specialty } : {}),
  });
}

function assignMatchRolesInRoom(room: RoomRecord, now: number): void {
  const ids = Array.from(room.players.keys());
  const humanIds = new Set<string>();
  for (const [id, entry] of room.players) {
    if (!entry.state.isBot) humanIds.add(id);
  }
  room.roles = assignRoles(ids, Math.random, humanIds, undefined, room.gameMode);
  room.rolesAssigned = true;
  room.specialties =
    room.gameMode === 'classic'
      ? assignCrewSpecialties(ids, room.roles, Math.random)
      : new Map();
  for (const [id, entry] of room.players) {
    entry.state.specialty = room.specialties.get(id);
  }
  room.killCooldowns.clear();
  for (const [id, role] of room.roles) {
    if (role === 'impostor') {
      room.killCooldowns.set(id, now + INITIAL_KILL_COOLDOWN_SEC * 1000);
    }
  }
  room.emergencyCooldownUntil = now + INITIAL_EMERGENCY_COOLDOWN_SEC * 1000;
  for (const id of room.players.keys()) {
    sendRoleToEntry(room, id);
  }
}

function emitSystemChatInRoom(room: RoomRecord, text: string, now: number): void {
  const chatMsg: ChatMessage = {
    id: crypto.randomUUID(),
    playerId: 'system',
    playerName: 'Hệ thống K-8',
    colorId: 'amber',
    text: sanitizeChatText(text),
    timestamp: now,
  };
  room.chat.push(chatMsg);
  if (room.chat.length > MAX_CHAT_HISTORY) room.chat.shift();
  broadcast(room, { type: 'chat_message', message: chatMsg });
}

function emitPlayerChatInRoom(room: RoomRecord, sender: PlayerState, text: string, now: number): void {
  const isGhost = Boolean(sender.isDead);
  const chatMsg: ChatMessage = {
    id: crypto.randomUUID(),
    playerId: sender.id,
    playerName: sender.name,
    colorId: sender.colorId,
    text: sanitizeChatText(text),
    timestamp: now,
    ...(isGhost ? { isGhost: true } : {}),
  };
  if (isGhost) {
    for (const entry of room.players.values()) {
      if (entry.client && entry.state.isDead) {
        send(entry.client.ws, { type: 'chat_message', message: chatMsg });
      }
    }
    return;
  }
  room.chat.push(chatMsg);
  if (room.chat.length > MAX_CHAT_HISTORY) room.chat.shift();
  broadcast(room, { type: 'chat_message', message: chatMsg });
}

function emitBotChatInRoom(room: RoomRecord, bot: PlayerState, text: string, now: number): void {
  emitPlayerChatInRoom(room, bot, text, now);
}

function checkAndHandleMatchEndInRoom(room: RoomRecord, now: number, emergencyExpired = false): boolean {
  if (room.matchEnd) return true;
  const states = Array.from(room.players.values()).map((e) => e.state);
  const winner = evaluateMatchWinner(
    states,
    room.roles,
    emergencyExpired,
    now,
    room.gameMode,
    room.hazards.outbreak
  );
  if (!winner) return false;
  room.matchEnd = winner;
  room.meeting = null;
  room.emergency = null;
  broadcastSocialState(room);
  return true;
}

function sendInventoryToEntry(room: RoomRecord, playerId: string): void {
  const entry = room.players.get(playerId);
  if (!entry || !entry.client) return;
  send(entry.client.ws, {
    type: 'player_inventory',
    playerId,
    inventory: entry.state.inventory ?? [],
  });
}

function finishMeetingInRoom(room: RoomRecord, now: number): void {
  if (!room.meeting) return;
  const meetingDurationMs = Math.max(0, now - room.meeting.startedAt);
  const stateMap = new Map<string, PlayerState>();
  for (const [id, entry] of room.players) stateMap.set(id, entry.state);
  const result = resolveMeetingVotes(room.meeting, stateMap, room.roles, now);
  room.meeting = null;
  room.lastEjection = result;
  room.deadBodies = [];

  if (room.repairs.status === 'active') {
    room.repairs = { ...room.repairs, endsAt: room.repairs.endsAt + meetingDurationMs };
    broadcast(room, { type: 'repair_state', repairs: room.repairs });
  }
  if (room.emergency?.active) {
    room.emergency = { ...room.emergency, endsAt: room.emergency.endsAt + meetingDurationMs };
  }
  for (const [id, cd] of room.killCooldowns) {
    room.killCooldowns.set(id, Math.max(cd + meetingDurationMs, now + 8000));
  }

  if (result.ejectedId) {
    const ejected = room.players.get(result.ejectedId);
    if (ejected) {
      ejected.state.isDead = true;
      ejected.state.isMoving = false;
      ejected.state.vx = 0;
      ejected.state.vy = 0;
    }
    const roleNote = result.wasImpostor ? 'là SÁT NHÂN' : 'KHÔNG phải sát nhân';
    emitSystemChatInRoom(
      room,
      `${result.ejectedName} đã bị ném ra ngoài không gian (${roleNote}). Còn ${result.remainingImpostors} sát nhân!`,
      now
    );
  } else {
    emitSystemChatInRoom(room, 'Không có phiếu bầu nào. Không ai bị ném ra ngoài không gian.', now);
  }

  // Reopen all locked doors when voting ends so nobody gets trapped
  room.doorLocks = {};

  // Reposition ONLY living players; scatter bots slightly with random facing so they don't stand in a row
  let idx = 0;
  for (const entry of room.players.values()) {
    if (entry.state.isDead) continue;
    const spawn = SPAWN_POINTS[idx % SPAWN_POINTS.length];
    idx++;
    let tx = spawn.x;
    let ty = spawn.y;
    let facing = 0;
    if (entry.state.isBot) {
      const jx = Math.round(spawn.x + (Math.random() - 0.5) * 140);
      const jy = Math.round(spawn.y + (Math.random() - 0.5) * 90);
      if (isPositionClear(jx, jy, PLAYER_RADIUS)) {
        tx = jx;
        ty = jy;
      }
      facing = Math.random() * Math.PI * 2;
    }
    entry.state.x = tx;
    entry.state.y = ty;
    entry.state.vx = 0;
    entry.state.vy = 0;
    entry.state.facing = facing;
    entry.state.isMoving = false;
    entry.state.roomId = getRoomAtPoint(tx, ty);
    resetBotBrainInRoom(room, entry.state.id, tx, ty, now, true);
    send(entry.client?.ws, {
      type: 'player_vitals',
      playerId: entry.state.id,
      vitals: entry.state.vitals ?? createInitialVitals(),
      respawned: { x: tx, y: ty, toSpawn: true, afterMeeting: true },
    });
    broadcast(
      room,
      {
        type: 'player_moved',
        playerId: entry.state.id,
        x: tx,
        y: ty,
        vx: 0,
        vy: 0,
        facing,
        isMoving: false,
        roomId: entry.state.roomId,
      },
      entry.state.id
    );
  }

  const ended = checkAndHandleMatchEndInRoom(room, now, false);
  if (result.ejectedId) {
    removeDeadBotInRoom(room, result.ejectedId);
  }
  if (!ended) {
    broadcastSocialState(room);
    if (room.repairs.status !== 'failed' && room.botBrains.size > 0) {
      runBotStepForRoom(room, now, 0.16);
    }
  }
}

function performFullRestartInRoom(
  room: RoomRecord,
  now: number,
  nextMode?: GameMode,
  nextSettings?: Partial<RoomSettings>
): void {
  if (nextMode) {
    room.gameMode = safeGameMode(nextMode);
  }
  if (nextSettings) {
    room.settings = sanitizeRoomSettings(nextSettings, room.gameMode);
  } else if (nextMode) {
    room.settings = sanitizeRoomSettings(
      { ...getDefaultSettingsForMode(room.gameMode), ...DEFAULT_ROOM_SETTINGS, ...room.settings },
      room.gameMode
    );
  }
  room.matchStartedAt = now;
  room.pendingBotRefills = 0;
  room.repairs = createRepairRound(now, {
    roundNumber: 1,
    count: room.settings.faultsPerRound,
  });
  room.hazards = { ...createInitialHazards(now, room.gameMode, room.settings), mapScanRequired: true, faultsRevealedRound: 0 };
  room.deadBodies = [];
  room.doorLocks = {};
  room.lastVentAt.clear();
  room.emergency = null;
  room.meeting = null;
  room.lastEjection = null;
  room.matchEnd = null;
  room.chat = [];

  let idx = 0;
  for (const entry of room.players.values()) {
    const spawn = SPAWN_POINTS[idx % SPAWN_POINTS.length];
    idx++;
    entry.state.x = spawn.x;
    entry.state.y = spawn.y;
    entry.state.vx = 0;
    entry.state.vy = 0;
    entry.state.isMoving = false;
    entry.state.isDead = false;
    entry.state.roomId = getRoomAtPoint(spawn.x, spawn.y);
    entry.state.vitals = createInitialVitals();
    entry.state.inventory = [];
    entry.state.missionCombo = 0;
    entry.state.comboExpiresAt = 0;
    entry.state.currentTask = undefined;
    resetBotBrainInRoom(room, entry.state.id, spawn.x, spawn.y, now);
    send(entry.client?.ws, {
      type: 'player_vitals',
      playerId: entry.state.id,
      vitals: entry.state.vitals,
      respawned: { x: spawn.x, y: spawn.y, toSpawn: true },
    });
    sendInventoryToEntry(room, entry.state.id);
    broadcast(
      room,
      {
        type: 'player_moved',
        playerId: entry.state.id,
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        facing: 0,
        isMoving: false,
        roomId: entry.state.roomId,
      },
      entry.state.id
    );
  }

  assignMatchRolesInRoom(room, now);
  broadcast(room, { type: 'hazard_state', hazards: room.hazards });
  broadcast(room, { type: 'repair_state', repairs: room.repairs });
  broadcastSocialState(room);
}

function removeBotFromRoom(room: RoomRecord, botId: string): void {
  if (!room.players.delete(botId)) return;
  room.botBrains.delete(botId);
  room.roles.delete(botId);
  room.killCooldowns.delete(botId);
  room.lastVentAt.delete(botId);
  broadcast(room, { type: 'player_left', playerId: botId });
}

function yieldBotsForHumanInRoom(room: RoomRecord, now: number): PlayerRole {
  const { humans, bots } = getRoomCounts(room);
  const yieldCount = howManyBotsShouldYield(
    humans,
    bots,
    getTargetCrewCount(room.gameMode, room.settings.targetCrewCount)
  );
  if (yieldCount <= 0) return 'crew';

  let inheritedRole: PlayerRole = 'crew';
  const botIds = Array.from(room.botBrains.keys());
  for (let i = 0; i < yieldCount && i < botIds.length; i++) {
    const botId = botIds[botIds.length - 1 - i];
    if ((room.roles.get(botId) ?? 'crew') === 'impostor') inheritedRole = 'impostor';
    const botEntry = room.players.get(botId);
    if (botEntry && !botEntry.state.isDead) {
      emitBotChatInRoom(room, botEntry.state, pickRandomYieldMessage(), now);
    }
    removeBotFromRoom(room, botId);
  }
  return inheritedRole;
}

function spawnBotInRoom(room: RoomRecord, now: number, announce: boolean): void {
  if (room.players.size >= MAX_PLAYERS_PER_ROOM) return;
  const states = Array.from(room.players.values()).map((e) => e.state);
  const identity = pickBotIdentity(states);
  const spawn = pickOpenSpawn(room);
  const botId = `bot_${++room.botSeq}_${crypto.randomBytes(2).toString('hex')}`;

  const botState: PlayerState = {
    id: botId,
    name: identity.name,
    colorId: identity.colorId,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facing: 0,
    roomId: getRoomAtPoint(spawn.x, spawn.y),
    emote: null,
    emoteUntil: 0,
    isMoving: false,
    isBot: true,
    isDead: false,
    vitals: createInitialVitals(),
    inventory: [],
  };

  room.players.set(botId, { state: botState, client: null });
  room.roles.set(botId, 'crew');
  room.botBrains.set(
    botId,
    createBotBrain(
      botId,
      spawn.x,
      spawn.y,
      now,
      Math.random,
      false,
      pickBalancedSpecialty(room.botSeq)
    )
  );
  broadcast(room, { type: 'player_joined', player: botState });
  if (announce) {
    emitBotChatInRoom(room, botState, pickRandomGreeting(), now);
  }
}

function resetBotBrainInRoom(
  room: RoomRecord,
  playerId: string,
  x: number,
  y: number,
  now: number,
  immediate = false
): void {
  if (!room.botBrains.has(playerId)) return;
  room.botBrains.set(playerId, createBotBrain(playerId, x, y, now, Math.random, immediate));
}

function leaveCurrentRoom(client: ClientRecord): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players.delete(client.id);
  room.roles.delete(client.id);
  room.killCooldowns.delete(client.id);
  room.lastVentAt.delete(client.id);
  broadcast(room, { type: 'player_left', playerId: client.id });

  const { humans, bots } = getRoomCounts(room);
  if (humans === 0) {
    room.botBrains.clear();
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === client.id) {
    for (const [id, entry] of room.players) {
      if (!entry.state.isBot) {
        room.hostId = id;
        break;
      }
    }
  }

  const now = Date.now();
  if (!isRosterLockedInRoom(room, now)) {
    room.pendingBotRefills++;
    room.nextBotSpawnAt = now + BOT_REFILL_DELAY_MS;
  }
}

function joinRoomInternal(
  client: ClientRecord,
  room: RoomRecord,
  rawName: unknown,
  rawColor: unknown,
  isHost: boolean
): void {
  const now = Date.now();
  const inheritedRole = yieldBotsForHumanInRoom(room, now);

  const spawn = pickOpenSpawn(room);
  const name = sanitizePlayerName(typeof rawName === 'string' ? rawName : '');
  const colorId = safeColor(rawColor);

  const playerState: PlayerState = {
    id: client.id,
    name,
    colorId,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facing: 0,
    roomId: getRoomAtPoint(spawn.x, spawn.y),
    emote: null,
    emoteUntil: 0,
    isMoving: false,
    isBot: false,
    isDead: false,
    vitals: createInitialVitals(),
    inventory: [],
  };

  room.players.set(client.id, { state: playerState, client });
  room.roles.set(client.id, inheritedRole);
  if (inheritedRole === 'impostor') {
    room.killCooldowns.set(client.id, now + INITIAL_KILL_COOLDOWN_SEC * 1000);
  }
  client.roomCode = room.code;

  // Populate smart AI crewmates immediately for newly created rooms
  if (isHost && room.botBrains.size === 0) {
    const counts = getRoomCounts(room);
    const needed = howManyBotsToAdd(
      counts.humans,
      counts.bots,
      getTargetCrewCount(room.gameMode, room.settings.targetCrewCount)
    );
    for (let i = 0; i < needed; i++) {
      spawnBotInRoom(room, now, false);
    }
  }
  if (!room.rolesAssigned && room.players.size >= 2) {
    assignMatchRolesInRoom(room, now);
  }

  room.repairs = resolveRoundStatus(room.repairs, now);
  const myRole = room.roles.get(client.id) ?? 'crew';
  const mySpecialty = myRole === 'crew' ? room.specialties.get(client.id) : undefined;
  send(client.ws, {
    type: 'room_joined',
    roomCode: room.code,
    selfId: client.id,
    players: Array.from(room.players.values()).map((p) => p.state),
    chat: room.chat.slice(-MAX_CHAT_HISTORY),
    repairs: room.repairs,
    hazards: room.hazards,
    social: buildSocialForRecipient(room, client.id),
    role: myRole,
    fellowImpostorIds: getFellowImpostorIds(room, client.id),
    killCooldownUntil: myRole === 'impostor' ? room.killCooldowns.get(client.id) ?? 0 : 0,
    isHost,
    gameMode: room.gameMode,
    settings: room.settings,
    ...(mySpecialty ? { specialty: mySpecialty } : {}),
  });

  broadcast(room, { type: 'player_joined', player: playerState }, client.id);
  if (inheritedRole === 'impostor') {
    for (const id of room.players.keys()) sendRoleToEntry(room, id);
  }
  broadcastSocialState(room);
}

function isValidRtcSignal(raw: unknown): raw is RtcSignalPayload {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Record<string, unknown>;
  if (s.kind === 'offer' || s.kind === 'answer') {
    return typeof s.sdp === 'string' && s.sdp.length > 0 && s.sdp.length < 16000;
  }
  if (s.kind === 'ice') {
    return typeof s.candidate === 'object' && s.candidate !== null;
  }
  return false;
}

function handleClientMessage(client: ClientRecord, data: string): void {
  // Simple per-connection rate limit (max 90 msgs/sec to support smooth movement updates)
  const now = Date.now();
  if (now - client.lastMsgTime > 1000) {
    client.lastMsgTime = now;
    client.msgCount = 0;
  }
  client.msgCount++;
  if (client.msgCount > 90) return;

  let msg: ClientToServerMessage;
  try {
    msg = JSON.parse(data) as ClientToServerMessage;
  } catch {
    return;
  }
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

  switch (msg.type) {
    case 'create_room': {
      leaveCurrentRoom(client);
      const preferred =
        typeof msg.preferredCode === 'string' ? normalizeRoomCode(msg.preferredCode) : '';
      let code = preferred.length === 6 && !rooms.has(preferred) ? preferred : generateRoomCode();
      const gameMode = safeGameMode(msg.gameMode);
      const settings = sanitizeRoomSettings(msg.settings, gameMode);
      const room: RoomRecord = {
        code,
        hostId: client.id,
        players: new Map(),
        botBrains: new Map(),
        nextBotSpawnAt: 0,
        lastBotTickAt: now,
        botSeq: 0,
        matchStartedAt: now,
        pendingBotRefills: 0,
        chat: [],
        repairs: createRepairRound(now, { roundNumber: 1, count: settings.faultsPerRound }),
        hazards: { ...createInitialHazards(now, gameMode, settings), mapScanRequired: true, faultsRevealedRound: 0 },
        createdAt: now,
        roles: new Map(),
        killCooldowns: new Map(),
        lastVentAt: new Map(),
        deadBodies: [],
        doorLocks: {},
        emergency: null,
        emergencyCooldownUntil: now + INITIAL_EMERGENCY_COOLDOWN_SEC * 1000,
        meeting: null,
        lastEjection: null,
        matchEnd: null,
        rolesAssigned: false,
        gameMode,
        settings,
        specialties: new Map(),
        lastFlashlightDrainAt: 0,
      };
      rooms.set(code, room);
      joinRoomInternal(client, room, msg.name, msg.colorId, true);
      break;
    }

    case 'join_room': {
      const code = normalizeRoomCode(typeof msg.roomCode === 'string' ? msg.roomCode : '');
      if (code.length < 4) {
        send(client.ws, { type: 'error', message: 'Mã phòng không hợp lệ.' });
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        send(client.ws, {
          type: 'error',
          message: `Không tìm thấy phòng ${code}. Hãy kiểm tra lại mã hoặc tạo phòng mới.`,
        });
        return;
      }
      if (isRosterLockedInRoom(room, now)) {
        send(client.ws, {
          type: 'error',
          message: 'Phòng đã bắt đầu hơn 5 phút — tạm khóa nhận người mới cho đến khi 1 trong 2 phe thắng.',
        });
        return;
      }
      // Allow real humans to join when only AI bots fill remaining seats
      if (getRoomCounts(room).humans >= MAX_PLAYERS_PER_ROOM) {
        send(client.ws, {
          type: 'error',
          message: `Phòng ${code} đã đủ ${MAX_PLAYERS_PER_ROOM} người chơi.`,
        });
        return;
      }
      leaveCurrentRoom(client);
      joinRoomInternal(client, room, msg.name, msg.colorId, false);
      break;
    }

    case 'leave_room': {
      leaveCurrentRoom(client);
      break;
    }

    case 'move': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      if (room.meeting?.active && !entry.state.isDead) return;

      const clamped = clampToWalkable(Number(msg.x), Number(msg.y), entry.state.x, entry.state.y);
      const closedRooms = getClosedRoomSet(room.doorLocks, now);
      if (!entry.state.isDead && isBlockedByClosedDoor(clamped.x, clamped.y, PLAYER_RADIUS, closedRooms)) {
        return;
      }
      const vx = Number.isFinite(msg.vx) ? Math.max(-500, Math.min(500, Number(msg.vx))) : 0;
      const vy = Number.isFinite(msg.vy) ? Math.max(-500, Math.min(500, Number(msg.vy))) : 0;
      const facing = Number.isFinite(msg.facing) ? Number(msg.facing) : entry.state.facing;
      const isMoving = Boolean(msg.isMoving);
      const roomId = getRoomAtPoint(clamped.x, clamped.y);

      entry.state.x = clamped.x;
      entry.state.y = clamped.y;
      entry.state.vx = vx;
      entry.state.vy = vy;
      entry.state.facing = facing;
      entry.state.isMoving = isMoving;
      entry.state.roomId = roomId;

      if (isMoving && entry.state.vitals?.isSleeping) {
        entry.state.vitals = { ...entry.state.vitals, isSleeping: false };
        broadcast(room, {
          type: 'player_vitals',
          playerId: entry.state.id,
          vitals: entry.state.vitals,
        });
      }

      broadcast(
        room,
        {
          type: 'player_moved',
          playerId: client.id,
          x: clamped.x,
          y: clamped.y,
          vx,
          vy,
          facing,
          isMoving,
          roomId,
        },
        client.id
      );
      break;
    }

    case 'emote': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      if (typeof msg.emote !== 'string' || !VALID_EMOTES.has(msg.emote)) return;

      const emoteUntil = now + 2600;
      entry.state.emote = msg.emote;
      entry.state.emoteUntil = emoteUntil;

      broadcast(room, {
        type: 'player_emote',
        playerId: client.id,
        emote: msg.emote,
        emoteUntil,
      });
      break;
    }

    case 'chat': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!entryIsInRoom(room, client.id)) return;
      const entry = room!.players.get(client.id)!;
      const text = sanitizeChatText(typeof msg.text === 'string' ? msg.text : '');
      if (!text) return;
      emitPlayerChatInRoom(room!, entry.state, text, now);
      break;
    }

    case 'update_profile': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      entry.state.name = sanitizePlayerName(typeof msg.name === 'string' ? msg.name : '');
      entry.state.colorId = safeColor(msg.colorId);
      broadcast(room, {
        type: 'player_updated',
        playerId: client.id,
        name: entry.state.name,
        colorId: entry.state.colorId,
      });
      break;
    }

    case 'rtc_signal': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (typeof msg.targetId !== 'string' || !isValidRtcSignal(msg.signal)) return;
      // Room isolation: only signal peers in the same room!
      const target = room.players.get(msg.targetId);
      if (!target || !target.client) return;
      send(target.client.ws, {
        type: 'rtc_signal',
        fromId: client.id,
        signal: msg.signal,
      });
      break;
    }

    case 'repair_complete': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      if (typeof msg.stationId !== 'string' || msg.stationId.length === 0 || msg.stationId.length > 40) return;

      const prevStatus = room.repairs.status;
      if (prevStatus === 'failed') return;
      const wasEmergency = room.emergency?.active && room.emergency.stationId === msg.stationId;
      const res = markStationRepaired(room.repairs, msg.stationId, entry.state.name, now);
      room.repairs = res.round;
      if (wasEmergency) {
        room.emergency = null;
        emitSystemChatInRoom(room, `${entry.state.name} đã khắc phục thành công lỗi khẩn cấp!`, now);
        broadcastSocialState(room);
      }
      if (res.changed) {
        const combo = applyMissionCombo(entry.state, now);
        entry.state.missionCombo = combo.nextCombo;
        entry.state.comboExpiresAt = combo.comboExpiresAt;
        const roomName = getRoomById(REPAIR_STATION_MAP.get(msg.stationId)?.roomId)?.shortName ?? 'trạm';
        entry.state.currentTask = `Vừa sửa ${roomName}`;
        const isEngineer = entry.state.specialty === 'engineer';
        const engBonus = isEngineer ? 20 : 0;
        const saveTool = combo.toolSave || (isEngineer && Math.random() < 0.5);

        const wrench = getActiveItemByType(entry.state.inventory, 'repair_wrench');
        if (wrench) {
          if (!saveTool) {
            const c = consumeItemDurability(entry.state.inventory, wrench.id, 1);
            entry.state.inventory = c.inventory;
            sendInventoryToEntry(room, entry.state.id);
            if (c.brokeItem) {
              send(entry.client?.ws, {
                type: 'hazard_state',
                hazards: room.hazards,
                event: { id: crypto.randomUUID(), kind: 'item_broken', message: `${c.brokeItem.name} đã hỏng!`, timestamp: now },
              });
            }
          }
          const curV = entry.state.vitals ?? createInitialVitals();
          entry.state.vitals = { ...curV, stamina: Math.min(100, curV.stamina + 15) };
          room.hazards = {
            ...room.hazards,
            crewScore: room.hazards.crewScore + 30 + combo.bonusScore + engBonus,
          };
          send(entry.client?.ws, { type: 'player_vitals', playerId: entry.state.id, vitals: entry.state.vitals });
        } else if (combo.bonusScore > 0 || engBonus > 0) {
          room.hazards = {
            ...room.hazards,
            crewScore: room.hazards.crewScore + combo.bonusScore + engBonus,
          };
        }
        if (combo.nextCombo >= 2) {
          broadcast(room, {
            type: 'hazard_state',
            hazards: room.hazards,
            event: {
              id: crypto.randomUUID(),
              kind: 'combo_bonus',
              message: `${entry.state.name} chuỗi x${combo.nextCombo}! (+${combo.bonusScore} điểm · tăng tốc${combo.toolSave ? ' · bền công cụ' : ''})`,
              timestamp: now,
            },
          });
        }
        broadcast(room, {
          type: 'repair_state',
          repairs: room.repairs,
          lastFixed: { stationId: msg.stationId, playerName: entry.state.name },
        });
      } else if (prevStatus !== room.repairs.status) {
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
      }
      break;
    }

    case 'repair_start_round': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (!entryIsInRoom(room, client.id)) return;
      room.repairs = resolveRoundStatus(room.repairs, now);
      if (room.repairs.status !== 'failed') return;
      performFullRestartInRoom(room, now);
      break;
    }

    case 'restart_match': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || !entryIsInRoom(room, client.id)) return;
      if (!room.matchEnd && room.repairs.status !== 'failed') return;
      performFullRestartInRoom(room, now, msg.gameMode, msg.settings);
      break;
    }

    case 'craft_item': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      const itemType = msg.itemType as ItemType;
      if (!(itemType in ITEM_CATALOG)) return;
      const check = canCraftItem(room.hazards, entry.state.inventory, itemType);
      if (!check.ok) {
        if (check.reason) send(entry.client?.ws, { type: 'error', message: check.reason });
        return;
      }
      const cat = ITEM_CATALOG[itemType];
      room.hazards = applyRecipeCost(room.hazards, cat.cost);
      const added = addOrRefillInventoryItem(entry.state.inventory, itemType, now);
      entry.state.inventory = added.inventory;
      sendInventoryToEntry(room, entry.state.id);
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'item_crafted',
          message: `${entry.state.name} ${added.refilled ? 'đã nạp đầy độ bền' : 'đã chế tạo'} ${cat.shortName}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'use_item': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      if (typeof msg.itemId !== 'string') return;
      const vitals = entry.state.vitals ?? createInitialVitals();
      const used = useConsumableItem(entry.state.inventory, vitals, msg.itemId);
      if (!used.ok) {
        if (used.reason) send(entry.client?.ws, { type: 'error', message: used.reason });
        return;
      }
      entry.state.inventory = used.inventory;
      entry.state.vitals = used.vitals;
      sendInventoryToEntry(room, entry.state.id);
      send(entry.client?.ws, { type: 'player_vitals', playerId: entry.state.id, vitals: used.vitals });
      if (used.brokeItem) {
        send(entry.client?.ws, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: { id: crypto.randomUUID(), kind: 'item_broken', message: `${used.brokeItem.name} đã dùng hết!`, timestamp: now },
        });
      }
      break;
    }

    case 'repair_item': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      if (typeof msg.itemId !== 'string') return;
      const target = (entry.state.inventory ?? []).find((i) => i.id === msg.itemId);
      const check = canRepairInventoryItem(room.hazards, target);
      if (!check.ok || !target) {
        if (check.reason) send(entry.client?.ws, { type: 'error', message: check.reason });
        return;
      }
      const cat = ITEM_CATALOG[target.type];
      room.hazards = applyRecipeCost(room.hazards, cat.repairCost);
      entry.state.inventory = repairInventoryItem(entry.state.inventory, target.id).inventory;
      sendInventoryToEntry(room, entry.state.id);
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'item_crafted',
          message: `${entry.state.name} đã sửa độ bền ${cat.shortName}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'drop_item': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || typeof msg.itemId !== 'string') return;
      entry.state.inventory = removeInventoryItem(entry.state.inventory, msg.itemId);
      sendInventoryToEntry(room, entry.state.id);
      break;
    }

    case 'impostor_kill': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const killer = room.players.get(client.id)?.state;
      const target = typeof msg.targetId === 'string' ? room.players.get(msg.targetId)?.state : undefined;
      if (!killer || !target) return;
      const cd = room.killCooldowns.get(client.id) ?? 0;
      if (!canKillTarget(killer, target, room.roles, cd, now, Boolean(room.meeting?.active), Boolean(room.matchEnd))) {
        return;
      }
      target.isDead = true;
      target.isMoving = false;
      target.vx = 0;
      target.vy = 0;
      room.deadBodies.push(createDeadBody(target, now, crypto.randomBytes(2).toString('hex')));
      room.killCooldowns.set(client.id, now + KILL_COOLDOWN_SEC * 1000);
      const ended = checkAndHandleMatchEndInRoom(room, now, false);
      removeDeadBotInRoom(room, target.id);
      if (!ended) {
        broadcastSocialState(room);
      }
      break;
    }

    case 'toggle_door': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const actor = room.players.get(client.id)?.state;
      if (!actor || actor.isDead || room.matchEnd || room.meeting?.active) return;
      if ((room.roles.get(client.id) ?? 'crew') !== 'impostor') return;
      if (typeof msg.roomId !== 'string' || !VALID_ROOM_IDS.has(msg.roomId as RoomId)) return;
      const res = applyDoorToggle(room.doorLocks, msg.roomId as RoomId, Boolean(msg.closed), now);
      if (!res.ok) {
        if (res.reason) send(client.ws, { type: 'error', message: res.reason });
        return;
      }
      broadcastSocialState(room);
      break;
    }

    case 'vent_travel': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const actor = room.players.get(client.id)?.state;
      if (!actor) return;
      const fromVentId = typeof msg.fromVentId === 'string' ? msg.fromVentId : '';
      const toVentId = typeof msg.toVentId === 'string' ? msg.toVentId : '';
      const lastUsed = room.lastVentAt.get(client.id) ?? 0;
      const check = canUseVentTravel(
        actor,
        room.roles.get(client.id),
        fromVentId,
        toVentId,
        Boolean(room.meeting?.active),
        Boolean(room.matchEnd),
        lastUsed,
        now
      );
      if (!check.ok || !check.to) {
        if (check.reason) send(client.ws, { type: 'error', message: check.reason });
        return;
      }
      const dest = check.to;
      room.lastVentAt.set(client.id, now);
      actor.x = dest.x;
      actor.y = dest.y;
      actor.vx = 0;
      actor.vy = 0;
      actor.isMoving = false;
      actor.roomId = dest.roomId;
      send(client.ws, {
        type: 'vent_teleported',
        playerId: actor.id,
        x: dest.x,
        y: dest.y,
        roomId: dest.roomId,
        toVentId: dest.id,
      });
      broadcast(
        room,
        {
          type: 'player_moved',
          playerId: actor.id,
          x: dest.x,
          y: dest.y,
          vx: 0,
          vy: 0,
          facing: actor.facing,
          isMoving: false,
          roomId: dest.roomId,
        },
        actor.id
      );
      break;
    }

    case 'trigger_emergency': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const actor = room.players.get(client.id)?.state;
      if (!actor || actor.isDead || room.matchEnd || room.meeting?.active) return;
      if ((room.roles.get(client.id) ?? 'crew') !== 'impostor') return;
      if (room.emergency?.active) {
        send(client.ws, { type: 'error', message: 'Đang có lỗi khẩn cấp khác!' });
        return;
      }
      if (now < room.emergencyCooldownUntil) {
        const wait = Math.ceil((room.emergencyCooldownUntil - now) / 1000);
        send(client.ws, { type: 'error', message: `Lỗi khẩn cấp đang hồi chiêu (${wait}s).` });
        return;
      }
      const brokenIds = new Set(room.repairs.tasks.filter((t) => !t.fixed).map((t) => t.stationId));
      const em = createEmergencySabotage(now, brokenIds);
      room.emergency = em;
      room.emergencyCooldownUntil = now + EMERGENCY_COOLDOWN_SEC * 1000;
      const hasUnbroken = room.repairs.tasks.some((t) => t.stationId === em.stationId && !t.fixed);
      if (!hasUnbroken) {
        const st = REPAIR_STATION_MAP.get(em.stationId);
        if (st) {
          const kept = room.repairs.tasks.filter((t) => t.stationId !== em.stationId);
          room.repairs = {
            ...room.repairs,
            status: 'active',
            completedAt: undefined,
            nextRoundAt: undefined,
            savedRemainingMs: undefined,
            tasks: [
              ...kept,
              {
                stationId: st.id,
                roomId: st.roomId,
                type: st.defaultType,
                title: `KHẨN CẤP · ${FAULT_TYPE_META[st.defaultType].name}`,
                fixed: false,
                seed: Math.floor(Math.random() * 999999) + 77,
              },
            ],
          };
          broadcast(room, { type: 'repair_state', repairs: room.repairs });
        }
      }
      emitSystemChatInRoom(room, `CẢNH BÁO! ${em.label}. Phải sửa trong 60 giây!`, now);
      broadcastSocialState(room);
      break;
    }

    case 'report_body': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || room.gameMode !== 'classic') return;
      const reporter = room.players.get(client.id)?.state;
      if (!reporter || reporter.isDead || room.matchEnd || room.meeting?.active) return;
      const body = room.deadBodies.find((b) => b.id === msg.bodyId);
      if (!body || Math.hypot(reporter.x - body.x, reporter.y - body.y) > REPORT_RANGE + 20) return;
      room.meeting = startMeetingFromBody(reporter, body, now);
      room.deadBodies = [];
      for (const e of room.players.values()) {
        e.state.isMoving = false;
        e.state.vx = 0;
        e.state.vy = 0;
      }
      emitSystemChatInRoom(
        room,
        `${reporter.name} đã báo cáo phát hiện xác của ${body.victimName}! Cả đội họp bỏ phiếu!`,
        now
      );
      broadcastSocialState(room);
      break;
    }

    case 'cast_vote': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || room.gameMode !== 'classic' || !room.meeting?.active || room.matchEnd) return;
      const voter = room.players.get(client.id)?.state;
      const target = typeof msg.targetId === 'string' ? room.players.get(msg.targetId)?.state : undefined;
      if (!voter || voter.isDead || !target || target.isDead) return;
      if (room.meeting.votes[client.id]) return;
      room.meeting = { ...room.meeting, votes: { ...room.meeting.votes, [client.id]: msg.targetId } };
      const states = Array.from(room.players.values()).map((e) => e.state);
      if (allLivingPlayersVoted(room.meeting, states)) {
        finishMeetingInRoom(room, now);
      } else {
        broadcastSocialState(room);
      }
      break;
    }

    case 'mission_complete': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.repairs.status === 'failed') return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      if (typeof msg.missionId !== 'string') return;
      const mission = getMissionById(msg.missionId);
      if (!mission) return;

      // Infinite repeatable missions: only enforce cooldown if mission explicitly defines > 0
      if (mission.cooldownSec > 0) {
        const readyAt = room.hazards.missionCooldowns[mission.id] ?? 0;
        if (now < readyAt) return;
      }

      const costCheck = checkMissionResourceCost(room.hazards, mission.type, now);
      if (!costCheck.ok) {
        if (costCheck.reason) {
          send(entry.client?.ws, { type: 'error', message: costCheck.reason });
        }
        return;
      }

      let hz: ShipHazardState = applyMissionResourceDelta({ ...room.hazards }, mission.type, now);
      let repairsChanged = false;
      let eventKind: 'shield_recharged' | 'asteroid_defeated' | 'mission_done' = 'mission_done';
      let eventMessage = `${entry.state.name} hoàn thành: ${mission.shortName}!`;

      // Apply personal survival stat refills (Máu, Độ no, Thể lực, Thuốc kháng virus)
      const currentVitals = entry.state.vitals ?? createInitialVitals();
      let updatedVitals = applyMissionRewardsToVitals(currentVitals, mission.type);
      if (entry.state.specialty === 'medic' && mission.type === 'heal') {
        const healGain = Math.max(0, updatedVitals.hp - currentVitals.hp);
        updatedVitals = { ...updatedVitals, hp: Math.min(100, currentVitals.hp + Math.round(healGain * 1.5)) };
      }
      entry.state.vitals = updatedVitals;
      send(entry.client?.ws, {
        type: 'player_vitals',
        playerId: entry.state.id,
        vitals: updatedVitals,
      });

      const combo = applyMissionCombo(entry.state, now);
      entry.state.missionCombo = combo.nextCombo;
      entry.state.comboExpiresAt = combo.comboExpiresAt;
      entry.state.currentTask = mission.shortName;
      const isMechanic = entry.state.specialty === 'mechanic';

      switch (mission.type) {
        case 'recharge_shield':
          hz = rechargeShieldLayer({ ...hz, crewScore: hz.crewScore + 70 });
          eventKind = 'shield_recharged';
          eventMessage = `${entry.state.name} dùng 1 Tinh thể nạp khiên (${hz.shieldHitsLeft}/${hz.maxShieldLayers * hz.hitsPerLayer} lần chắn)!`;
          break;
        case 'shoot_asteroids': {
          const def = defeatNearestAsteroid(hz);
          if (def.defeated) {
            hz = def.state;
            eventKind = 'asteroid_defeated';
            eventMessage = `${entry.state.name} đã bắn tan ${def.defeated.label}!`;
          } else {
            hz = { ...hz, crewScore: hz.crewScore + 65 };
            eventMessage = `${entry.state.name} bắn tập thiên thạch (+65 điểm)!`;
          }
          break;
        }
        case 'dodge_asteroids': {
          const def = defeatNearestAsteroid(hz);
          if (def.defeated) {
            hz = def.state;
            eventKind = 'asteroid_defeated';
            eventMessage = `${entry.state.name} đã né gọn ${def.defeated.label}!`;
          } else {
            hz = { ...hz, crewScore: hz.crewScore + 80 };
            eventMessage = `${entry.state.name} giữ vững quỹ đạo an toàn (+80 điểm)!`;
          }
          break;
        }
        case 'cook':
          hz = { ...hz, crewScore: hz.crewScore + 100 };
          eventMessage = `${entry.state.name} dùng 1 Lương thực nấu bữa nóng!`;
          break;
        case 'heal':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 90,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 6),
          };
          eventMessage = `${entry.state.name} dùng 1 Bộ y tế sơ cứu (+6% O₂)!`;
          break;
        case 'oxygen_garden':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 75,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 16),
          };
          eventMessage = `${entry.state.name} tạo thêm ô xi từ Phòng thiên (+16% O₂)!`;
          break;
        case 'ammo_reload':
          hz = { ...hz, crewScore: hz.crewScore + 60 };
          eventMessage = `${entry.state.name} chế tạo thêm 12 đạn cho ụ pháo!`;
          break;
        case 'reactor_boost':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 90,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 8),
          };
          room.repairs = addBonusTime(room.repairs, 10);
          repairsChanged = true;
          eventMessage = `${entry.state.name} dùng 1 Dầu tăng áp lò phản ứng (+10s, +8% O₂)!`;
          break;
        case 'power_balance':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 80,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 8),
          };
          eventMessage = `${entry.state.name} cân bằng nguồn điện (+8% O₂)!`;
          break;
        case 'map_scan': {
          const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 90 });
          hz = rev.state;
          eventMessage =
            rev.revealedCount > 0
              ? `${entry.state.name} đã định vị ${rev.revealedCount} ổ virus trên bản đồ!`
              : `${entry.state.name} hoàn tất quét radar toàn tàu (+90 điểm)!`;
          break;
        }
        case 'sanitize':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 70,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 8),
          };
          eventMessage = `${entry.state.name} khử khuẩn xong (+15 Máu, +8% O₂)!`;
          break;
        case 'rest_briefing':
          hz = { ...hz, crewScore: hz.crewScore + 65 };
          eventMessage = `${entry.state.name} nghỉ ngơi hồi phục thể lực & máu!`;
          break;
        case 'lounge_coffee':
          hz = { ...hz, crewScore: hz.crewScore + 65 };
          eventMessage = `${entry.state.name} pha cà phê hồi thể lực & độ no!`;
          break;
        case 'turbine_tune':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 75,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 6),
          };
          eventMessage = `${entry.state.name} dùng 1 Dầu chỉnh tuabin phụ (+6% O₂)!`;
          break;
        case 'craft_antivirus': {
          const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 85 });
          hz = rev.state;
          eventMessage = `${entry.state.name} dùng 1 Tinh thể pha 3 bình thuốc kháng virus${rev.revealedCount > 0 ? ' & lộ ổ dịch!' : '!'}`;
          break;
        }
        case 'sort_cargo':
          hz = { ...hz, crewScore: hz.crewScore + 80 };
          eventMessage = `${entry.state.name} mở kiện tiếp tế (+8 đạn, +1 Lương, +1 Y tế, +1 Thuốc)!`;
          break;
        case 'hydro_harvest':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 80,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 14),
          };
          eventMessage = `${entry.state.name} thu hoạch rau thủy canh (+1 Lương thực, +14% O₂)!`;
          break;
        case 'gym_workout':
          hz = { ...hz, crewScore: hz.crewScore + 75 };
          eventMessage = `${entry.state.name} tập thể lực xong (+50 thể lực, +22 máu)!`;
          break;
        case 'comms_decode': {
          const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 85 });
          hz = rev.state;
          room.repairs = addBonusTime(room.repairs, 10);
          repairsChanged = true;
          eventMessage =
            rev.revealedCount > 0
              ? `${entry.state.name} giải mã tín hiệu, lộ vị trí ${rev.revealedCount} ổ virus (+10s)!`
              : `${entry.state.name} giải mã tín hiệu liên lạc (+85 điểm, +10s)!`;
          break;
        }
        case 'collect_asteroid': {
          const drill = getActiveItemByType(entry.state.inventory, 'mining_drill');
          const mechExtra = isMechanic ? 1 : 0;
          const r = hz.resources ?? { rawOre: 0, crystals: 0, engineOil: 0, supplyCrates: 0, rations: 0, medkits: 0 };
          if (drill) {
            if (!combo.toolSave) {
              const c = consumeItemDurability(entry.state.inventory, drill.id, 1);
              entry.state.inventory = c.inventory;
              sendInventoryToEntry(room, entry.state.id);
            }
            hz = { ...hz, crewScore: hz.crewScore + 70, resources: { ...r, rawOre: Math.min(30, r.rawOre + 2 + mechExtra) } };
            eventMessage = `${entry.state.name} dùng Khoan TT thu +${5 + mechExtra} Quặng thiên thạch thô!`;
          } else {
            hz = {
              ...hz,
              crewScore: hz.crewScore + 55,
              ...(mechExtra > 0 ? { resources: { ...r, rawOre: Math.min(30, r.rawOre + mechExtra) } } : {}),
            };
            eventMessage = `${entry.state.name} thu thập +${3 + mechExtra} Quặng thiên thạch thô!`;
          }
          break;
        }
        case 'receive_supply':
          hz = { ...hz, crewScore: hz.crewScore + 60 };
          eventMessage = `${entry.state.name} nhận hàng tàu tiếp tế (+2 Kiện, +2 Lương, +2 Y tế)!`;
          break;
        case 'refine_ore': {
          const r = hz.resources ?? { rawOre: 0, crystals: 0, engineOil: 0, supplyCrates: 0, rations: 0, medkits: 0 };
          hz = {
            ...hz,
            crewScore: hz.crewScore + 70,
            ...(isMechanic
              ? {
                  resources: {
                    ...r,
                    crystals: Math.min(30, r.crystals + 1),
                    engineOil: Math.min(30, r.engineOil + 1),
                  },
                }
              : {}),
          };
          eventMessage = isMechanic
            ? `${entry.state.name} (Thợ máy) điều chế quặng → +3 Tinh thể, +3 Dầu, +6 Đạn!`
            : `${entry.state.name} điều chế quặng → +2 Tinh thể, +2 Dầu, +6 Đạn!`;
          break;
        }
        case 'observe_stars': {
          const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 75 });
          hz = rev.state;
          eventMessage = `${entry.state.name} quan sát bầu trời tại Đài thiên văn (+75đ)!`;
          break;
        }
        case 'sleep_pod_check':
          hz = { ...hz, crewScore: hz.crewScore + 60, oxygenLevel: Math.min(100, hz.oxygenLevel + 4) };
          eventMessage = `${entry.state.name} kiểm tra khoang ngủ đông (+60đ, +4% O₂)!`;
          break;
        case 'assemble_drone':
          hz = { ...hz, crewScore: hz.crewScore + 80 };
          eventMessage = `${entry.state.name} lắp ráp robot tại Xưởng cơ khí (+1 Kiện, +3 Đạn)!`;
          break;
        case 'archive_data':
          hz = { ...hz, crewScore: hz.crewScore + 80 };
          room.repairs = addBonusTime(room.repairs, 8);
          repairsChanged = true;
          eventMessage = `${entry.state.name} sao lưu hộp đen (+80đ, +8s)!`;
          break;
        case 'purify_water':
          hz = { ...hz, crewScore: hz.crewScore + 75, oxygenLevel: Math.min(100, hz.oxygenLevel + 14) };
          eventMessage = `${entry.state.name} lọc nước sinh khí (+75đ, +14% O₂)!`;
          break;
        case 'shuttle_prep':
          hz = { ...hz, crewScore: hz.crewScore + 85 };
          eventMessage = `${entry.state.name} hoàn tất chuyến trinh sát con thoi (+2 Quặng, +1 TT)!`;
          break;
      }

      if (combo.bonusScore > 0) {
        hz = { ...hz, crewScore: hz.crewScore + combo.bonusScore };
        eventMessage += ` · Chuỗi x${combo.nextCombo} (+${combo.bonusScore}đ)`;
      }

      room.hazards = hz;
      if (repairsChanged) {
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
      }
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: eventKind,
          message: eventMessage,
          timestamp: now,
        },
      });
      break;
    }

    case 'spray_antivirus': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.repairs.status === 'failed') return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead) return;
      const targetKind = msg.targetKind === 'nest' ? 'nest' : msg.targetKind === 'zombie' ? 'zombie' : null;
      if (!targetKind || typeof msg.targetId !== 'string') return;

      const vitals = entry.state.vitals ?? createInitialVitals();
      const weapon = getBestAntiZombieWeapon(entry.state.inventory);
      if (!weapon && vitals.antivirusCharges <= 0) {
        send(entry.client?.ws, {
          type: 'error',
          message: 'Hết thuốc/vũ khí! Mở Kho đồ [I] để chế tạo hoặc tới phòng Kháng virus.',
        });
        return;
      }

      const dmg = weapon ? ITEM_CATALOG[weapon.type].damage ?? 1 : 1;
      const range = weapon ? ITEM_CATALOG[weapon.type].range ?? 145 : 145;
      const res = applyAntivirusSpray(room.hazards, entry.state.x, entry.state.y, targetKind, msg.targetId, range, dmg);
      if (!res.ok) return;

      room.hazards = res.state;
      let brokeMsg = '';
      if (weapon) {
        const c = consumeItemDurability(entry.state.inventory, weapon.id, 1);
        entry.state.inventory = c.inventory;
        sendInventoryToEntry(room, entry.state.id);
        if (c.brokeItem) brokeMsg = ` (${c.brokeItem.name} đã hỏng!)`;
      } else {
        const nextVitals = { ...vitals, antivirusCharges: Math.max(0, vitals.antivirusCharges - 1) };
        entry.state.vitals = nextVitals;
        send(entry.client?.ws, {
          type: 'player_vitals',
          playerId: entry.state.id,
          vitals: nextVitals,
        });
      }

      const roomLabel = res.roomId ? getRoomById(res.roomId)?.shortName ?? res.roomId : '';
      let kind: 'nest_damaged' | 'nest_destroyed' | 'outbreak_cleared' | 'mission_done' = 'mission_done';
      let message = `${entry.state.name} tiêu diệt 1 zombie! (+50 điểm)${brokeMsg}`;

      if (res.outcome === 'zombie_damaged') {
        message = `${entry.state.name} bắn trúng zombie (-${dmg} HP)${brokeMsg}`;
      } else if (res.outcome === 'nest_damaged') {
        kind = 'nest_damaged';
        message = `${entry.state.name} tấn công ổ virus${roomLabel ? ` tại ${roomLabel}` : ''} (-${dmg} HP)${brokeMsg}`;
      } else if (res.outcome === 'nest_destroyed') {
        kind = res.outbreakCleared ? 'outbreak_cleared' : 'nest_destroyed';
        message = res.outbreakCleared
          ? `${entry.state.name} đã tiêu diệt ổ virus cuối cùng! Đại dịch đã bị dập tắt!`
          : `${entry.state.name} đã tiêu diệt 1 ổ virus${roomLabel ? ` tại ${roomLabel}` : ''}! (+180 điểm)${brokeMsg}`;
      } else if (res.outbreakCleared) {
        kind = 'outbreak_cleared';
        message = `${entry.state.name} đã tiêu diệt zombie cuối cùng! Tàu K-8 an toàn!`;
      }

      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind,
          message,
          timestamp: now,
        },
      });
      if (res.outbreakCleared && room.gameMode === 'zombie') {
        checkAndHandleMatchEndInRoom(room, now, false);
      }
      break;
    }

    case 'trigger_asteroid': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.repairs.status === 'failed') return;
      if (!entryIsInRoom(room, client.id)) return;
      if (room.hazards.asteroids.length >= 4) return;
      const res = spawnIncomingAsteroid(room.hazards, now);
      room.hazards = res.state;
      broadcast(room, { type: 'hazard_state', hazards: room.hazards });
      break;
    }

    case 'place_defense': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      const kind: DefenseKind = msg.kind === 'turret' ? 'turret' : 'barricade';
      const roomId = typeof msg.roomId === 'string' && VALID_ROOM_IDS.has(msg.roomId as RoomId) ? (msg.roomId as RoomId) : entry.state.roomId;
      if (!roomId) return;
      const check = canPlaceDefense(room.hazards, kind);
      if (!check.ok) {
        if (check.reason) send(entry.client?.ws, { type: 'error', message: check.reason });
        return;
      }
      const roomInfo = getRoomById(roomId);
      const px = Number.isFinite(msg.x) ? Number(msg.x) : roomInfo?.waypointX ?? entry.state.x;
      const py = Number.isFinite(msg.y) ? Number(msg.y) : roomInfo?.waypointY ?? entry.state.y;
      room.hazards = placeShipDefense(room.hazards, kind, roomId, px, py, entry.state.name, crypto.randomUUID());
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'defense_placed',
          message: `${entry.state.name} đã dựng ${kind === 'turret' ? 'Ụ súng tự động' : 'Rào chắn'} tại ${roomInfo?.shortName ?? roomId}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'activate_fog': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      const roomId = typeof msg.roomId === 'string' && VALID_ROOM_IDS.has(msg.roomId as RoomId) ? (msg.roomId as RoomId) : entry.state.roomId;
      if (!roomId) return;
      const check = canActivateFog(room.hazards, roomId);
      if (!check.ok) {
        if (check.reason) send(entry.client?.ws, { type: 'error', message: check.reason });
        return;
      }
      room.hazards = activateDisinfectFog(room.hazards, roomId, entry.state.name, now, crypto.randomUUID());
      const roomInfo = getRoomById(roomId);
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'fog_activated',
          message: `${entry.state.name} kích hoạt phun sương khử trùng tại ${roomInfo?.shortName ?? roomId}! (Zombie chậm 58%)`,
          timestamp: now,
        },
      });
      break;
    }

    case 'upgrade_ship': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      const upgradeKey = msg.upgrade as keyof ShipUpgrades;
      if (!(upgradeKey in UPGRADE_CATALOG)) return;
      const check = canPurchaseUpgrade(room.hazards, upgradeKey);
      if (!check.ok) {
        if (check.reason) send(entry.client?.ws, { type: 'error', message: check.reason });
        return;
      }
      room.hazards = applyUpgradePurchase(room.hazards, upgradeKey);
      const meta = UPGRADE_CATALOG[upgradeKey];
      const lv = room.hazards.upgrades?.[upgradeKey] ?? 1;
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'upgrade_done',
          message: `${entry.state.name} đã nâng cấp ${meta.name} lên Cấp ${lv}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'send_ping': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      const roomId = typeof msg.roomId === 'string' && VALID_ROOM_IDS.has(msg.roomId as RoomId) ? (msg.roomId as RoomId) : entry.state.roomId;
      if (!roomId) return;
      const validKinds = new Set<MapPingKind>(['zombie', 'need_oil', 'on_my_way', 'help']);
      const kind: MapPingKind = validKinds.has(msg.kind as MapPingKind) ? (msg.kind as MapPingKind) : 'help';
      const roomInfo = getRoomById(roomId);
      const px = Number.isFinite(msg.x) ? Number(msg.x) : roomInfo?.waypointX ?? entry.state.x;
      const py = Number.isFinite(msg.y) ? Number(msg.y) : roomInfo?.waypointY ?? entry.state.y;
      const ping = createMapPing(kind, roomId, entry.state, now, crypto.randomUUID(), px, py);
      const existing = pruneExpiredPings(room.hazards.pings, now).slice(-4);
      room.hazards = { ...room.hazards, pings: [...existing, ping] };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'ping_sent',
          message: `${entry.state.name}: ${ping.label} (${roomInfo?.shortName ?? roomId})`,
          timestamp: now,
        },
      });
      break;
    }

    case 'weld_breach': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      if (typeof msg.breachId !== 'string') return;
      const welded = weldHullBreach(room.hazards, entry.state.x, entry.state.y, msg.breachId);
      if (!welded.ok) {
        send(client.ws, { type: 'error', message: welded.reason });
        return;
      }
      room.hazards = welded.state;
      const rn = getRoomById(welded.welded.roomId)?.shortName ?? welded.welded.roomId;
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'breach_welded',
          message: `${entry.state.name} đã hàn kín vết nứt tại ${rn}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'scan_map': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      if (entry.state.roomId !== 'map_room') return;
      if (room.hazards.faultsRevealedRound === room.repairs.roundNumber) return;
      room.hazards = {
        ...room.hazards,
        faultsRevealedRound: room.repairs.roundNumber,
        faultsRevealedAt: now,
      };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'map_scanned',
          message: `${entry.state.name} đã quét bản đồ tại Phòng bản đồ — lộ toàn bộ vị trí lỗi!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'toggle_sleep': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      const curV = entry.state.vitals ?? createInitialVitals();
      const wantSleep = typeof msg.sleeping === 'boolean' ? msg.sleeping : !curV.isSleeping;
      if (wantSleep && !isSleepRoom(entry.state.roomId)) {
        send(client.ws, {
          type: 'error',
          message: 'Hãy vào Phòng ngủ hoặc Khoang ngủ đông để ngủ nghỉ!',
        });
        return;
      }
      entry.state.vitals = { ...curV, isSleeping: wantSleep };
      if (wantSleep) {
        entry.state.isMoving = false;
        entry.state.vx = 0;
        entry.state.vy = 0;
      }
      broadcast(room, {
        type: 'player_vitals',
        playerId: entry.state.id,
        vitals: entry.state.vitals,
      });
      break;
    }

    case 'helm_combat_event': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      if (msg.kind === 'enemy_destroyed' || msg.kind === 'asteroid_cleared') {
        const curRes = room.hazards.resources;
        const loot = msg.loot ?? {};
        const addScore = Math.max(0, Math.min(250, Math.round(Number(msg.score) || 0)));
        room.hazards = {
          ...room.hazards,
          crewScore: room.hazards.crewScore + addScore,
          defeatedCount: room.hazards.defeatedCount + (msg.kind === 'asteroid_cleared' ? 1 : 0),
          ammoCount: Math.min(99, room.hazards.ammoCount + Math.max(0, Math.min(6, loot.ammo ?? 0))),
          resources: {
            ...curRes,
            rawOre: Math.min(99, curRes.rawOre + Math.max(0, Math.min(4, loot.rawOre ?? 0))),
            crystals: Math.min(99, curRes.crystals + Math.max(0, Math.min(3, loot.crystals ?? 0))),
            engineOil: Math.min(99, curRes.engineOil + Math.max(0, Math.min(3, loot.engineOil ?? 0))),
            supplyCrates: Math.min(99, curRes.supplyCrates + Math.max(0, Math.min(3, loot.supplyCrates ?? 0))),
          },
        };
        broadcast(room, { type: 'hazard_state', hazards: room.hazards });
      } else if (msg.kind === 'ship_hit') {
        if (room.hazards.shieldHitsLeft > 0) {
          const nextHits = Math.max(0, room.hazards.shieldHitsLeft - 1);
          room.hazards = {
            ...room.hazards,
            shieldHitsLeft: nextHits,
            shieldLayers: computeShieldLayers(nextHits, room.hazards.hitsPerLayer),
            blockedCount: room.hazards.blockedCount + 1,
          };
          broadcast(room, {
            type: 'hazard_state',
            hazards: room.hazards,
            event: {
              id: crypto.randomUUID(),
              kind: 'shield_block',
              message: 'Lá chắn đã đỡ đòn tấn công!',
              timestamp: now,
            },
          });
        } else {
          const crackCount = 3 + (Math.random() < 0.5 ? 1 : 0);
          const br = spawnHullBreaches(room.hazards, now, crackCount, 'enemy_ship');
          room.hazards = { ...br.state, impactCount: br.state.impactCount + 1 };
          broadcast(room, {
            type: 'hazard_state',
            hazards: room.hazards,
            event: {
              id: crypto.randomUUID(),
              kind: 'hull_breach',
              message: `Tàu trúng đạn không khiên! Nứt ${br.spawned.length} chỗ — O₂ đang cạn rất nhanh!`,
              timestamp: now,
            },
          });
        }
      }
      break;
    }
  }
}

function entryIsInRoom(room: RoomRecord | undefined, playerId: string): boolean {
  return Boolean(room && room.players.has(playerId));
}

function runBotStepForRoom(room: RoomRecord, now: number, dtSec: number): void {
  if (room.botBrains.size === 0) return;
  const stateMap = new Map<string, PlayerState>();
  for (const [id, entry] of room.players) {
    stateMap.set(id, entry.state);
  }

  const closedRooms = getClosedRoomSet(room.doorLocks, now);
  const actions = tickCrewBots(room.botBrains, stateMap, room.repairs, room.hazards, now, dtSec, Math.random, {
    roles: room.roles,
    deadBodies: room.deadBodies,
    doorLocks: room.doorLocks,
    closedRooms,
    emergency: room.emergency,
    emergencyCooldownUntil: room.emergencyCooldownUntil,
    killCooldowns: room.killCooldowns,
    lastVentAt: room.lastVentAt,
    meeting: room.meeting,
    matchEnded: Boolean(room.matchEnd),
    gameMode: room.gameMode,
  });
  for (const action of actions) {
    const botEntry = room.players.get(action.botId);
    if (!botEntry) continue;

    if (action.type === 'move') {
      const clamped = clampToWalkable(action.x, action.y, botEntry.state.x, botEntry.state.y);
      const roomId = getRoomAtPoint(clamped.x, clamped.y);
      botEntry.state.x = clamped.x;
      botEntry.state.y = clamped.y;
      botEntry.state.vx = action.vx;
      botEntry.state.vy = action.vy;
      botEntry.state.facing = action.facing;
      botEntry.state.isMoving = action.isMoving;
      botEntry.state.roomId = roomId;
      broadcast(room, {
        type: 'player_moved',
        playerId: action.botId,
        x: clamped.x,
        y: clamped.y,
        vx: action.vx,
        vy: action.vy,
        facing: action.facing,
        isMoving: action.isMoving,
        roomId,
      });
    } else if (action.type === 'emote') {
      const emoteUntil = now + 2600;
      botEntry.state.emote = action.emote;
      botEntry.state.emoteUntil = emoteUntil;
      broadcast(room, {
        type: 'player_emote',
        playerId: action.botId,
        emote: action.emote,
        emoteUntil,
      });
    } else if (action.type === 'chat') {
      emitBotChatInRoom(room, botEntry.state, action.text, now);
    } else if (action.type === 'repair_complete') {
      const prevStatus = room.repairs.status;
      const res = markStationRepaired(room.repairs, action.stationId, botEntry.state.name, now);
      room.repairs = res.round;
      if (res.changed) {
        broadcast(room, {
          type: 'repair_state',
          repairs: room.repairs,
          lastFixed: { stationId: action.stationId, playerName: botEntry.state.name },
        });
      } else if (prevStatus !== room.repairs.status) {
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
      }
    } else if (action.type === 'mission_complete') {
      const mission = getMissionById(action.missionId);
      if (!mission) continue;
      if (!checkMissionResourceCost(room.hazards, mission.type, now).ok) continue;
      botEntry.state.vitals = applyMissionRewardsToVitals(
        botEntry.state.vitals ?? createInitialVitals(),
        mission.type
      );
      let hz: ShipHazardState = applyMissionResourceDelta({ ...room.hazards }, mission.type, now);
      let repairsChanged = false;
      let eventMessage = `${botEntry.state.name} hoàn thành: ${mission.shortName}!`;
      let eventKind: 'shield_recharged' | 'asteroid_defeated' | 'mission_done' = 'mission_done';
      switch (mission.type) {
        case 'recharge_shield':
          hz = rechargeShieldLayer({ ...hz, crewScore: hz.crewScore + 70 });
          eventKind = 'shield_recharged';
          eventMessage = `${botEntry.state.name} dùng 1 Tinh thể nạp khiên (${hz.shieldHitsLeft}/${hz.maxShieldLayers * hz.hitsPerLayer} lần chắn)!`;
          break;
        case 'shoot_asteroids': {
          const def = defeatNearestAsteroid(hz);
          hz = def.defeated ? def.state : { ...hz, crewScore: hz.crewScore + 65 };
          if (def.defeated) {
            eventKind = 'asteroid_defeated';
            eventMessage = `${botEntry.state.name} đã bắn tan ${def.defeated.label}!`;
          }
          break;
        }
        case 'dodge_asteroids': {
          const def = defeatNearestAsteroid(hz);
          hz = def.defeated ? def.state : { ...hz, crewScore: hz.crewScore + 80 };
          if (def.defeated) {
            eventKind = 'asteroid_defeated';
            eventMessage = `${botEntry.state.name} đã né gọn ${def.defeated.label}!`;
          }
          break;
        }
        case 'oxygen_garden':
          hz = { ...hz, crewScore: hz.crewScore + 75, oxygenLevel: Math.min(100, hz.oxygenLevel + 16) };
          eventMessage = `${botEntry.state.name} tạo thêm ô xi (+16% O₂)!`;
          break;
        case 'hydro_harvest':
          hz = { ...hz, crewScore: hz.crewScore + 80, oxygenLevel: Math.min(100, hz.oxygenLevel + 14) };
          eventMessage = `${botEntry.state.name} thu hoạch rau thủy canh (+1 Lương, +14% O₂)!`;
          break;
        case 'ammo_reload':
          hz = { ...hz, crewScore: hz.crewScore + 60 };
          eventMessage = `${botEntry.state.name} nạp thêm 12 đạn cho ụ pháo!`;
          break;
        case 'collect_asteroid':
          hz = { ...hz, crewScore: hz.crewScore + 55 };
          eventMessage = `${botEntry.state.name} thu thập +3 Quặng thiên thạch thô!`;
          break;
        case 'receive_supply':
          hz = { ...hz, crewScore: hz.crewScore + 60 };
          eventMessage = `${botEntry.state.name} nhận hàng tàu tiếp tế (+2 Kiện, +2 Lương, +2 Y tế)!`;
          break;
        case 'refine_ore':
          hz = { ...hz, crewScore: hz.crewScore + 70 };
          eventMessage = `${botEntry.state.name} điều chế quặng → +2 Tinh thể, +2 Dầu, +6 Đạn!`;
          break;
        case 'map_scan':
        case 'comms_decode':
        case 'craft_antivirus': {
          const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 85 });
          hz = rev.state;
          if (mission.type === 'comms_decode') {
            room.repairs = addBonusTime(room.repairs, 10);
            repairsChanged = true;
          }
          break;
        }
        case 'reactor_boost':
          hz = { ...hz, crewScore: hz.crewScore + 90, oxygenLevel: Math.min(100, hz.oxygenLevel + 8) };
          room.repairs = addBonusTime(room.repairs, 10);
          repairsChanged = true;
          break;
        case 'observe_stars': {
          const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 75 });
          hz = rev.state;
          eventMessage = `${botEntry.state.name} quan sát bầu trời tại Đài thiên văn (+75đ)!`;
          break;
        }
        case 'sleep_pod_check':
          hz = { ...hz, crewScore: hz.crewScore + 60, oxygenLevel: Math.min(100, hz.oxygenLevel + 4) };
          eventMessage = `${botEntry.state.name} kiểm tra khoang ngủ đông (+60đ, +4% O₂)!`;
          break;
        case 'assemble_drone':
          hz = { ...hz, crewScore: hz.crewScore + 80 };
          eventMessage = `${botEntry.state.name} lắp ráp robot tại Xưởng cơ khí (+1 Kiện, +3 Đạn)!`;
          break;
        case 'archive_data':
          hz = { ...hz, crewScore: hz.crewScore + 80 };
          room.repairs = addBonusTime(room.repairs, 8);
          repairsChanged = true;
          eventMessage = `${botEntry.state.name} sao lưu hộp đen (+80đ, +8s)!`;
          break;
        case 'purify_water':
          hz = { ...hz, crewScore: hz.crewScore + 75, oxygenLevel: Math.min(100, hz.oxygenLevel + 14) };
          eventMessage = `${botEntry.state.name} lọc nước sinh khí (+75đ, +14% O₂)!`;
          break;
        case 'shuttle_prep':
          hz = { ...hz, crewScore: hz.crewScore + 85 };
          eventMessage = `${botEntry.state.name} hoàn tất chuyến trinh sát con thoi (+2 Quặng, +1 TT)!`;
          break;
        default:
          hz = { ...hz, crewScore: hz.crewScore + 70 };
          break;
      }
      room.hazards = hz;
      if (repairsChanged) broadcast(room, { type: 'repair_state', repairs: room.repairs });
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: { id: crypto.randomUUID(), kind: eventKind, message: eventMessage, timestamp: now },
      });
    } else if (action.type === 'spray_antivirus') {
      const curV = botEntry.state.vitals ?? createInitialVitals();
      const weapon = getBestAntiZombieWeapon(botEntry.state.inventory);
      if (!weapon && curV.antivirusCharges <= 0) continue;
      const dmg = weapon ? ITEM_CATALOG[weapon.type].damage ?? 1 : 1;
      const range = weapon ? ITEM_CATALOG[weapon.type].range ?? 145 : 145;
      const res = applyAntivirusSpray(room.hazards, botEntry.state.x, botEntry.state.y, action.targetKind, action.targetId, range, dmg);
      if (!res.ok) continue;
      room.hazards = res.state;
      if (weapon) {
        botEntry.state.inventory = consumeItemDurability(botEntry.state.inventory, weapon.id, 1).inventory;
      } else {
        botEntry.state.vitals = { ...curV, antivirusCharges: Math.max(0, curV.antivirusCharges - 1) };
      }
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: res.outbreakCleared ? 'outbreak_cleared' : res.outcome === 'nest_destroyed' ? 'nest_destroyed' : 'mission_done',
          message: `${botEntry.state.name} đã tấn công mục tiêu dịch bệnh!`,
          timestamp: now,
        },
      });
      if (res.outbreakCleared && room.gameMode === 'zombie') {
        checkAndHandleMatchEndInRoom(room, now, false);
      }
    } else if (action.type === 'craft_item') {
      const check = canCraftItem(room.hazards, botEntry.state.inventory, action.itemType);
      if (!check.ok) continue;
      const cat = ITEM_CATALOG[action.itemType];
      room.hazards = applyRecipeCost(room.hazards, cat.cost);
      botEntry.state.inventory = addOrRefillInventoryItem(botEntry.state.inventory, action.itemType, now).inventory;
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'item_crafted',
          message: `${botEntry.state.name} đã chế tạo ${cat.shortName}!`,
          timestamp: now,
        },
      });
    } else if (action.type === 'use_item') {
      const curV = botEntry.state.vitals ?? createInitialVitals();
      const used = useConsumableItem(botEntry.state.inventory, curV, action.itemId);
      if (!used.ok) continue;
      botEntry.state.inventory = used.inventory;
      botEntry.state.vitals = used.vitals;
    } else if (action.type === 'weld_breach') {
      const welded = weldHullBreach(room.hazards, botEntry.state.x, botEntry.state.y, action.breachId);
      if (!welded.ok) continue;
      room.hazards = welded.state;
      broadcast(room, { type: 'hazard_state', hazards: room.hazards });
    } else if (action.type === 'scan_map') {
      if (room.hazards.faultsRevealedRound === room.repairs.roundNumber) continue;
      room.hazards = {
        ...room.hazards,
        faultsRevealedRound: room.repairs.roundNumber,
        faultsRevealedAt: now,
      };
      broadcast(room, { type: 'hazard_state', hazards: room.hazards });
    } else if (action.type === 'sleep') {
      const curV = botEntry.state.vitals ?? createInitialVitals();
      if (action.sleeping && !isSleepRoom(botEntry.state.roomId)) continue;
      botEntry.state.vitals = { ...curV, isSleeping: action.sleeping };
      if (action.sleeping) {
        botEntry.state.isMoving = false;
        botEntry.state.vx = 0;
        botEntry.state.vy = 0;
      }
      broadcast(room, {
        type: 'player_vitals',
        playerId: botEntry.state.id,
        vitals: botEntry.state.vitals,
      });
    } else if (action.type === 'impostor_kill') {
      const target = room.players.get(action.targetId)?.state;
      if (!target) continue;
      const cd = room.killCooldowns.get(action.botId) ?? 0;
      if (!canKillTarget(botEntry.state, target, room.roles, cd, now, Boolean(room.meeting?.active), Boolean(room.matchEnd))) continue;
      target.isDead = true;
      target.isMoving = false;
      target.vx = 0;
      target.vy = 0;
      room.deadBodies.push(createDeadBody(target, now, crypto.randomBytes(2).toString('hex')));
      room.killCooldowns.set(action.botId, now + KILL_COOLDOWN_SEC * 1000);
      const ended = checkAndHandleMatchEndInRoom(room, now, false);
      removeDeadBotInRoom(room, target.id);
      if (!ended) broadcastSocialState(room);
    } else if (action.type === 'toggle_door') {
      if ((room.roles.get(action.botId) ?? 'crew') !== 'impostor') continue;
      if (applyDoorToggle(room.doorLocks, action.roomId, action.closed, now).ok) {
        broadcastSocialState(room);
      }
    } else if (action.type === 'vent_travel') {
      const check = canUseVentTravel(
        botEntry.state,
        room.roles.get(action.botId),
        action.fromVentId,
        action.toVentId,
        Boolean(room.meeting?.active),
        Boolean(room.matchEnd),
        room.lastVentAt.get(action.botId) ?? 0,
        now
      );
      if (!check.ok || !check.to) continue;
      const dest = check.to;
      room.lastVentAt.set(action.botId, now);
      botEntry.state.x = dest.x;
      botEntry.state.y = dest.y;
      botEntry.state.vx = 0;
      botEntry.state.vy = 0;
      botEntry.state.isMoving = false;
      botEntry.state.roomId = dest.roomId;
      resetBotBrainInRoom(room, action.botId, dest.x, dest.y, now, true);
      broadcast(room, {
        type: 'player_moved',
        playerId: action.botId,
        x: dest.x,
        y: dest.y,
        vx: 0,
        vy: 0,
        facing: botEntry.state.facing,
        isMoving: false,
        roomId: dest.roomId,
      });
    } else if (action.type === 'trigger_emergency') {
      if ((room.roles.get(action.botId) ?? 'crew') !== 'impostor') continue;
      if (room.emergency?.active || now < room.emergencyCooldownUntil) continue;
      const brokenIds = new Set(room.repairs.tasks.filter((t) => !t.fixed).map((t) => t.stationId));
      const em = createEmergencySabotage(now, brokenIds);
      room.emergency = em;
      room.emergencyCooldownUntil = now + EMERGENCY_COOLDOWN_SEC * 1000;
      const hasUnbroken = room.repairs.tasks.some((t) => t.stationId === em.stationId && !t.fixed);
      if (!hasUnbroken) {
        const st = REPAIR_STATION_MAP.get(em.stationId);
        if (st) {
          const kept = room.repairs.tasks.filter((t) => t.stationId !== em.stationId);
          room.repairs = {
            ...room.repairs,
            status: 'active',
            completedAt: undefined,
            nextRoundAt: undefined,
            savedRemainingMs: undefined,
            tasks: [
              ...kept,
              {
                stationId: st.id,
                roomId: st.roomId,
                type: st.defaultType,
                title: `KHẨN CẤP · ${FAULT_TYPE_META[st.defaultType].name}`,
                fixed: false,
                seed: Math.floor(Math.random() * 999999) + 77,
              },
            ],
          };
          broadcast(room, { type: 'repair_state', repairs: room.repairs });
        }
      }
      emitSystemChatInRoom(room, `CẢNH BÁO! ${em.label}. Phải sửa trong 60 giây!`, now);
      broadcastSocialState(room);
    } else if (action.type === 'report_body') {
      if (room.gameMode !== 'classic') continue;
      if (botEntry.state.isDead || room.meeting?.active || room.matchEnd) continue;
      const body = room.deadBodies.find((b) => b.id === action.bodyId);
      if (!body) continue;
      room.meeting = startMeetingFromBody(botEntry.state, body, now);
      room.deadBodies = [];
      for (const e of room.players.values()) {
        e.state.isMoving = false;
        e.state.vx = 0;
        e.state.vy = 0;
      }
      emitSystemChatInRoom(
        room,
        `${botEntry.state.name} đã báo cáo phát hiện xác của ${body.victimName}! Cả đội họp bỏ phiếu!`,
        now
      );
      broadcastSocialState(room);
    } else if (action.type === 'cast_vote') {
      if (botEntry.state.isDead || !room.meeting?.active || room.matchEnd) continue;
      const target = room.players.get(action.targetId)?.state;
      if (!target || target.isDead || room.meeting.votes[action.botId]) continue;
      room.meeting = { ...room.meeting, votes: { ...room.meeting.votes, [action.botId]: action.targetId } };
      const states = Array.from(room.players.values()).map((e) => e.state);
      if (allLivingPlayersVoted(room.meeting, states)) {
        finishMeetingInRoom(room, now);
      } else {
        broadcastSocialState(room);
      }
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = normalizeRoomCode(String(req.params.code ?? ''));
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false });
      return;
    }
    res.json({
      exists: true,
      code: room.code,
      playerCount: room.players.size,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      full: getRoomCounts(room).humans >= MAX_PLAYERS_PER_ROOM,
    });
  });

  const server = http.createServer(app);

  // WebSocket server handling both room sync & WebRTC P2P signaling
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 24 * 1024,
  });

  const aliveMap = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (ws) => {
    const client: ClientRecord = {
      id: crypto.randomUUID().slice(0, 12),
      ws,
      roomCode: null,
      lastMsgTime: Date.now(),
      msgCount: 0,
    };
    aliveMap.set(ws, true);

    ws.on('pong', () => {
      aliveMap.set(ws, true);
    });

    ws.on('message', (raw) => {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      handleClientMessage(client, text);
    });

    ws.on('close', () => {
      leaveCurrentRoom(client);
    });

    ws.on('error', () => {
      leaveCurrentRoom(client);
    });
  });

  // Heartbeat to prune dead mobile/dropped connections cleanly
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveMap.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveMap.set(ws, false);
      ws.ping();
    }
  }, 25000);

  // Authoritative 1s sweep: repair deadline, asteroid/shield hits, virus outbreaks, zombies, and vitals
  const repairSweep = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.matchEnd) continue;
      if (tickDoorLocks(room.doorLocks, now)) {
        broadcastSocialState(room);
      }
      if (room.meeting?.active) {
        if (now >= room.meeting.endsAt) {
          finishMeetingInRoom(room, now);
        }
        continue;
      }
      if (room.emergency?.active && now >= room.emergency.endsAt) {
        checkAndHandleMatchEndInRoom(room, now, true);
        continue;
      }
      if (room.repairs.status === 'active') {
        const nextRep = resolveRoundStatus(room.repairs, now);
        if (nextRep.status !== room.repairs.status) {
          room.repairs = nextRep;
          broadcast(room, { type: 'repair_state', repairs: room.repairs });
        }
      } else if (shouldAutoStartNextRound(room.repairs, now)) {
        room.repairs = createNextRepairRound(room.repairs, now);
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
      }

      // Freeze hazards, zombies, and survival drift after defeat
      if (room.repairs.status === 'failed') continue;

      const hzTick = advanceShipHazards(room.hazards, now);
      let hzChanged =
        hzTick.spawned.length > 0 ||
        hzTick.blocked.length > 0 ||
        hzTick.impacted.length > 0;
      room.hazards = hzTick.state;

      // Gentle O2 drift (faster when virus nests contaminate air!)
      const activeNestCount = room.hazards.outbreak?.nests.length ?? 0;
      const o2Drift = 0.22 + activeNestCount * 0.24;
      const prevO2Int = Math.round(room.hazards.oxygenLevel);
      room.hazards = {
        ...room.hazards,
        oxygenLevel: Math.max(0, Math.round((room.hazards.oxygenLevel - o2Drift) * 10) / 10),
      };
      if (Math.round(room.hazards.oxygenLevel) !== prevO2Int) {
        hzChanged = true;
      }

      const prevPowerInt = Math.round(room.hazards.powerLevel ?? 100);
      const pwTick = tickShipPower(room.hazards, 1);
      room.hazards = pwTick.state;
      if (Math.round(room.hazards.powerLevel ?? 100) !== prevPowerInt) {
        hzChanged = true;
      }

      const prevPhase = room.hazards.dayClock?.phase;
      const dayTick = tickDayClock(room.hazards.dayClock, 1);
      room.hazards = { ...room.hazards, dayClock: dayTick.clock };
      if (
        dayTick.dayRolledOver ||
        dayTick.clock.phase !== prevPhase ||
        Math.floor(dayTick.clock.hour * 4) % 2 === 0
      ) {
        hzChanged = true;
      }
      if (pwTick.turnedOff) {
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'power_outage',
            message: 'MẤT ĐIỆN! Hết Dầu động cơ — tầm nhìn bị thu hẹp! Hãy điều chế Dầu tại Phòng điều chế!',
            timestamp: now,
          },
        });
        hzChanged = false;
      } else if (pwTick.turnedOn) {
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'power_restored',
            message: 'Đã có điện trở lại! Hệ thống chiếu sáng toàn tàu hoạt động bình thường.',
            timestamp: now,
          },
        });
        hzChanged = false;
      }

      if (hzTick.blocked.length > 0) {
        const last = hzTick.blocked[hzTick.blocked.length - 1];
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'shield_block',
            message: `Khiên đã chắn ${last.label}! Còn ${room.hazards.shieldHitsLeft}/${room.hazards.maxShieldLayers * room.hazards.hitsPerLayer} lần chắn.`,
            timestamp: now,
          },
        });
        hzChanged = false;
      }

      if (hzTick.impacted.length > 0) {
        let totalAdded = 0;
        let spawnedOutbreak = false;
        for (let i = 0; i < hzTick.impacted.length; i++) {
          const sp = spawnImpactFaults(room.repairs, now);
          room.repairs = sp.round;
          totalAdded += sp.added.length;

          const ob = maybeSpawnOutbreakNest(room.hazards, now);
          room.hazards = ob.state;
          if (ob.spawnedNest) spawnedOutbreak = true;
        }
        const crackCount = 3 + (Math.random() < 0.5 ? 1 : 0);
        const br = spawnHullBreaches(room.hazards, now, crackCount, 'asteroid');
        room.hazards = br.state;
        const brCount = br.spawned.length;
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: spawnedOutbreak ? 'outbreak_started' : 'asteroid_impact',
            message: spawnedOutbreak
              ? `Thiên thạch va vào tàu (+${totalAdded} lỗi, nứt ${brCount} chỗ O₂) và phát tán Ổ VIRUS!`
              : `Thiên thạch va vào tàu! +${totalAdded} lỗi & nứt ${brCount} chỗ đang xì O₂ rất nhanh!`,
            timestamp: now,
          },
        });
        hzChanged = false;
      }

      // Tick virus nests summoning, leveling, spreading & zombies chasing players
      const playerList = Array.from(room.players.values()).map((p) => p.state).filter((p) => !p.isDead);
      const closedRoomsNow = getClosedRoomSet(room.doorLocks, now);
      const obTick = tickOutbreakAndZombies(
        room.hazards,
        playerList,
        now,
        1,
        Math.random,
        room.gameMode,
        closedRoomsNow
      );
      if (
        obTick.zombiePrepTriggered ||
        obTick.leveledUpNests.length > 0 ||
        obTick.spreadNests.length > 0 ||
        obTick.newlySpawnedZombies > 0 ||
        obTick.attacks.length > 0 ||
        obTick.bashedRooms.length > 0 ||
        obTick.brokenDefenses.length > 0 ||
        obTick.turretShots.length > 0 ||
        (room.hazards.outbreak?.zombies.length ?? 0) > 0 ||
        (room.hazards.outbreak?.acidPools?.length ?? 0) > 0 ||
        (room.hazards.outbreak?.fogZones?.length ?? 0) > 0
      ) {
        room.hazards = obTick.state;
        hzChanged = true;
      }

      if (obTick.bashedRooms.length > 0) {
        let doorChanged = false;
        for (const rid of obTick.bashedRooms) {
          if (room.doorLocks[rid]) {
            delete room.doorLocks[rid];
            doorChanged = true;
          }
        }
        if (doorChanged) broadcastSocialState(room);
        const rn = getRoomById(obTick.bashedRooms[0])?.shortName ?? obTick.bashedRooms[0];
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'door_bashed',
            message: `Zombie Tăng đã húc gãy cửa phòng ${rn}!`,
            timestamp: now,
          },
        });
        hzChanged = false;
      }

      if (obTick.brokenDefenses.length > 0) {
        const def = obTick.brokenDefenses[0];
        const rn = getRoomById(def.roomId)?.shortName ?? def.roomId;
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'defense_broken',
            message: `${def.kind === 'turret' ? 'Ụ súng' : 'Rào chắn'} tại ${rn} đã bị phá hủy!`,
            timestamp: now,
          },
        });
        hzChanged = false;
      }

      if (room.hazards.pings && room.hazards.pings.length > 0) {
        const activePings = pruneExpiredPings(room.hazards.pings, now);
        if (activePings.length !== room.hazards.pings.length) {
          room.hazards = { ...room.hazards, pings: activePings };
          hzChanged = true;
        }
      }

      if (room.hazards.powerOutage && now - room.lastFlashlightDrainAt >= 3000) {
        room.lastFlashlightDrainAt = now;
        for (const entry of room.players.values()) {
          if (entry.state.isDead) continue;
          const fl = getActiveItemByType(entry.state.inventory, 'flashlight');
          if (fl) {
            const c = consumeItemDurability(entry.state.inventory, fl.id, 1);
            entry.state.inventory = c.inventory;
            sendInventoryToEntry(room, entry.state.id);
            if (c.brokeItem && entry.client) {
              send(entry.client.ws, {
                type: 'hazard_state',
                hazards: room.hazards,
                event: { id: crypto.randomUUID(), kind: 'item_broken', message: `${c.brokeItem.name} đã hết pin!`, timestamp: now },
              });
            }
          }
        }
      }

      if (obTick.zombiePrepTriggered) {
        const originNest = room.hazards.outbreak?.nests[0];
        const rn = originNest ? getRoomById(originNest.roomId)?.shortName ?? originNest.roomId : 'tàu';
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'zombie_prep_over',
            message: `HẾT GIỜ CHUẨN BỊ! Ổ ZOMBIE CẤP 5 xuất hiện tại ${rn}!`,
            timestamp: now,
          },
        });
        hzChanged = false;
      } else if (obTick.spreadNests.length > 0) {
        const s = obTick.spreadNests[0];
        const rn = getRoomById(s.roomId)?.shortName ?? s.roomId;
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'nest_spread',
            message: `Ổ zombie đã lan sang ${rn} (Lv.${s.level})!`,
            timestamp: now,
          },
        });
        hzChanged = false;
      } else if (obTick.leveledUpNests.length > 0) {
        const lv = obTick.leveledUpNests[0];
        const rn = getRoomById(lv.roomId)?.shortName ?? lv.roomId;
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'nest_leveled_up',
            message: `Ổ zombie tại ${rn} tăng lên CẤP ${lv.level}!`,
            timestamp: now,
          },
        });
        hzChanged = false;
      }

      // Apply zombie bites to players
      for (const atk of obTick.attacks) {
        const entry = room.players.get(atk.playerId);
        if (!entry || entry.state.isDead) continue;
        let dmg = atk.damage;
        const armor = getActiveItemByType(entry.state.inventory, 'nano_shield');
        if (armor) {
          dmg = Math.max(1, Math.round(atk.damage * 0.4));
          entry.state.inventory = consumeItemDurability(entry.state.inventory, armor.id, 1).inventory;
          sendInventoryToEntry(room, entry.state.id);
        }
        const curV = entry.state.vitals ?? createInitialVitals();
        const nextHp = Math.max(0, curV.hp - dmg);
        if (nextHp <= 0) {
          if (room.gameMode === 'zombie') {
            entry.state.isDead = true;
            entry.state.isMoving = false;
            entry.state.vx = 0;
            entry.state.vy = 0;
            room.deadBodies.push(createDeadBody(entry.state, now, crypto.randomBytes(2).toString('hex')));
            const ended = checkAndHandleMatchEndInRoom(room, now, false);
            removeDeadBotInRoom(room, entry.state.id);
            if (!ended) broadcastSocialState(room);
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'player_respawn',
                message: `${entry.state.name} đã bị zombie hạ gục!`,
                timestamp: now,
              },
            });
            hzChanged = false;
          } else {
            entry.state.x = MEDBAY_RESPAWN_POINT.x;
            entry.state.y = MEDBAY_RESPAWN_POINT.y;
            entry.state.roomId = 'medbay';
            resetBotBrainInRoom(room, entry.state.id, MEDBAY_RESPAWN_POINT.x, MEDBAY_RESPAWN_POINT.y, now);
            entry.state.vitals = {
              hp: 75,
              hunger: 65,
              stamina: 75,
              antivirusCharges: Math.max(curV.antivirusCharges, 1),
            };
            send(entry.client?.ws, {
              type: 'player_vitals',
              playerId: entry.state.id,
              vitals: entry.state.vitals,
              respawned: { ...MEDBAY_RESPAWN_POINT },
            });
            broadcast(room, {
              type: 'player_moved',
              playerId: entry.state.id,
              x: MEDBAY_RESPAWN_POINT.x,
              y: MEDBAY_RESPAWN_POINT.y,
              vx: 0,
              vy: 0,
              facing: 0,
              isMoving: false,
              roomId: 'medbay',
            }, entry.state.id);
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'player_respawn',
                message: `${entry.state.name} bị zombie hạ gục, đã đưa về Phòng khám!`,
                timestamp: now,
              },
            });
            hzChanged = false;
          }
        } else {
          entry.state.vitals = { ...curV, hp: nextHp };
          send(entry.client?.ws, {
            type: 'player_vitals',
            playerId: entry.state.id,
            vitals: entry.state.vitals,
          });
          send(entry.client?.ws, {
            type: 'hazard_state',
            hazards: room.hazards,
            event: {
              id: crypto.randomUUID(),
              kind: 'zombie_hit',
              message: `Bạn bị zombie tấn công (-${dmg} máu)${armor ? ' · Giáp giảm 60%' : ''}!`,
              timestamp: now,
            },
          });
        }
      }

      // Tick gentle survival drift (hunger, stamina, low O2, starvation, sleep)
      for (const entry of room.players.values()) {
        if (entry.state.isDead) continue;
        const curV = entry.state.vitals ?? createInitialVitals();
        const dr = tickPlayerVitals(curV, room.hazards.oxygenLevel, entry.state.isMoving, 1);
        const sleptVitals = tickPlayerSleep(
          dr.vitals,
          isSleepRoom(entry.state.roomId),
          1,
          dayTick.clock,
          dayTick.dayRolledOver
        );
        entry.state.vitals = sleptVitals;
        if (dr.needsRespawn) {
          entry.state.x = MEDBAY_RESPAWN_POINT.x;
          entry.state.y = MEDBAY_RESPAWN_POINT.y;
          entry.state.roomId = 'medbay';
          resetBotBrainInRoom(room, entry.state.id, MEDBAY_RESPAWN_POINT.x, MEDBAY_RESPAWN_POINT.y, now);
          send(entry.client?.ws, {
            type: 'player_vitals',
            playerId: entry.state.id,
            vitals: sleptVitals,
            respawned: { ...MEDBAY_RESPAWN_POINT },
          });
          broadcast(room, {
            type: 'player_moved',
            playerId: entry.state.id,
            x: MEDBAY_RESPAWN_POINT.x,
            y: MEDBAY_RESPAWN_POINT.y,
            vx: 0,
            vy: 0,
            facing: 0,
            isMoving: false,
            roomId: 'medbay',
          }, entry.state.id);
        } else if (
          Math.floor(curV.hp) !== Math.floor(sleptVitals.hp) ||
          Math.floor(curV.hunger) !== Math.floor(sleptVitals.hunger) ||
          Math.floor(curV.stamina) !== Math.floor(sleptVitals.stamina) ||
          Boolean(curV.isSleeping) !== Boolean(sleptVitals.isSleeping) ||
          Math.floor((curV.sleepHoursToday ?? 0) * 4) !== Math.floor((sleptVitals.sleepHoursToday ?? 0) * 4) ||
          Math.floor(curV.sleepDebtHours ?? 0) !== Math.floor(sleptVitals.sleepDebtHours ?? 0)
        ) {
          broadcast(room, {
            type: 'player_vitals',
            playerId: entry.state.id,
            vitals: sleptVitals,
          });
        }
      }

      if (hzChanged) {
        broadcast(room, { type: 'hazard_state', hazards: room.hazards });
      }
    }
  }, 1000);

  // Smooth AI crewmate simulation tick for WS fallback rooms (200ms / 5 Hz)
  const botSweep = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.repairs.status === 'failed' || room.matchEnd) continue;
      const dtSec = Math.max(0.05, Math.min(0.4, (now - room.lastBotTickAt) / 1000));
      room.lastBotTickAt = now;

      const { humans, bots } = getRoomCounts(room);
      if (humans === 0) continue;

      if (
        !isRosterLockedInRoom(room, now) &&
        room.pendingBotRefills > 0 &&
        howManyBotsToAdd(humans, bots, getTargetCrewCount(room.gameMode, room.settings.targetCrewCount)) > 0 &&
        now >= room.nextBotSpawnAt
      ) {
        room.pendingBotRefills = Math.max(0, room.pendingBotRefills - 1);
        spawnBotInRoom(room, now, true);
        room.nextBotSpawnAt = now + BOT_REFILL_DELAY_MS;
      }

      runBotStepForRoom(room, now, dtSec);
    }
  }, 200);

  server.on('close', () => {
    clearInterval(heartbeat);
    clearInterval(repairSweep);
    clearInterval(botSweep);
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
