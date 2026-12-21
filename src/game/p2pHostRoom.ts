import {
  BOT_REFILL_DELAY_MS,
  BOT_TICK_INTERVAL_MS,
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
} from '../shared/crewAi';
import { getMissionById } from '../shared/missions';
import {
  clampToWalkable,
  getRoomAtPoint,
  isBlockedByClosedDoor,
  isPositionClear,
  sanitizeChatText,
  sanitizePlayerName,
} from '../shared/physics';
import { canUseVentTravel } from '../shared/vents';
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
} from '../shared/repairs';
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
} from '../shared/shipHazards';
import {
  isSleepRoom,
  tickDayClock,
  tickPlayerSleep,
} from '../shared/dayNight';
import { SPAWN_POINTS, getRoomById } from '../shared/shipLayout';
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
} from '../shared/socialDeduction';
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
} from '../shared/inventory';
import {
  DEFAULT_ROOM_SETTINGS,
  PING_DURATION_MS,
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
} from '../shared/enhancements';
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
  type ServerToClientMessage,
  type ShipHazardState,
  type ShipUpgrades,
  type SocialState,
} from '../shared/types';

const VALID_GAME_MODES = new Set<GameMode>(['classic', 'survival', 'zombie']);
function safeGameMode(raw: unknown): GameMode {
  return typeof raw === 'string' && VALID_GAME_MODES.has(raw as GameMode)
    ? (raw as GameMode)
    : 'classic';
}

const VALID_COLORS = new Set(SUIT_COLORS.map((c) => c.id));
const VALID_EMOTES = new Set<EmoteId>(EMOTES.map((e) => e.id));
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
const MAX_CHAT_HISTORY = 40;

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function safeColor(raw: unknown): string {
  if (typeof raw === 'string' && VALID_COLORS.has(raw)) return raw;
  return SUIT_COLORS[0].id;
}

export interface HostRoomTransport {
  sendTo: (playerId: string, msg: ServerToClientMessage) => void;
  broadcast: (msg: ServerToClientMessage, excludeId?: string) => void;
}

interface RateRecord {
  lastMsgTime: number;
  msgCount: number;
}

/**
 * Browser-side authoritative room simulation for Host-Authoritative WebRTC P2P.
 * Reuses the exact shared physics, repairs, missions, hazards, outbreak, AI, and
 * social-deduction logic as server.ts so rooms work on static hosts (Vercel,
 * Netlify, GitHub Pages) with zero backend server and zero Firebase writes.
 */
export class P2PHostRoom {
  readonly code: string;
  readonly hostId: string;
  private players = new Map<string, PlayerState>();
  private rates = new Map<string, RateRecord>();
  private botBrains = new Map<string, BotBrainState>();
  private chat: ChatMessage[] = [];
  private repairs: RepairRoundState;
  private hazards: ShipHazardState;
  private transport: HostRoomTransport;
  private sweepTimer: number | null = null;
  private botTimer: number | null = null;
  private lastBotTickAt = 0;
  private nextBotSpawnAt = 0;
  private botSeq = 0;
  private matchStartedAt: number;
  private pendingBotRefills = 0;

  // Social deduction authoritative state (roles stay strictly secret!)
  private roles = new Map<string, PlayerRole>();
  private killCooldowns = new Map<string, number>();
  private lastVentAt = new Map<string, number>();
  private deadBodies: DeadBody[] = [];
  private doorLocks: Partial<Record<RoomId, DoorLockEntry>> = {};
  private emergency: EmergencySabotageState | null = null;
  private emergencyCooldownUntil = 0;
  private meeting: MeetingState | null = null;
  private lastEjection: EjectionResult | null = null;
  private matchEnd: MatchEndState | null = null;
  private rolesAssigned = false;
  private gameMode: GameMode;
  private settings: RoomSettings;
  private specialties = new Map<string, CrewSpecialty>();
  private lastFlashlightDrainAt = 0;

  constructor(
    code: string,
    hostId: string,
    transport: HostRoomTransport,
    now = Date.now(),
    gameMode: GameMode = 'classic',
    settings?: Partial<RoomSettings>
  ) {
    this.code = code;
    this.hostId = hostId;
    this.transport = transport;
    this.matchStartedAt = now;
    this.gameMode = safeGameMode(gameMode);
    this.settings = sanitizeRoomSettings(settings, this.gameMode);
    this.repairs = createRepairRound(now, {
      roundNumber: 1,
      count: this.settings.faultsPerRound,
    });
    this.hazards = { ...createInitialHazards(now, this.gameMode, this.settings), mapScanRequired: true, faultsRevealedRound: 0 };
    this.emergencyCooldownUntil = now + INITIAL_EMERGENCY_COOLDOWN_SEC * 1000;
  }

  private isRosterLocked(now: number): boolean {
    return !this.matchEnd && now - this.matchStartedAt >= ROSTER_LOCK_DURATION_MS;
  }

  /**
   * Removes a dead AI bot from the active room roster so only its corpse (DeadBody)
   * remains on the ship floor. Never triggers a replacement bot spawn.
   */
  private removeDeadBotIfBot(playerId: string): void {
    const p = this.players.get(playerId);
    if (!p || !p.isBot || !p.isDead) return;
    this.players.delete(playerId);
    this.rates.delete(playerId);
    this.botBrains.delete(playerId);
    this.roles.delete(playerId);
    this.killCooldowns.delete(playerId);
    this.lastVentAt.delete(playerId);
    this.transport.broadcast({ type: 'player_left', playerId });
  }

  start(): void {
    if (this.sweepTimer === null) {
      this.sweepTimer = window.setInterval(() => this.tick(Date.now()), 1000);
    }
    if (this.botTimer === null) {
      this.lastBotTickAt = Date.now();
      this.botTimer = window.setInterval(() => this.tickBots(Date.now()), BOT_TICK_INTERVAL_MS);
    }
  }

  destroy(): void {
    if (this.sweepTimer !== null) {
      window.clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    if (this.botTimer !== null) {
      window.clearInterval(this.botTimer);
      this.botTimer = null;
    }
    this.botBrains.clear();
    this.players.clear();
    this.rates.clear();
    this.roles.clear();
    this.killCooldowns.clear();
    this.lastVentAt.clear();
  }

  getPlayerCount(): number {
    return this.players.size;
  }

  hasPlayer(id: string): boolean {
    return this.players.has(id);
  }

  private getCounts(): { humans: number; bots: number } {
    let humans = 0;
    let bots = 0;
    for (const p of this.players.values()) {
      if (p.isBot) bots++;
      else humans++;
    }
    return { humans, bots };
  }

  private getFellowImpostorIds(playerId: string): string[] {
    if ((this.roles.get(playerId) ?? 'crew') !== 'impostor') return [];
    const list: string[] = [];
    for (const [id, role] of this.roles) {
      if (id !== playerId && role === 'impostor') list.push(id);
    }
    return list;
  }

  private buildSocialForRecipient(recipientId: string): SocialState {
    const role = this.roles.get(recipientId) ?? 'crew';
    const recipientCooldowns: Record<string, number> = {};
    if (role === 'impostor') {
      const cd = this.killCooldowns.get(recipientId);
      if (typeof cd === 'number') recipientCooldowns[recipientId] = cd;
    }
    const now = Date.now();
    return buildPublicSocialState(
      {
        deadBodies: this.deadBodies,
        doorLocks: this.doorLocks,
        emergency: this.emergency,
        emergencyCooldownUntil: this.emergencyCooldownUntil,
        meeting: this.meeting,
        lastEjection: this.lastEjection,
        matchEnd: this.matchEnd,
        rosterLocked: this.isRosterLocked(now),
        rosterLockAt: this.matchStartedAt + ROSTER_LOCK_DURATION_MS,
        gameMode: this.gameMode,
      },
      this.players.values(),
      this.roles,
      recipientCooldowns
    );
  }

  private broadcastSocialState(): void {
    for (const p of this.players.values()) {
      if (p.isBot) continue;
      this.transport.sendTo(p.id, {
        type: 'social_state',
        social: this.buildSocialForRecipient(p.id),
      });
    }
  }

  private sendRoleToPlayer(playerId: string): void {
    const p = this.players.get(playerId);
    if (!p || p.isBot) return;
    const role = this.roles.get(playerId) ?? 'crew';
    const specialty = role === 'crew' ? this.specialties.get(playerId) : undefined;
    this.transport.sendTo(playerId, {
      type: 'role_assigned',
      role,
      fellowImpostorIds: this.getFellowImpostorIds(playerId),
      killCooldownUntil: role === 'impostor' ? this.killCooldowns.get(playerId) ?? 0 : 0,
      ...(specialty ? { specialty } : {}),
    });
  }

  private broadcastRolesToAll(): void {
    for (const p of this.players.values()) {
      this.sendRoleToPlayer(p.id);
    }
  }

  private assignMatchRoles(now: number): void {
    const ids = Array.from(this.players.keys());
    const humanIds = new Set<string>();
    for (const p of this.players.values()) {
      if (!p.isBot) humanIds.add(p.id);
    }
    this.roles = assignRoles(ids, Math.random, humanIds, undefined, this.gameMode);
    this.rolesAssigned = true;
    this.specialties =
      this.gameMode === 'classic'
        ? assignCrewSpecialties(ids, this.roles, Math.random)
        : new Map();
    for (const [id, p] of this.players) {
      p.specialty = this.specialties.get(id);
    }
    this.killCooldowns.clear();
    for (const [id, role] of this.roles) {
      if (role === 'impostor') {
        this.killCooldowns.set(id, now + INITIAL_KILL_COOLDOWN_SEC * 1000);
      }
    }
    this.emergencyCooldownUntil = now + INITIAL_EMERGENCY_COOLDOWN_SEC * 1000;
    this.broadcastRolesToAll();
  }

  private emitSystemChat(text: string, now: number): void {
    const chatMsg: ChatMessage = {
      id: makeId(),
      playerId: 'system',
      playerName: 'Hệ thống K-8',
      colorId: 'amber',
      text: sanitizeChatText(text),
      timestamp: now,
    };
    this.chat.push(chatMsg);
    if (this.chat.length > MAX_CHAT_HISTORY) {
      this.chat.shift();
    }
    this.transport.broadcast({ type: 'chat_message', message: chatMsg });
  }

  private emitPlayerChat(sender: PlayerState, text: string, now: number): void {
    const isGhost = Boolean(sender.isDead);
    const chatMsg: ChatMessage = {
      id: makeId(),
      playerId: sender.id,
      playerName: sender.name,
      colorId: sender.colorId,
      text: sanitizeChatText(text),
      timestamp: now,
      ...(isGhost ? { isGhost: true } : {}),
    };

    if (isGhost) {
      // Ghost chat is isolated: only dead players can read it!
      for (const p of this.players.values()) {
        if (!p.isBot && p.isDead) {
          this.transport.sendTo(p.id, { type: 'chat_message', message: chatMsg });
        }
      }
      return;
    }

    this.chat.push(chatMsg);
    if (this.chat.length > MAX_CHAT_HISTORY) {
      this.chat.shift();
    }
    this.transport.broadcast({ type: 'chat_message', message: chatMsg });
  }

  private checkAndHandleMatchEnd(now: number, emergencyExpired = false): boolean {
    if (this.matchEnd) return true;
    const winner = evaluateMatchWinner(
      this.players.values(),
      this.roles,
      emergencyExpired,
      now,
      this.gameMode,
      this.hazards.outbreak
    );
    if (!winner) return false;
    this.matchEnd = winner;
    this.meeting = null;
    this.emergency = null;
    this.broadcastSocialState();
    return true;
  }

  private emitInventoryToPlayer(player: PlayerState): void {
    if (player.isBot) return;
    this.transport.sendTo(player.id, {
      type: 'player_inventory',
      playerId: player.id,
      inventory: player.inventory ?? [],
    });
  }

  private finishMeeting(now: number): void {
    if (!this.meeting) return;
    const meetingDurationMs = Math.max(0, now - this.meeting.startedAt);
    const result = resolveMeetingVotes(this.meeting, this.players, this.roles, now);
    this.meeting = null;
    this.lastEjection = result;
    this.deadBodies = [];

    // Pause-compensate repair, emergency, and kill timers for meeting duration
    if (this.repairs.status === 'active') {
      this.repairs = { ...this.repairs, endsAt: this.repairs.endsAt + meetingDurationMs };
      this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
    }
    if (this.emergency?.active) {
      this.emergency = { ...this.emergency, endsAt: this.emergency.endsAt + meetingDurationMs };
    }
    for (const [id, cd] of this.killCooldowns) {
      if (cd > now - meetingDurationMs) {
        this.killCooldowns.set(id, Math.max(cd + meetingDurationMs, now + 8000));
      } else {
        this.killCooldowns.set(id, now + 8000);
      }
    }

    // Apply ejection (EVEN IF WRONG, top-voted player IS ejected into space!)
    if (result.ejectedId) {
      const ejected = this.players.get(result.ejectedId);
      if (ejected) {
        ejected.isDead = true;
        ejected.isMoving = false;
        ejected.vx = 0;
        ejected.vy = 0;
      }
      const roleNote = result.wasImpostor ? 'là SÁT NHÂN' : 'KHÔNG phải sát nhân';
      this.emitSystemChat(
        `${result.ejectedName} đã bị ném ra ngoài không gian (${roleNote}). Còn ${result.remainingImpostors} sát nhân!`,
        now
      );
    } else {
      this.emitSystemChat('Không có phiếu bầu nào. Không ai bị ném ra ngoài không gian.', now);
    }

    // Reopen all locked doors when voting ends so nobody gets trapped in a doorway
    this.doorLocks = {};

    // Reposition ONLY living players; scatter bots slightly with random facing so they don't stand in a row
    let idx = 0;
    for (const player of this.players.values()) {
      if (player.isDead) continue;
      const spawn = SPAWN_POINTS[idx % SPAWN_POINTS.length];
      idx++;
      let tx = spawn.x;
      let ty = spawn.y;
      let facing = 0;
      if (player.isBot) {
        const jx = Math.round(spawn.x + (Math.random() - 0.5) * 140);
        const jy = Math.round(spawn.y + (Math.random() - 0.5) * 90);
        if (isPositionClear(jx, jy, PLAYER_RADIUS)) {
          tx = jx;
          ty = jy;
        }
        facing = Math.random() * Math.PI * 2;
      }
      player.x = tx;
      player.y = ty;
      player.vx = 0;
      player.vy = 0;
      player.facing = facing;
      player.isMoving = false;
      player.roomId = getRoomAtPoint(tx, ty);
      this.resetBotBrain(player.id, tx, ty, now, true);
      if (!player.isBot) {
        this.transport.sendTo(player.id, {
          type: 'player_vitals',
          playerId: player.id,
          vitals: player.vitals ?? createInitialVitals(),
          respawned: { x: tx, y: ty, toSpawn: true, afterMeeting: true },
        });
      }
      this.transport.broadcast(
        {
          type: 'player_moved',
          playerId: player.id,
          x: tx,
          y: ty,
          vx: 0,
          vy: 0,
          facing,
          isMoving: false,
          roomId: player.roomId,
        },
        player.id
      );
    }

    const ended = this.checkAndHandleMatchEnd(now, false);
    if (result.ejectedId) {
      this.removeDeadBotIfBot(result.ejectedId);
    }
    if (!ended) {
      this.broadcastSocialState();
      if (this.repairs.status !== 'failed') {
        this.tickBots(now);
      }
    }
  }

  private performFullRestart(now: number, nextMode?: GameMode, nextSettings?: Partial<RoomSettings>): void {
    if (nextMode) {
      this.gameMode = safeGameMode(nextMode);
    }
    if (nextSettings) {
      this.settings = sanitizeRoomSettings(nextSettings, this.gameMode);
    } else if (nextMode) {
      this.settings = { ...getDefaultSettingsForMode(this.gameMode), ...DEFAULT_ROOM_SETTINGS, ...this.settings };
      this.settings = sanitizeRoomSettings(this.settings, this.gameMode);
    }
    this.matchStartedAt = now;
    this.pendingBotRefills = 0;
    this.repairs = createRepairRound(now, {
      roundNumber: 1,
      count: this.settings.faultsPerRound,
    });
    this.hazards = { ...createInitialHazards(now, this.gameMode, this.settings), mapScanRequired: true, faultsRevealedRound: 0 };
    this.deadBodies = [];
    this.doorLocks = {};
    this.lastVentAt.clear();
    this.emergency = null;
    this.meeting = null;
    this.lastEjection = null;
    this.matchEnd = null;
    this.chat = [];

    let idx = 0;
    for (const player of this.players.values()) {
      const spawn = SPAWN_POINTS[idx % SPAWN_POINTS.length];
      idx++;
      player.x = spawn.x;
      player.y = spawn.y;
      player.vx = 0;
      player.vy = 0;
      player.isMoving = false;
      player.isDead = false;
      player.roomId = getRoomAtPoint(spawn.x, spawn.y);
      player.vitals = createInitialVitals();
      player.inventory = [];
      player.missionCombo = 0;
      player.comboExpiresAt = 0;
      player.currentTask = undefined;
      this.resetBotBrain(player.id, spawn.x, spawn.y, now);
      if (!player.isBot) {
        this.transport.sendTo(player.id, {
          type: 'player_vitals',
          playerId: player.id,
          vitals: player.vitals,
          respawned: { x: spawn.x, y: spawn.y, toSpawn: true },
        });
        this.emitInventoryToPlayer(player);
      }
      this.transport.broadcast(
        {
          type: 'player_moved',
          playerId: player.id,
          x: spawn.x,
          y: spawn.y,
          vx: 0,
          vy: 0,
          facing: 0,
          isMoving: false,
          roomId: player.roomId,
        },
        player.id
      );
    }

    this.assignMatchRoles(now);
    this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
    this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
    this.broadcastSocialState();
  }

  private pickOpenSpawnIndex(): number {
    const used = new Set<string>();
    for (const p of this.players.values()) {
      used.add(`${Math.round(p.x / 30)}:${Math.round(p.y / 30)}`);
    }
    for (let i = 0; i < SPAWN_POINTS.length; i++) {
      const sp = SPAWN_POINTS[i];
      if (!used.has(`${Math.round(sp.x / 30)}:${Math.round(sp.y / 30)}`)) return i;
    }
    return this.players.size % SPAWN_POINTS.length;
  }

  private spawnBot(now: number, announce: boolean): PlayerState | null {
    if (this.players.size >= MAX_PLAYERS_PER_ROOM) return null;
    const identity = pickBotIdentity(this.players.values());
    const spawn = SPAWN_POINTS[this.pickOpenSpawnIndex()];
    const botId = `bot_${++this.botSeq}_${Math.random().toString(36).slice(2, 6)}`;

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
      linkMode: 'local',
      isBot: true,
      isDead: false,
      vitals: createInitialVitals(),
      inventory: [],
    };

    this.players.set(botId, botState);
    this.roles.set(botId, 'crew');
    this.botBrains.set(
      botId,
      createBotBrain(
        botId,
        spawn.x,
        spawn.y,
        now,
        Math.random,
        false,
        pickBalancedSpecialty(this.botSeq)
      )
    );
    this.transport.broadcast({ type: 'player_joined', player: botState });

    if (announce) {
      this.emitPlayerChat(botState, pickRandomGreeting(), now);
    }
    return botState;
  }

  /**
   * Yields excess AI bots when a real human joins. If a yielded bot held the
   * secret 'impostor' role, returns 'impostor' so the joining human inherits it
   * seamlessly and room role balance stays intact.
   */
  private yieldBotsForIncomingHuman(now: number): PlayerRole {
    const { humans, bots } = this.getCounts();
    const yieldCount = howManyBotsShouldYield(
      humans,
      bots,
      getTargetCrewCount(this.gameMode, this.settings.targetCrewCount)
    );
    if (yieldCount <= 0) return 'crew';

    let inheritedRole: PlayerRole = 'crew';
    const botIds = Array.from(this.botBrains.keys());
    for (let i = 0; i < yieldCount && i < botIds.length; i++) {
      const botId = botIds[botIds.length - 1 - i];
      const botRole = this.roles.get(botId) ?? 'crew';
      if (botRole === 'impostor') inheritedRole = 'impostor';
      const bot = this.players.get(botId);
      if (bot && !bot.isDead) {
        this.emitPlayerChat(bot, pickRandomYieldMessage(), now);
      }
      this.removePlayer(botId, true);
    }
    return inheritedRole;
  }

  private ensureInitialBots(now: number): void {
    const { humans, bots } = this.getCounts();
    const needed = howManyBotsToAdd(
      humans,
      bots,
      getTargetCrewCount(this.gameMode, this.settings.targetCrewCount)
    );
    for (let i = 0; i < needed; i++) {
      this.spawnBot(now, false);
    }
  }

  private resetBotBrain(botId: string, x: number, y: number, now: number, immediate = false): void {
    if (!this.botBrains.has(botId)) return;
    this.botBrains.set(botId, createBotBrain(botId, x, y, now, Math.random, immediate));
  }

  addPlayer(playerId: string, rawName: unknown, rawColor: unknown, isHost: boolean): boolean {
    if (this.players.has(playerId)) {
      const existing = this.players.get(playerId)!;
      this.repairs = resolveRoundStatus(this.repairs, Date.now());
      const role = this.roles.get(playerId) ?? 'crew';
      const specialty = role === 'crew' ? this.specialties.get(playerId) : undefined;
      this.transport.sendTo(playerId, {
        type: 'room_joined',
        roomCode: this.code,
        selfId: existing.id,
        players: Array.from(this.players.values()),
        chat: this.chat.slice(-MAX_CHAT_HISTORY),
        repairs: this.repairs,
        hazards: this.hazards,
        social: this.buildSocialForRecipient(playerId),
        role,
        fellowImpostorIds: this.getFellowImpostorIds(playerId),
        killCooldownUntil: role === 'impostor' ? this.killCooldowns.get(playerId) ?? 0 : 0,
        isHost,
        gameMode: this.gameMode,
        settings: this.settings,
        ...(specialty ? { specialty } : {}),
      });
      return true;
    }

    const now = Date.now();
    if (this.isRosterLocked(now)) {
      this.transport.sendTo(playerId, {
        type: 'error',
        message: 'Phòng đã bắt đầu hơn 5 phút — tạm khóa nhận người mới cho đến khi 1 trong 2 phe thắng.',
      });
      return false;
    }

    const inheritedRole = this.yieldBotsForIncomingHuman(now);

    if (this.players.size >= MAX_PLAYERS_PER_ROOM) {
      this.transport.sendTo(playerId, {
        type: 'error',
        message: `Phòng ${this.code} đã đủ ${MAX_PLAYERS_PER_ROOM} người chơi.`,
      });
      return false;
    }

    const spawn = SPAWN_POINTS[this.pickOpenSpawnIndex()];
    const name = sanitizePlayerName(typeof rawName === 'string' ? rawName : '');
    const colorId = safeColor(rawColor);

    const playerState: PlayerState = {
      id: playerId,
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
      linkMode: isHost ? 'local' : 'p2p',
      isBot: false,
      isDead: false,
      vitals: createInitialVitals(),
      inventory: [],
    };

    this.players.set(playerId, playerState);
    this.rates.set(playerId, { lastMsgTime: now, msgCount: 0 });
    this.roles.set(playerId, inheritedRole);
    if (inheritedRole === 'impostor') {
      this.killCooldowns.set(playerId, now + INITIAL_KILL_COOLDOWN_SEC * 1000);
    }

    this.repairs = resolveRoundStatus(this.repairs, now);

    // Host populates initial smart AI crewmates and assigns 1–2 secret impostors right away
    if (isHost && this.botBrains.size === 0) {
      this.ensureInitialBots(now);
    }
    if (!this.rolesAssigned && this.players.size >= 2) {
      this.assignMatchRoles(now);
    }

    const myRole = this.roles.get(playerId) ?? 'crew';
    const mySpecialty = myRole === 'crew' ? this.specialties.get(playerId) : undefined;
    this.transport.sendTo(playerId, {
      type: 'room_joined',
      roomCode: this.code,
      selfId: playerId,
      players: Array.from(this.players.values()),
      chat: this.chat.slice(-MAX_CHAT_HISTORY),
      repairs: this.repairs,
      hazards: this.hazards,
      social: this.buildSocialForRecipient(playerId),
      role: myRole,
      fellowImpostorIds: this.getFellowImpostorIds(playerId),
      killCooldownUntil: myRole === 'impostor' ? this.killCooldowns.get(playerId) ?? 0 : 0,
      isHost,
      gameMode: this.gameMode,
      settings: this.settings,
      ...(mySpecialty ? { specialty: mySpecialty } : {}),
    });

    this.transport.broadcast({ type: 'player_joined', player: playerState }, playerId);
    if (inheritedRole === 'impostor') {
      // Refresh fellow impostors' list with the new player's ID
      this.broadcastRolesToAll();
    }
    this.broadcastSocialState();
    return true;
  }

  removePlayer(playerId: string, silentYield = false): void {
    const removed = this.players.get(playerId);
    if (!removed) return;
    this.players.delete(playerId);
    this.rates.delete(playerId);
    this.botBrains.delete(playerId);
    this.roles.delete(playerId);
    this.killCooldowns.delete(playerId);
    this.lastVentAt.delete(playerId);
    this.transport.broadcast({ type: 'player_left', playerId });

    if (!removed.isBot) {
      const now = Date.now();
      const { humans } = this.getCounts();
      if (humans === 0) {
        for (const botId of Array.from(this.botBrains.keys())) {
          this.players.delete(botId);
          this.botBrains.delete(botId);
          this.roles.delete(botId);
        }
        this.pendingBotRefills = 0;
      } else if (!this.isRosterLocked(now)) {
        this.pendingBotRefills++;
        this.nextBotSpawnAt = now + BOT_REFILL_DELAY_MS;
      }
    }

    if (!silentYield && this.players.size > 0 && !this.matchEnd) {
      this.checkAndHandleMatchEnd(Date.now(), false);
      this.broadcastSocialState();
    }
  }

  handleMessage(senderId: string, msg: ClientToServerMessage, now = Date.now()): void {
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

    if (!this.botBrains.has(senderId)) {
      const rate = this.rates.get(senderId) ?? { lastMsgTime: now, msgCount: 0 };
      if (now - rate.lastMsgTime > 1000) {
        rate.lastMsgTime = now;
        rate.msgCount = 0;
      }
      rate.msgCount++;
      this.rates.set(senderId, rate);
      if (rate.msgCount > 90) return;
    }

    switch (msg.type) {
      case 'join_room': {
        this.addPlayer(senderId, msg.name, msg.colorId, senderId === this.hostId);
        break;
      }

      case 'leave_room': {
        this.removePlayer(senderId);
        break;
      }

      case 'move': {
        const player = this.players.get(senderId);
        if (!player) return;
        if (this.meeting?.active && !player.isDead) return;

        const clamped = clampToWalkable(Number(msg.x), Number(msg.y), player.x, player.y);
        // Living players cannot pass through locked doors; ghosts phase right through!
        const closedRooms = getClosedRoomSet(this.doorLocks, now);
        if (!player.isDead && isBlockedByClosedDoor(clamped.x, clamped.y, PLAYER_RADIUS, closedRooms)) {
          return;
        }

        const vx = Number.isFinite(msg.vx) ? Math.max(-500, Math.min(500, Number(msg.vx))) : 0;
        const vy = Number.isFinite(msg.vy) ? Math.max(-500, Math.min(500, Number(msg.vy))) : 0;
        const facing = Number.isFinite(msg.facing) ? Number(msg.facing) : player.facing;
        const isMoving = Boolean(msg.isMoving);
        const roomId = getRoomAtPoint(clamped.x, clamped.y);

        player.x = clamped.x;
        player.y = clamped.y;
        player.vx = vx;
        player.vy = vy;
        player.facing = facing;
        player.isMoving = isMoving;
        player.roomId = roomId;

        if (isMoving && player.vitals?.isSleeping) {
          player.vitals = { ...player.vitals, isSleeping: false };
          this.transport.broadcast({
            type: 'player_vitals',
            playerId: player.id,
            vitals: player.vitals,
          });
        }

        this.transport.broadcast(
          {
            type: 'player_moved',
            playerId: senderId,
            x: clamped.x,
            y: clamped.y,
            vx,
            vy,
            facing,
            isMoving,
            roomId,
          },
          senderId
        );
        break;
      }

      case 'emote': {
        const player = this.players.get(senderId);
        if (!player || player.isDead) return;
        if (typeof msg.emote !== 'string' || !VALID_EMOTES.has(msg.emote)) return;

        const emoteUntil = now + 2600;
        player.emote = msg.emote;
        player.emoteUntil = emoteUntil;

        this.transport.broadcast({
          type: 'player_emote',
          playerId: senderId,
          emote: msg.emote,
          emoteUntil,
        });
        break;
      }

      case 'chat': {
        const player = this.players.get(senderId);
        if (!player) return;
        const text = sanitizeChatText(typeof msg.text === 'string' ? msg.text : '');
        if (!text) return;
        this.emitPlayerChat(player, text, now);
        break;
      }

      case 'update_profile': {
        const player = this.players.get(senderId);
        if (!player) return;
        player.name = sanitizePlayerName(typeof msg.name === 'string' ? msg.name : '');
        player.colorId = safeColor(msg.colorId);
        this.transport.broadcast({
          type: 'player_updated',
          playerId: senderId,
          name: player.name,
          colorId: player.colorId,
        });
        break;
      }

      case 'repair_complete': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        if (typeof msg.stationId !== 'string' || msg.stationId.length === 0 || msg.stationId.length > 40) {
          return;
        }

        const prevStatus = this.repairs.status;
        if (prevStatus === 'failed') return;

        const wasEmergencyTarget =
          this.emergency?.active && this.emergency.stationId === msg.stationId;
        const res = markStationRepaired(this.repairs, msg.stationId, player.name, now);
        this.repairs = res.round;

        if (wasEmergencyTarget) {
          this.emergency = null;
          this.emitSystemChat(`${player.name} đã khắc phục thành công lỗi khẩn cấp!`, now);
          this.broadcastSocialState();
        }

        if (res.changed) {
          const combo = applyMissionCombo(player, now);
          player.missionCombo = combo.nextCombo;
          player.comboExpiresAt = combo.comboExpiresAt;
          const roomName = getRoomById(REPAIR_STATION_MAP.get(msg.stationId)?.roomId)?.shortName ?? 'trạm';
          player.currentTask = `Vừa sửa ${roomName}`;

          const isEngineer = player.specialty === 'engineer';
          const engBonus = isEngineer ? 20 : 0;
          const saveTool = combo.toolSave || (isEngineer && Math.random() < 0.5);

          const wrench = getActiveItemByType(player.inventory, 'repair_wrench');
          if (wrench) {
            if (!saveTool) {
              const c = consumeItemDurability(player.inventory, wrench.id, 1);
              player.inventory = c.inventory;
              this.emitInventoryToPlayer(player);
              if (c.brokeItem && !player.isBot) {
                this.transport.sendTo(player.id, {
                  type: 'hazard_state',
                  hazards: this.hazards,
                  event: { id: makeId(), kind: 'item_broken', message: `${c.brokeItem.name} đã hỏng!`, timestamp: now },
                });
              }
            }
            const curV = player.vitals ?? createInitialVitals();
            player.vitals = { ...curV, stamina: Math.min(100, curV.stamina + 15) };
            this.hazards = {
              ...this.hazards,
              crewScore: this.hazards.crewScore + 30 + combo.bonusScore + engBonus,
            };
            if (!player.isBot) {
              this.transport.sendTo(player.id, { type: 'player_vitals', playerId: player.id, vitals: player.vitals });
            }
          } else if (combo.bonusScore > 0 || engBonus > 0) {
            this.hazards = {
              ...this.hazards,
              crewScore: this.hazards.crewScore + combo.bonusScore + engBonus,
            };
          }

          if (combo.nextCombo >= 2) {
            this.transport.broadcast({
              type: 'hazard_state',
              hazards: this.hazards,
              event: {
                id: makeId(),
                kind: 'combo_bonus',
                message: `${player.name} chuỗi x${combo.nextCombo}! (+${combo.bonusScore} điểm · tăng tốc${combo.toolSave ? ' · bền công cụ' : ''})`,
                timestamp: now,
              },
            });
          }

          this.transport.broadcast({
            type: 'repair_state',
            repairs: this.repairs,
            lastFixed: { stationId: msg.stationId, playerName: player.name },
          });
        } else if (prevStatus !== this.repairs.status) {
          this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
        }
        break;
      }

      case 'repair_start_round': {
        if (!this.players.has(senderId)) return;
        this.repairs = resolveRoundStatus(this.repairs, now);
        if (this.repairs.status !== 'failed') return;
        this.performFullRestart(now);
        break;
      }

      case 'restart_match': {
        if (!this.players.has(senderId)) return;
        if (!this.matchEnd && this.repairs.status !== 'failed') return;
        this.performFullRestart(now, msg.gameMode, msg.settings);
        break;
      }

      case 'craft_item': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        const itemType = msg.itemType as ItemType;
        if (!(itemType in ITEM_CATALOG)) return;
        const check = canCraftItem(this.hazards, player.inventory, itemType);
        if (!check.ok) {
          if (!player.isBot && check.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: check.reason });
          }
          return;
        }
        const entry = ITEM_CATALOG[itemType];
        this.hazards = applyRecipeCost(this.hazards, entry.cost);
        const added = addOrRefillInventoryItem(player.inventory, itemType, now);
        player.inventory = added.inventory;
        this.emitInventoryToPlayer(player);
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'item_crafted',
            message: `${player.name} ${added.refilled ? 'đã nạp đầy độ bền' : 'đã chế tạo'} ${entry.shortName}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'use_item': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        if (typeof msg.itemId !== 'string') return;
        const vitals = player.vitals ?? createInitialVitals();
        const used = useConsumableItem(player.inventory, vitals, msg.itemId);
        if (!used.ok) {
          if (!player.isBot && used.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: used.reason });
          }
          return;
        }
        player.inventory = used.inventory;
        player.vitals = used.vitals;
        this.emitInventoryToPlayer(player);
        if (!player.isBot) {
          this.transport.sendTo(player.id, { type: 'player_vitals', playerId: player.id, vitals: used.vitals });
          if (used.brokeItem) {
            this.transport.sendTo(player.id, {
              type: 'hazard_state',
              hazards: this.hazards,
              event: { id: makeId(), kind: 'item_broken', message: `${used.brokeItem.name} đã dùng hết!`, timestamp: now },
            });
          }
        }
        break;
      }

      case 'repair_item': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        if (typeof msg.itemId !== 'string') return;
        const target = (player.inventory ?? []).find((i) => i.id === msg.itemId);
        const check = canRepairInventoryItem(this.hazards, target);
        if (!check.ok || !target) {
          if (!player.isBot && check.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: check.reason });
          }
          return;
        }
        const entry = ITEM_CATALOG[target.type];
        this.hazards = applyRecipeCost(this.hazards, entry.repairCost);
        player.inventory = repairInventoryItem(player.inventory, target.id).inventory;
        this.emitInventoryToPlayer(player);
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'item_crafted',
            message: `${player.name} đã sửa độ bền ${entry.shortName}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'drop_item': {
        const player = this.players.get(senderId);
        if (!player || typeof msg.itemId !== 'string') return;
        player.inventory = removeInventoryItem(player.inventory, msg.itemId);
        this.emitInventoryToPlayer(player);
        break;
      }

      case 'impostor_kill': {
        const killer = this.players.get(senderId);
        const target = typeof msg.targetId === 'string' ? this.players.get(msg.targetId) : undefined;
        if (!killer || !target) return;
        const cd = this.killCooldowns.get(senderId) ?? 0;
        if (!canKillTarget(killer, target, this.roles, cd, now, Boolean(this.meeting?.active), Boolean(this.matchEnd))) {
          return;
        }
        target.isDead = true;
        target.isMoving = false;
        target.vx = 0;
        target.vy = 0;
        this.deadBodies.push(createDeadBody(target, now, Math.random().toString(36).slice(2, 6)));
        this.killCooldowns.set(senderId, now + KILL_COOLDOWN_SEC * 1000);

        const ended = this.checkAndHandleMatchEnd(now, false);
        this.removeDeadBotIfBot(target.id);
        if (!ended) {
          this.broadcastSocialState();
        }
        break;
      }

      case 'toggle_door': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        if ((this.roles.get(senderId) ?? 'crew') !== 'impostor') return;
        if (typeof msg.roomId !== 'string' || !VALID_ROOM_IDS.has(msg.roomId as RoomId)) return;

        const res = applyDoorToggle(this.doorLocks, msg.roomId as RoomId, Boolean(msg.closed), now);
        if (!res.ok) {
          if (!player.isBot && res.reason) {
            this.transport.sendTo(senderId, { type: 'error', message: res.reason });
          }
          return;
        }
        this.broadcastSocialState();
        break;
      }

      case 'vent_travel': {
        const player = this.players.get(senderId);
        if (!player) return;
        const fromVentId = typeof msg.fromVentId === 'string' ? msg.fromVentId : '';
        const toVentId = typeof msg.toVentId === 'string' ? msg.toVentId : '';
        const lastUsed = this.lastVentAt.get(senderId) ?? 0;
        const check = canUseVentTravel(
          player,
          this.roles.get(senderId),
          fromVentId,
          toVentId,
          Boolean(this.meeting?.active),
          Boolean(this.matchEnd),
          lastUsed,
          now
        );
        if (!check.ok || !check.to) {
          if (!player.isBot && check.reason) {
            this.transport.sendTo(senderId, { type: 'error', message: check.reason });
          }
          return;
        }
        const dest = check.to;
        this.lastVentAt.set(senderId, now);
        player.x = dest.x;
        player.y = dest.y;
        player.vx = 0;
        player.vy = 0;
        player.isMoving = false;
        player.roomId = dest.roomId;
        if (player.isBot) {
          this.resetBotBrain(player.id, dest.x, dest.y, now, true);
        } else {
          this.transport.sendTo(player.id, {
            type: 'vent_teleported',
            playerId: player.id,
            x: dest.x,
            y: dest.y,
            roomId: dest.roomId,
            toVentId: dest.id,
          });
        }
        this.transport.broadcast(
          {
            type: 'player_moved',
            playerId: player.id,
            x: dest.x,
            y: dest.y,
            vx: 0,
            vy: 0,
            facing: player.facing,
            isMoving: false,
            roomId: dest.roomId,
          },
          player.id
        );
        break;
      }

      case 'trigger_emergency': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        if ((this.roles.get(senderId) ?? 'crew') !== 'impostor') return;
        if (this.emergency?.active) {
          if (!player.isBot) {
            this.transport.sendTo(senderId, { type: 'error', message: 'Đang có lỗi khẩn cấp khác!' });
          }
          return;
        }
        if (now < this.emergencyCooldownUntil) {
          if (!player.isBot) {
            const wait = Math.ceil((this.emergencyCooldownUntil - now) / 1000);
            this.transport.sendTo(senderId, { type: 'error', message: `Lỗi khẩn cấp đang hồi chiêu (${wait}s).` });
          }
          return;
        }

        const brokenIds = new Set(this.repairs.tasks.filter((t) => !t.fixed).map((t) => t.stationId));
        const em = createEmergencySabotage(now, brokenIds);
        this.emergency = em;
        this.emergencyCooldownUntil = now + EMERGENCY_COOLDOWN_SEC * 1000;

        // Ensure the emergency station is actively repairable inside the round!
        const hasUnbroken = this.repairs.tasks.some((t) => t.stationId === em.stationId && !t.fixed);
        if (!hasUnbroken) {
          const st = REPAIR_STATION_MAP.get(em.stationId);
          if (st) {
            const kept = this.repairs.tasks.filter((t) => t.stationId !== em.stationId);
            const taskType = st.defaultType;
            this.repairs = {
              ...this.repairs,
              status: 'active',
              completedAt: undefined,
              nextRoundAt: undefined,
              savedRemainingMs: undefined,
              tasks: [
                ...kept,
                {
                  stationId: st.id,
                  roomId: st.roomId,
                  type: taskType,
                  title: `KHẨN CẤP · ${FAULT_TYPE_META[taskType].name}`,
                  fixed: false,
                  seed: Math.floor(Math.random() * 999999) + 77,
                },
              ],
            };
            this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
          }
        }
        this.emitSystemChat(`CẢNH BÁO! ${em.label}. Phải sửa trong 60 giây!`, now);
        this.broadcastSocialState();
        break;
      }

      case 'report_body': {
        if (this.gameMode !== 'classic') return;
        const reporter = this.players.get(senderId);
        if (!reporter || reporter.isDead || this.matchEnd || this.meeting?.active) return;
        const body = this.deadBodies.find((b) => b.id === msg.bodyId);
        if (!body) return;
        if (Math.hypot(reporter.x - body.x, reporter.y - body.y) > REPORT_RANGE + 20) return;

        this.meeting = startMeetingFromBody(reporter, body, now);
        this.deadBodies = [];
        // Stop movement for everyone
        for (const p of this.players.values()) {
          p.isMoving = false;
          p.vx = 0;
          p.vy = 0;
        }
        this.emitSystemChat(
          `${reporter.name} đã báo cáo phát hiện xác của ${body.victimName}! Cả đội họp bỏ phiếu!`,
          now
        );
        this.broadcastSocialState();
        break;
      }

      case 'cast_vote': {
        if (this.gameMode !== 'classic') return;
        const voter = this.players.get(senderId);
        if (!voter || voter.isDead || this.matchEnd || !this.meeting?.active) return;
        if (typeof msg.targetId !== 'string') return;
        const target = this.players.get(msg.targetId);
        if (!target || target.isDead) return;
        if (this.meeting.votes[senderId]) return;

        this.meeting = {
          ...this.meeting,
          votes: { ...this.meeting.votes, [senderId]: msg.targetId },
        };

        if (allLivingPlayersVoted(this.meeting, this.players.values())) {
          this.finishMeeting(now);
        } else {
          this.broadcastSocialState();
        }
        break;
      }

      case 'mission_complete': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        if (this.repairs.status === 'failed') return;
        if (typeof msg.missionId !== 'string') return;
        const mission = getMissionById(msg.missionId);
        if (!mission) return;

        if (mission.cooldownSec > 0) {
          const readyAt = this.hazards.missionCooldowns[mission.id] ?? 0;
          if (now < readyAt) return;
        }

        const costCheck = checkMissionResourceCost(this.hazards, mission.type, now);
        if (!costCheck.ok) {
          if (!player.isBot && costCheck.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: costCheck.reason });
          }
          return;
        }

        let hz: ShipHazardState = applyMissionResourceDelta({ ...this.hazards }, mission.type, now);
        let repairsChanged = false;
        let eventKind: 'shield_recharged' | 'asteroid_defeated' | 'mission_done' = 'mission_done';
        let eventMessage = `${player.name} hoàn thành: ${mission.shortName}!`;

        const currentVitals = player.vitals ?? createInitialVitals();
        let updatedVitals = applyMissionRewardsToVitals(currentVitals, mission.type);
        if (player.specialty === 'medic' && mission.type === 'heal') {
          const healGain = Math.max(0, updatedVitals.hp - currentVitals.hp);
          updatedVitals = { ...updatedVitals, hp: Math.min(100, currentVitals.hp + Math.round(healGain * 1.5)) };
        }
        player.vitals = updatedVitals;
        if (!player.isBot) {
          this.transport.sendTo(player.id, {
            type: 'player_vitals',
            playerId: player.id,
            vitals: updatedVitals,
          });
        }

        const combo = applyMissionCombo(player, now);
        player.missionCombo = combo.nextCombo;
        player.comboExpiresAt = combo.comboExpiresAt;
        player.currentTask = mission.shortName;
        const isMechanic = player.specialty === 'mechanic';

        switch (mission.type) {
          case 'recharge_shield':
            hz = rechargeShieldLayer({ ...hz, crewScore: hz.crewScore + 70 });
            eventKind = 'shield_recharged';
            eventMessage = `${player.name} dùng 1 Tinh thể nạp khiên (${hz.shieldHitsLeft}/${hz.maxShieldLayers * hz.hitsPerLayer} lần chắn)!`;
            break;
          case 'shoot_asteroids': {
            const def = defeatNearestAsteroid(hz);
            if (def.defeated) {
              hz = def.state;
              eventKind = 'asteroid_defeated';
              eventMessage = `${player.name} đã bắn tan ${def.defeated.label}!`;
            } else {
              hz = { ...hz, crewScore: hz.crewScore + 65 };
              eventMessage = `${player.name} bắn tập thiên thạch (+65 điểm)!`;
            }
            break;
          }
          case 'dodge_asteroids': {
            const def = defeatNearestAsteroid(hz);
            if (def.defeated) {
              hz = def.state;
              eventKind = 'asteroid_defeated';
              eventMessage = `${player.name} đã né gọn ${def.defeated.label}!`;
            } else {
              hz = { ...hz, crewScore: hz.crewScore + 80 };
              eventMessage = `${player.name} giữ vững quỹ đạo an toàn (+80 điểm)!`;
            }
            break;
          }
          case 'cook':
            hz = { ...hz, crewScore: hz.crewScore + 100 };
            eventMessage = `${player.name} dùng 1 Lương thực nấu bữa nóng!`;
            break;
          case 'heal':
            hz = { ...hz, crewScore: hz.crewScore + 90, oxygenLevel: Math.min(100, hz.oxygenLevel + 6) };
            eventMessage = `${player.name} dùng 1 Bộ y tế sơ cứu (+6% O₂${player.specialty === 'medic' ? ' · Bác sĩ +50% máu' : ''})!`;
            break;
          case 'oxygen_garden':
            hz = { ...hz, crewScore: hz.crewScore + 75, oxygenLevel: Math.min(100, hz.oxygenLevel + 16) };
            eventMessage = `${player.name} tạo thêm ô xi từ Phòng thiên (+16% O₂)!`;
            break;
          case 'ammo_reload':
            hz = { ...hz, crewScore: hz.crewScore + 60 };
            eventMessage = `${player.name} chế tạo thêm 12 đạn cho ụ pháo!`;
            break;
          case 'reactor_boost':
            hz = { ...hz, crewScore: hz.crewScore + 90, oxygenLevel: Math.min(100, hz.oxygenLevel + 8) };
            this.repairs = addBonusTime(this.repairs, 10);
            repairsChanged = true;
            eventMessage = `${player.name} dùng 1 Dầu tăng áp lò phản ứng (+10s, +8% O₂)!`;
            break;
          case 'power_balance':
            hz = { ...hz, crewScore: hz.crewScore + 80, oxygenLevel: Math.min(100, hz.oxygenLevel + 8) };
            eventMessage = `${player.name} cân bằng nguồn điện (+8% O₂)!`;
            break;
          case 'map_scan': {
            const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 90 });
            hz = rev.state;
            eventMessage =
              rev.revealedCount > 0
                ? `${player.name} đã định vị ${rev.revealedCount} ổ virus trên bản đồ!`
                : `${player.name} hoàn tất quét radar toàn tàu (+90 điểm)!`;
            break;
          }
          case 'sanitize':
            hz = { ...hz, crewScore: hz.crewScore + 70, oxygenLevel: Math.min(100, hz.oxygenLevel + 8) };
            eventMessage = `${player.name} khử khuẩn xong (+15 Máu, +8% O₂)!`;
            break;
          case 'rest_briefing':
            hz = { ...hz, crewScore: hz.crewScore + 65 };
            eventMessage = `${player.name} nghỉ ngơi hồi phục thể lực & máu!`;
            break;
          case 'lounge_coffee':
            hz = { ...hz, crewScore: hz.crewScore + 65 };
            eventMessage = `${player.name} pha cà phê hồi thể lực & độ no!`;
            break;
          case 'turbine_tune':
            hz = { ...hz, crewScore: hz.crewScore + 75, oxygenLevel: Math.min(100, hz.oxygenLevel + 6) };
            eventMessage = `${player.name} dùng 1 Dầu chỉnh tuabin phụ (+6% O₂)!`;
            break;
          case 'craft_antivirus': {
            const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 85 });
            hz = rev.state;
            eventMessage = `${player.name} dùng 1 Tinh thể pha 3 bình thuốc kháng virus${rev.revealedCount > 0 ? ' & lộ ổ dịch!' : '!'}`;
            break;
          }
          case 'sort_cargo':
            hz = { ...hz, crewScore: hz.crewScore + 80 };
            eventMessage = `${player.name} mở kiện tiếp tế (+8 đạn, +1 Lương, +1 Y tế, +1 Thuốc)!`;
            break;
          case 'hydro_harvest':
            hz = { ...hz, crewScore: hz.crewScore + 80, oxygenLevel: Math.min(100, hz.oxygenLevel + 14) };
            eventMessage = `${player.name} thu hoạch rau thủy canh (+1 Lương thực, +14% O₂)!`;
            break;
          case 'gym_workout':
            hz = { ...hz, crewScore: hz.crewScore + 75 };
            eventMessage = `${player.name} tập thể lực xong (+50 thể lực, +22 máu)!`;
            break;
          case 'comms_decode': {
            const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 85 });
            hz = rev.state;
            this.repairs = addBonusTime(this.repairs, 10);
            repairsChanged = true;
            eventMessage =
              rev.revealedCount > 0
                ? `${player.name} giải mã tín hiệu, lộ vị trí ${rev.revealedCount} ổ virus (+10s)!`
                : `${player.name} giải mã tín hiệu liên lạc (+85 điểm, +10s)!`;
            break;
          }
          case 'collect_asteroid': {
            const drill = getActiveItemByType(player.inventory, 'mining_drill');
            const mechExtra = isMechanic ? 1 : 0;
            const r = hz.resources ?? { rawOre: 0, crystals: 0, engineOil: 0, supplyCrates: 0, rations: 0, medkits: 0 };
            if (drill) {
              if (!combo.toolSave) {
                const c = consumeItemDurability(player.inventory, drill.id, 1);
                player.inventory = c.inventory;
                this.emitInventoryToPlayer(player);
              }
              hz = { ...hz, crewScore: hz.crewScore + 70, resources: { ...r, rawOre: Math.min(30, r.rawOre + 2 + mechExtra) } };
              eventMessage = `${player.name} dùng Khoan TT thu +${5 + mechExtra} Quặng thiên thạch thô!`;
            } else {
              hz = {
                ...hz,
                crewScore: hz.crewScore + 55,
                ...(mechExtra > 0 ? { resources: { ...r, rawOre: Math.min(30, r.rawOre + mechExtra) } } : {}),
              };
              eventMessage = `${player.name} thu thập +${3 + mechExtra} Quặng thiên thạch thô!`;
            }
            break;
          }
          case 'receive_supply':
            hz = { ...hz, crewScore: hz.crewScore + 60 };
            eventMessage = `${player.name} nhận hàng tàu tiếp tế (+2 Kiện, +2 Lương, +2 Y tế)!`;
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
              ? `${player.name} (Thợ máy) điều chế quặng → +3 Tinh thể, +3 Dầu, +6 Đạn!`
              : `${player.name} điều chế quặng → +2 Tinh thể, +2 Dầu, +6 Đạn!`;
            break;
          }
          case 'observe_stars': {
            const rev = revealAllNests({ ...hz, crewScore: hz.crewScore + 75 });
            hz = rev.state;
            eventMessage = `${player.name} quan sát bầu trời tại Đài thiên văn (+75đ)!`;
            break;
          }
          case 'sleep_pod_check':
            hz = { ...hz, crewScore: hz.crewScore + 60, oxygenLevel: Math.min(100, hz.oxygenLevel + 4) };
            eventMessage = `${player.name} kiểm tra khoang ngủ đông (+60đ, +4% O₂)!`;
            break;
          case 'assemble_drone':
            hz = { ...hz, crewScore: hz.crewScore + 80 };
            eventMessage = `${player.name} lắp ráp robot tại Xưởng cơ khí (+1 Kiện, +3 Đạn)!`;
            break;
          case 'archive_data':
            hz = { ...hz, crewScore: hz.crewScore + 80 };
            this.repairs = addBonusTime(this.repairs, 8);
            repairsChanged = true;
            eventMessage = `${player.name} sao lưu hộp đen (+80đ, +8s)!`;
            break;
          case 'purify_water':
            hz = { ...hz, crewScore: hz.crewScore + 75, oxygenLevel: Math.min(100, hz.oxygenLevel + 14) };
            eventMessage = `${player.name} lọc nước sinh khí (+75đ, +14% O₂)!`;
            break;
          case 'shuttle_prep':
            hz = { ...hz, crewScore: hz.crewScore + 85 };
            eventMessage = `${player.name} hoàn tất chuyến trinh sát con thoi (+2 Quặng, +1 TT)!`;
            break;
        }

        if (combo.bonusScore > 0) {
          hz = { ...hz, crewScore: hz.crewScore + combo.bonusScore };
          eventMessage += ` · Chuỗi x${combo.nextCombo} (+${combo.bonusScore}đ)`;
        }

        this.hazards = hz;
        if (repairsChanged) {
          this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
        }
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind: eventKind, message: eventMessage, timestamp: now },
        });
        break;
      }

      case 'spray_antivirus': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        if (this.repairs.status === 'failed') return;
        const targetKind =
          msg.targetKind === 'nest' ? 'nest' : msg.targetKind === 'zombie' ? 'zombie' : null;
        if (!targetKind || typeof msg.targetId !== 'string') return;

        const vitals = player.vitals ?? createInitialVitals();
        const weapon = getBestAntiZombieWeapon(player.inventory);
        if (!weapon && vitals.antivirusCharges <= 0) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'error',
              message: 'Hết thuốc/vũ khí! Mở Kho đồ [I] để chế tạo hoặc tới phòng Kháng virus.',
            });
          }
          return;
        }

        const dmg = weapon ? ITEM_CATALOG[weapon.type].damage ?? 1 : 1;
        const range = weapon ? ITEM_CATALOG[weapon.type].range ?? 145 : 145;
        const res = applyAntivirusSpray(this.hazards, player.x, player.y, targetKind, msg.targetId, range, dmg);
        if (!res.ok) return;

        this.hazards = res.state;
        let brokeMsg = '';
        if (weapon) {
          const c = consumeItemDurability(player.inventory, weapon.id, 1);
          player.inventory = c.inventory;
          this.emitInventoryToPlayer(player);
          if (c.brokeItem) {
            brokeMsg = ` (${c.brokeItem.name} đã hỏng!)`;
          }
        } else {
          const nextVitals = { ...vitals, antivirusCharges: Math.max(0, vitals.antivirusCharges - 1) };
          player.vitals = nextVitals;
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'player_vitals',
              playerId: player.id,
              vitals: nextVitals,
            });
          }
        }

        const roomLabel = res.roomId ? getRoomById(res.roomId)?.shortName ?? res.roomId : '';
        let kind: 'nest_damaged' | 'nest_destroyed' | 'outbreak_cleared' | 'mission_done' = 'mission_done';
        let message = `${player.name} tiêu diệt 1 zombie! (+50 điểm)${brokeMsg}`;

        if (res.outcome === 'zombie_damaged') {
          message = `${player.name} bắn trúng zombie (-${dmg} HP)${brokeMsg}`;
        } else if (res.outcome === 'nest_damaged') {
          kind = 'nest_damaged';
          message = `${player.name} tấn công ổ virus${roomLabel ? ` tại ${roomLabel}` : ''} (-${dmg} HP)${brokeMsg}`;
        } else if (res.outcome === 'nest_destroyed') {
          kind = res.outbreakCleared ? 'outbreak_cleared' : 'nest_destroyed';
          message = res.outbreakCleared
            ? `${player.name} đã tiêu diệt ổ virus cuối cùng! Đại dịch đã bị dập tắt!`
            : `${player.name} đã tiêu diệt 1 ổ virus${roomLabel ? ` tại ${roomLabel}` : ''}! (+180 điểm)${brokeMsg}`;
        } else if (res.outbreakCleared) {
          kind = 'outbreak_cleared';
          message = `${player.name} đã tiêu diệt zombie cuối cùng! Tàu K-8 an toàn!`;
        }

        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind, message, timestamp: now },
        });
        if (res.outbreakCleared && this.gameMode === 'zombie') {
          this.checkAndHandleMatchEnd(now, false);
        }
        break;
      }

      case 'trigger_asteroid': {
        if (!this.players.has(senderId) || this.matchEnd || this.meeting?.active) return;
        if (this.repairs.status === 'failed') return;
        if (this.hazards.asteroids.length >= 4) return;
        const res = spawnIncomingAsteroid(this.hazards, now);
        this.hazards = res.state;
        this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
        break;
      }

      case 'place_defense': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        const kind: DefenseKind = msg.kind === 'turret' ? 'turret' : 'barricade';
        const roomId = typeof msg.roomId === 'string' && VALID_ROOM_IDS.has(msg.roomId as RoomId) ? (msg.roomId as RoomId) : player.roomId;
        if (!roomId) return;
        const check = canPlaceDefense(this.hazards, kind);
        if (!check.ok) {
          if (!player.isBot && check.reason) this.transport.sendTo(player.id, { type: 'error', message: check.reason });
          return;
        }
        const roomInfo = getRoomById(roomId);
        const px = Number.isFinite(msg.x) ? Number(msg.x) : roomInfo?.waypointX ?? player.x;
        const py = Number.isFinite(msg.y) ? Number(msg.y) : roomInfo?.waypointY ?? player.y;
        this.hazards = placeShipDefense(this.hazards, kind, roomId, px, py, player.name, makeId());
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'defense_placed',
            message: `${player.name} đã dựng ${kind === 'turret' ? 'Ụ súng tự động' : 'Rào chắn'} tại ${roomInfo?.shortName ?? roomId}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'activate_fog': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        const roomId = typeof msg.roomId === 'string' && VALID_ROOM_IDS.has(msg.roomId as RoomId) ? (msg.roomId as RoomId) : player.roomId;
        if (!roomId) return;
        const check = canActivateFog(this.hazards, roomId);
        if (!check.ok) {
          if (!player.isBot && check.reason) this.transport.sendTo(player.id, { type: 'error', message: check.reason });
          return;
        }
        this.hazards = activateDisinfectFog(this.hazards, roomId, player.name, now, makeId());
        const roomInfo = getRoomById(roomId);
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'fog_activated',
            message: `${player.name} kích hoạt phun sương khử trùng tại ${roomInfo?.shortName ?? roomId}! (Zombie chậm 58%)`,
            timestamp: now,
          },
        });
        break;
      }

      case 'upgrade_ship': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        const upgradeKey = msg.upgrade as keyof ShipUpgrades;
        if (!(upgradeKey in UPGRADE_CATALOG)) return;
        const check = canPurchaseUpgrade(this.hazards, upgradeKey);
        if (!check.ok) {
          if (!player.isBot && check.reason) this.transport.sendTo(player.id, { type: 'error', message: check.reason });
          return;
        }
        this.hazards = applyUpgradePurchase(this.hazards, upgradeKey);
        const meta = UPGRADE_CATALOG[upgradeKey];
        const lv = this.hazards.upgrades?.[upgradeKey] ?? 1;
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'upgrade_done',
            message: `${player.name} đã nâng cấp ${meta.name} lên Cấp ${lv}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'send_ping': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd) return;
        const roomId = typeof msg.roomId === 'string' && VALID_ROOM_IDS.has(msg.roomId as RoomId) ? (msg.roomId as RoomId) : player.roomId;
        if (!roomId) return;
        const validKinds = new Set<MapPingKind>(['zombie', 'need_oil', 'on_my_way', 'help']);
        const kind: MapPingKind = validKinds.has(msg.kind as MapPingKind) ? (msg.kind as MapPingKind) : 'help';
        const roomInfo = getRoomById(roomId);
        const px = Number.isFinite(msg.x) ? Number(msg.x) : roomInfo?.waypointX ?? player.x;
        const py = Number.isFinite(msg.y) ? Number(msg.y) : roomInfo?.waypointY ?? player.y;
        const ping = createMapPing(kind, roomId, player, now, makeId(), px, py);
        const existing = pruneExpiredPings(this.hazards.pings, now).slice(-4);
        this.hazards = { ...this.hazards, pings: [...existing, ping] };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'ping_sent',
            message: `${player.name}: ${ping.label} (${roomInfo?.shortName ?? roomId})`,
            timestamp: now,
          },
        });
        void PING_DURATION_MS;
        break;
      }

      case 'weld_breach': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        if (typeof msg.breachId !== 'string') return;
        const welded = weldHullBreach(this.hazards, player.x, player.y, msg.breachId);
        if (!welded.ok) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: welded.reason });
          }
          return;
        }
        this.hazards = welded.state;
        const rn = getRoomById(welded.welded.roomId)?.shortName ?? welded.welded.roomId;
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'breach_welded',
            message: `${player.name} đã hàn kín vết nứt tại ${rn}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'scan_map': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd) return;
        if (player.roomId !== 'map_room') return;
        if (this.hazards.faultsRevealedRound === this.repairs.roundNumber) return;
        this.hazards = {
          ...this.hazards,
          faultsRevealedRound: this.repairs.roundNumber,
          faultsRevealedAt: now,
        };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'map_scanned',
            message: `${player.name} đã quét bản đồ tại Phòng bản đồ — lộ toàn bộ vị trí lỗi!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'toggle_sleep': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        const curV = player.vitals ?? createInitialVitals();
        const wantSleep = typeof msg.sleeping === 'boolean' ? msg.sleeping : !curV.isSleeping;
        if (wantSleep && !isSleepRoom(player.roomId)) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'error',
              message: 'Hãy vào Phòng ngủ hoặc Khoang ngủ đông để ngủ nghỉ!',
            });
          }
          return;
        }
        player.vitals = { ...curV, isSleeping: wantSleep };
        if (wantSleep) {
          player.isMoving = false;
          player.vx = 0;
          player.vy = 0;
        }
        this.transport.broadcast({
          type: 'player_vitals',
          playerId: player.id,
          vitals: player.vitals,
        });
        break;
      }

      case 'helm_combat_event': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        if (msg.kind === 'enemy_destroyed' || msg.kind === 'asteroid_cleared') {
          const curRes = this.hazards.resources;
          const loot = msg.loot ?? {};
          const addScore = Math.max(0, Math.min(250, Math.round(Number(msg.score) || 0)));
          this.hazards = {
            ...this.hazards,
            crewScore: this.hazards.crewScore + addScore,
            defeatedCount: this.hazards.defeatedCount + (msg.kind === 'asteroid_cleared' ? 1 : 0),
            ammoCount: Math.min(99, this.hazards.ammoCount + Math.max(0, Math.min(6, loot.ammo ?? 0))),
            resources: {
              ...curRes,
              rawOre: Math.min(99, curRes.rawOre + Math.max(0, Math.min(4, loot.rawOre ?? 0))),
              crystals: Math.min(99, curRes.crystals + Math.max(0, Math.min(3, loot.crystals ?? 0))),
              engineOil: Math.min(99, curRes.engineOil + Math.max(0, Math.min(3, loot.engineOil ?? 0))),
              supplyCrates: Math.min(99, curRes.supplyCrates + Math.max(0, Math.min(3, loot.supplyCrates ?? 0))),
            },
          };
          this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
        } else if (msg.kind === 'ship_hit') {
          if (this.hazards.shieldHitsLeft > 0) {
            const nextHits = Math.max(0, this.hazards.shieldHitsLeft - 1);
            this.hazards = {
              ...this.hazards,
              shieldHitsLeft: nextHits,
              shieldLayers: computeShieldLayers(nextHits, this.hazards.hitsPerLayer),
              blockedCount: this.hazards.blockedCount + 1,
            };
            this.transport.broadcast({
              type: 'hazard_state',
              hazards: this.hazards,
              event: {
                id: makeId(),
                kind: 'shield_block',
                message: 'Lá chắn đã đỡ đòn tấn công!',
                timestamp: now,
              },
            });
          } else {
            const crackCount = 3 + (Math.random() < 0.5 ? 1 : 0);
            const br = spawnHullBreaches(this.hazards, now, crackCount, 'enemy_ship');
            this.hazards = { ...br.state, impactCount: br.state.impactCount + 1 };
            this.transport.broadcast({
              type: 'hazard_state',
              hazards: this.hazards,
              event: {
                id: makeId(),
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

  private tickBots(now: number): void {
    const dtSec = Math.max(0.05, Math.min(0.4, (now - this.lastBotTickAt) / 1000));
    this.lastBotTickAt = now;
    if (this.repairs.status === 'failed' || this.matchEnd) return;

    const { humans, bots } = this.getCounts();
    if (humans === 0) return;

    if (
      !this.isRosterLocked(now) &&
      this.pendingBotRefills > 0 &&
      howManyBotsToAdd(humans, bots, getTargetCrewCount(this.gameMode, this.settings.targetCrewCount)) > 0 &&
      now >= this.nextBotSpawnAt
    ) {
      this.pendingBotRefills = Math.max(0, this.pendingBotRefills - 1);
      this.spawnBot(now, true);
      this.nextBotSpawnAt = now + BOT_REFILL_DELAY_MS;
    }

    if (this.botBrains.size === 0) return;

    const actions = tickCrewBots(
      this.botBrains,
      this.players,
      this.repairs,
      this.hazards,
      now,
      dtSec,
      Math.random,
      {
        roles: this.roles,
        deadBodies: this.deadBodies,
        doorLocks: this.doorLocks,
        closedRooms: getClosedRoomSet(this.doorLocks, now),
        emergency: this.emergency,
        emergencyCooldownUntil: this.emergencyCooldownUntil,
        killCooldowns: this.killCooldowns,
        lastVentAt: this.lastVentAt,
        meeting: this.meeting,
        matchEnded: Boolean(this.matchEnd),
        gameMode: this.gameMode,
      }
    );

    for (const action of actions) {
      if (action.type === 'move') {
        this.handleMessage(
          action.botId,
          {
            type: 'move',
            x: action.x,
            y: action.y,
            vx: action.vx,
            vy: action.vy,
            facing: action.facing,
            isMoving: action.isMoving,
          },
          now
        );
      } else if (action.type === 'emote') {
        this.handleMessage(action.botId, { type: 'emote', emote: action.emote }, now);
      } else if (action.type === 'chat') {
        this.handleMessage(action.botId, { type: 'chat', text: action.text }, now);
      } else if (action.type === 'repair_complete') {
        this.handleMessage(action.botId, { type: 'repair_complete', stationId: action.stationId }, now);
      } else if (action.type === 'mission_complete') {
        this.handleMessage(action.botId, { type: 'mission_complete', missionId: action.missionId }, now);
      } else if (action.type === 'spray_antivirus') {
        this.handleMessage(
          action.botId,
          { type: 'spray_antivirus', targetKind: action.targetKind, targetId: action.targetId },
          now
        );
      } else if (action.type === 'impostor_kill') {
        this.handleMessage(action.botId, { type: 'impostor_kill', targetId: action.targetId }, now);
      } else if (action.type === 'toggle_door') {
        this.handleMessage(action.botId, { type: 'toggle_door', roomId: action.roomId, closed: action.closed }, now);
      } else if (action.type === 'trigger_emergency') {
        this.handleMessage(action.botId, { type: 'trigger_emergency' }, now);
      } else if (action.type === 'report_body') {
        this.handleMessage(action.botId, { type: 'report_body', bodyId: action.bodyId }, now);
      } else if (action.type === 'cast_vote') {
        this.handleMessage(action.botId, { type: 'cast_vote', targetId: action.targetId }, now);
      } else if (action.type === 'vent_travel') {
        this.handleMessage(
          action.botId,
          { type: 'vent_travel', fromVentId: action.fromVentId, toVentId: action.toVentId },
          now
        );
      } else if (action.type === 'craft_item') {
        this.handleMessage(action.botId, { type: 'craft_item', itemType: action.itemType }, now);
      } else if (action.type === 'use_item') {
        this.handleMessage(action.botId, { type: 'use_item', itemId: action.itemId }, now);
      } else if (action.type === 'weld_breach') {
        this.handleMessage(action.botId, { type: 'weld_breach', breachId: action.breachId }, now);
      } else if (action.type === 'scan_map') {
        this.handleMessage(action.botId, { type: 'scan_map' }, now);
      } else if (action.type === 'sleep') {
        this.handleMessage(action.botId, { type: 'toggle_sleep', sleeping: action.sleeping }, now);
      }
    }
  }

  private tick(now: number): void {
    if (this.players.size === 0 || this.matchEnd) return;

    // Auto-reopen expired locked doors
    if (tickDoorLocks(this.doorLocks, now)) {
      this.broadcastSocialState();
    }

    // Check active meeting countdown
    if (this.meeting?.active) {
      if (now >= this.meeting.endsAt) {
        this.finishMeeting(now);
      }
      return; // Pause hazards, repairs, emergency timer while meeting is active
    }

    // Check 60s emergency sabotage expiry -> impostors win!
    if (this.emergency?.active && now >= this.emergency.endsAt) {
      this.checkAndHandleMatchEnd(now, true);
      return;
    }

    if (this.repairs.status === 'active') {
      const nextRep = resolveRoundStatus(this.repairs, now);
      if (nextRep.status !== this.repairs.status) {
        this.repairs = nextRep;
        this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
      }
    } else if (shouldAutoStartNextRound(this.repairs, now)) {
      this.repairs = createNextRepairRound(this.repairs, now);
      this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
    }

    if (this.repairs.status === 'failed') return;

    const hzTick = advanceShipHazards(this.hazards, now);
    let hzChanged =
      hzTick.spawned.length > 0 ||
      hzTick.blocked.length > 0 ||
      hzTick.impacted.length > 0;
    this.hazards = hzTick.state;

    const activeNestCount = this.hazards.outbreak?.nests.length ?? 0;
    const o2Drift = 0.22 + activeNestCount * 0.24;
    const prevO2Int = Math.round(this.hazards.oxygenLevel);
    this.hazards = {
      ...this.hazards,
      oxygenLevel: Math.max(0, Math.round((this.hazards.oxygenLevel - o2Drift) * 10) / 10),
    };
    if (Math.round(this.hazards.oxygenLevel) !== prevO2Int) {
      hzChanged = true;
    }

    const prevPowerInt = Math.round(this.hazards.powerLevel ?? 100);
    const pwTick = tickShipPower(this.hazards, 1);
    this.hazards = pwTick.state;
    if (Math.round(this.hazards.powerLevel ?? 100) !== prevPowerInt) {
      hzChanged = true;
    }

    const prevPhase = this.hazards.dayClock?.phase;
    const dayTick = tickDayClock(this.hazards.dayClock, 1);
    this.hazards = { ...this.hazards, dayClock: dayTick.clock };
    if (
      dayTick.dayRolledOver ||
      dayTick.clock.phase !== prevPhase ||
      Math.floor(dayTick.clock.hour * 4) % 2 === 0
    ) {
      hzChanged = true;
    }
    if (pwTick.turnedOff) {
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'power_outage',
          message: 'MẤT ĐIỆN! Hết Dầu động cơ — tầm nhìn bị thu hẹp! Hãy điều chế Dầu tại Phòng điều chế!',
          timestamp: now,
        },
      });
      hzChanged = false;
    } else if (pwTick.turnedOn) {
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'power_restored',
          message: 'Đã có điện trở lại! Hệ thống chiếu sáng toàn tàu hoạt động bình thường.',
          timestamp: now,
        },
      });
      hzChanged = false;
    }

    if (hzTick.blocked.length > 0) {
      const last = hzTick.blocked[hzTick.blocked.length - 1];
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'shield_block',
          message: `Khiên đã chắn ${last.label}! Còn ${this.hazards.shieldHitsLeft}/${this.hazards.maxShieldLayers * this.hazards.hitsPerLayer} lần chắn.`,
          timestamp: now,
        },
      });
      hzChanged = false;
    }

    if (hzTick.impacted.length > 0) {
      let totalAdded = 0;
      let spawnedOutbreak = false;
      for (let i = 0; i < hzTick.impacted.length; i++) {
        const sp = spawnImpactFaults(this.repairs, now);
        this.repairs = sp.round;
        totalAdded += sp.added.length;

        const ob = maybeSpawnOutbreakNest(this.hazards, now);
        this.hazards = ob.state;
        if (ob.spawnedNest) spawnedOutbreak = true;
      }
      const crackCount = 3 + (Math.random() < 0.5 ? 1 : 0);
      const br = spawnHullBreaches(this.hazards, now, crackCount, 'asteroid');
      this.hazards = br.state;
      const brCount = br.spawned.length;
      this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: spawnedOutbreak ? 'outbreak_started' : 'asteroid_impact',
          message: spawnedOutbreak
            ? `Thiên thạch va vào tàu (+${totalAdded} lỗi, nứt ${brCount} chỗ O₂) và phát tán Ổ VIRUS!`
            : `Thiên thạch va vào tàu! +${totalAdded} lỗi & nứt ${brCount} chỗ đang xì O₂ rất nhanh!`,
          timestamp: now,
        },
      });
      hzChanged = false;
    }

    // Only living players interact with zombies & vitals drift
    const livingPlayers = Array.from(this.players.values()).filter((p) => !p.isDead);
    const closedRoomsNow = getClosedRoomSet(this.doorLocks, now);
    const obTick = tickOutbreakAndZombies(
      this.hazards,
      livingPlayers,
      now,
      1,
      Math.random,
      this.gameMode,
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
      (this.hazards.outbreak?.zombies.length ?? 0) > 0 ||
      (this.hazards.outbreak?.acidPools?.length ?? 0) > 0 ||
      (this.hazards.outbreak?.fogZones?.length ?? 0) > 0
    ) {
      this.hazards = obTick.state;
      hzChanged = true;
    }

    // Reopen doors bashed open by Tank zombies
    if (obTick.bashedRooms.length > 0) {
      let doorChanged = false;
      for (const rid of obTick.bashedRooms) {
        if (this.doorLocks[rid]) {
          delete this.doorLocks[rid];
          doorChanged = true;
        }
      }
      if (doorChanged) this.broadcastSocialState();
      const rn = getRoomById(obTick.bashedRooms[0])?.shortName ?? obTick.bashedRooms[0];
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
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
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'defense_broken',
          message: `${def.kind === 'turret' ? 'Ụ súng' : 'Rào chắn'} tại ${rn} đã bị phá hủy!`,
          timestamp: now,
        },
      });
      hzChanged = false;
    }

    // Prune expired pings
    if (this.hazards.pings && this.hazards.pings.length > 0) {
      const activePings = pruneExpiredPings(this.hazards.pings, now);
      if (activePings.length !== this.hazards.pings.length) {
        this.hazards = { ...this.hazards, pings: activePings };
        hzChanged = true;
      }
    }

    // Drain flashlight battery slowly during blackout
    if (this.hazards.powerOutage && now - this.lastFlashlightDrainAt >= 3000) {
      this.lastFlashlightDrainAt = now;
      for (const p of livingPlayers) {
        const fl = getActiveItemByType(p.inventory, 'flashlight');
        if (fl) {
          const c = consumeItemDurability(p.inventory, fl.id, 1);
          p.inventory = c.inventory;
          this.emitInventoryToPlayer(p);
          if (c.brokeItem && !p.isBot) {
            this.transport.sendTo(p.id, {
              type: 'hazard_state',
              hazards: this.hazards,
              event: { id: makeId(), kind: 'item_broken', message: `${c.brokeItem.name} đã hết pin!`, timestamp: now },
            });
          }
        }
      }
    }

    if (obTick.zombiePrepTriggered) {
      const originNest = this.hazards.outbreak?.nests[0];
      const rn = originNest ? getRoomById(originNest.roomId)?.shortName ?? originNest.roomId : 'tàu';
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'zombie_prep_over',
          message: `HẾT GIỜ CHUẨN BỊ! Ổ ZOMBIE CẤP 5 xuất hiện tại ${rn}!`,
          timestamp: now,
        },
      });
      hzChanged = false;
    } else if (obTick.spreadNests.length > 0) {
      const s = obTick.spreadNests[0];
      const rn = getRoomById(s.roomId)?.shortName ?? s.roomId;
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'nest_spread',
          message: `Ổ zombie đã lan sang ${rn} (Lv.${s.level})!`,
          timestamp: now,
        },
      });
      hzChanged = false;
    } else if (obTick.leveledUpNests.length > 0) {
      const lv = obTick.leveledUpNests[0];
      const rn = getRoomById(lv.roomId)?.shortName ?? lv.roomId;
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'nest_leveled_up',
          message: `Ổ zombie tại ${rn} tăng lên CẤP ${lv.level}!`,
          timestamp: now,
        },
      });
      hzChanged = false;
    }

    for (const atk of obTick.attacks) {
      const player = this.players.get(atk.playerId);
      if (!player || player.isDead) continue;
      let dmg = atk.damage;
      const armor = getActiveItemByType(player.inventory, 'nano_shield');
      if (armor) {
        dmg = Math.max(1, Math.round(atk.damage * 0.4));
        const c = consumeItemDurability(player.inventory, armor.id, 1);
        player.inventory = c.inventory;
        this.emitInventoryToPlayer(player);
      }
      const curV = player.vitals ?? createInitialVitals();
      const nextHp = Math.max(0, curV.hp - dmg);
      if (nextHp <= 0) {
        if (this.gameMode === 'zombie') {
          player.isDead = true;
          player.isMoving = false;
          player.vx = 0;
          player.vy = 0;
          this.deadBodies.push(createDeadBody(player, now, Math.random().toString(36).slice(2, 6)));
          const ended = this.checkAndHandleMatchEnd(now, false);
          this.removeDeadBotIfBot(player.id);
          if (!ended) this.broadcastSocialState();
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'player_respawn',
              message: `${player.name} đã bị zombie hạ gục!`,
              timestamp: now,
            },
          });
          hzChanged = false;
        } else {
          player.x = MEDBAY_RESPAWN_POINT.x;
          player.y = MEDBAY_RESPAWN_POINT.y;
          player.roomId = 'medbay';
          this.resetBotBrain(player.id, MEDBAY_RESPAWN_POINT.x, MEDBAY_RESPAWN_POINT.y, now);
          player.vitals = {
            hp: 75,
            hunger: 65,
            stamina: 75,
            antivirusCharges: Math.max(curV.antivirusCharges, 1),
          };
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'player_vitals',
              playerId: player.id,
              vitals: player.vitals,
              respawned: { ...MEDBAY_RESPAWN_POINT },
            });
          }
          this.transport.broadcast(
            {
              type: 'player_moved',
              playerId: player.id,
              x: MEDBAY_RESPAWN_POINT.x,
              y: MEDBAY_RESPAWN_POINT.y,
              vx: 0,
              vy: 0,
              facing: 0,
              isMoving: false,
              roomId: 'medbay',
            },
            player.id
          );
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'player_respawn',
              message: `${player.name} bị zombie hạ gục, đã đưa về Phòng khám!`,
              timestamp: now,
            },
          });
          hzChanged = false;
        }
      } else {
        player.vitals = { ...curV, hp: nextHp };
        if (!player.isBot) {
          this.transport.sendTo(player.id, {
            type: 'player_vitals',
            playerId: player.id,
            vitals: player.vitals,
          });
          this.transport.sendTo(player.id, {
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'zombie_hit',
              message: `Bạn bị zombie tấn công (-${dmg} máu)${armor ? ' · Giáp giảm 60%' : ''}!`,
              timestamp: now,
            },
          });
        }
      }
    }

    for (const player of livingPlayers) {
      const curV = player.vitals ?? createInitialVitals();
      const dr = tickPlayerVitals(curV, this.hazards.oxygenLevel, player.isMoving, 1);
      const sleptVitals = tickPlayerSleep(
        dr.vitals,
        isSleepRoom(player.roomId),
        1,
        dayTick.clock,
        dayTick.dayRolledOver
      );
      player.vitals = sleptVitals;
      if (dr.needsRespawn) {
        player.x = MEDBAY_RESPAWN_POINT.x;
        player.y = MEDBAY_RESPAWN_POINT.y;
        player.roomId = 'medbay';
        this.resetBotBrain(player.id, MEDBAY_RESPAWN_POINT.x, MEDBAY_RESPAWN_POINT.y, now);
        if (!player.isBot) {
          this.transport.sendTo(player.id, {
            type: 'player_vitals',
            playerId: player.id,
            vitals: sleptVitals,
            respawned: { ...MEDBAY_RESPAWN_POINT },
          });
        }
        this.transport.broadcast(
          {
            type: 'player_moved',
            playerId: player.id,
            x: MEDBAY_RESPAWN_POINT.x,
            y: MEDBAY_RESPAWN_POINT.y,
            vx: 0,
            vy: 0,
            facing: 0,
            isMoving: false,
            roomId: 'medbay',
          },
          player.id
        );
      } else if (
        Math.floor(curV.hp) !== Math.floor(sleptVitals.hp) ||
        Math.floor(curV.hunger) !== Math.floor(sleptVitals.hunger) ||
        Math.floor(curV.stamina) !== Math.floor(sleptVitals.stamina) ||
        Boolean(curV.isSleeping) !== Boolean(sleptVitals.isSleeping) ||
        Math.floor((curV.sleepHoursToday ?? 0) * 4) !== Math.floor((sleptVitals.sleepHoursToday ?? 0) * 4) ||
        Math.floor(curV.sleepDebtHours ?? 0) !== Math.floor(sleptVitals.sleepDebtHours ?? 0)
      ) {
        this.transport.broadcast({
          type: 'player_vitals',
          playerId: player.id,
          vitals: sleptVitals,
        });
      }
    }

    if (hzChanged) {
      this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
    }
  }
}
