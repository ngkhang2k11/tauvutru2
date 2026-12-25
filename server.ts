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
  canEmergencyOverrideDefense,
  canEmergencyOverrideOxygen,
  createBotBrain,
  findClearFollowPoint,
  findShipPath,
  getTargetCrewCount,
  howManyBotsShouldYield,
  howManyBotsToAdd,
  isOxygenBreachOverride,
  isOxygenCritical,
  isOxygenEmergency,
  isWartimeCaretaker,
  pickBalancedSpecialty,
  pickBotIdentity,
  pickRandomGreeting,
  pickRandomYieldMessage,
  tickCrewBots,
  type BotBrainState,
} from './src/shared/crewAi';
import {
  extinguishCabinFire,
  spawnCabinFire,
  tickCabinFires,
  ventRoomToSuppressFire,
} from './src/shared/cabinFire';
import {
  getWaveEnemySpec,
  markWaveCleared,
  startWaveDefense,
  stopWaveDefense,
} from './src/shared/waveDefense';
import {
  GALAXY_CHAT_MAX_MESSAGES,
  GALAXY_DOCK_RANGE,
  GALAXY_ENEMY_RESPAWN_MS,
  GALAXY_SCAN_DURATION_MS,
  GALAXY_SIZE,
  GALAXY_TRADE_OFFERS,
  GALAXY_TRADE_RANGE,
  GALAXY_WORLD_BOSS_INTERVAL_MS,
  SHARED_GALAXY_CODE,
  SHIP_COLOR_PRESETS,
  SHIP_COSMETIC_ICONS,
  buildGalaxySnapshot,
  clampGalaxyCoord,
  createDefaultGalaxyUpgrades,
  createInitialGalaxyEnemies,
  getGalaxyUpgradeCost,
  pickGalaxySpawnCoords,
  sanitizeAllianceName,
  sanitizeGalaxyChatText,
  sanitizeShipName,
  stepGalaxyShipPosition,
  type GalaxyAllianceInvite,
  type GalaxyChatMessage,
  type GalaxyEnemyNode,
  type GalaxyShipUpgrades,
  type GalaxyWorldEventState,
  type ShipCosmeticIcon,
} from './src/shared/openSpace';
import {
  BOARDING_BRIDGE,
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
import {
  MAX_BOARDING_HP,
  SHIP_AIRLOCK,
  SURPRISE_AMBUSH_SHIP_NAMES,
  applyLootFromEnemyRoom,
  applySabotageToEnemyRoom,
  beginBoardingRetreat,
  canRetreatFromBoarding,
  dockEnemyShip,
  ensureBoardingState,
  firePlayerBoardingAttack,
  getNextSurpriseAmbushDelayMs,
  getUnitHp5,
  isNearAirlock,
  isStrandedOnBridge,
  rescueStrandedBridgePlayers,
  retreatFromBoarding,
  syncVitalsFromHp5,
  tickBoardingSimulation,
} from './src/shared/boarding';
import {
  ARMORY_UPGRADE_CATALOG,
  PRISONER_RANSOM_OPTIONS,
  SQUAD_ROLE_META,
  addEscortShip,
  addPrisonerToBrig,
  applySalvageReward,
  createDeployable,
  createInitialArmoryUpgrades,
  getArmoryUpgradeCost,
  isNearBrigZone,
} from './src/shared/tacticalBoarding';
import {
  COUNTER_RAID_NAMES,
  ECO_TARGET_CREW_CLASSIC,
  ECO_TARGET_CREW_ZOMBIE,
  ESCORT_FORMATION_META,
  PRISONER_RECRUIT_COST,
  awardRankPoints,
  bumpCounterRaidThreat,
  getEscortUpgradeCost,
  getSoftAiCap,
} from './src/shared/crewProgress';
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
  getShipResources,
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
  ARMORY_WEAPON_RACK,
  BLACKOUT_COOLDOWN_MS,
  CHECKUP_DOCTOR_PAY,
  CHECKUP_HEAL_HP,
  CHECKUP_HEAL_MORALE,
  CHECKUP_HEAL_STAMINA,
  CHECKUP_INTERVAL_MS,
  CHECKUP_RANGE,
  DISGUISE_COOLDOWN_MS,
  DISGUISE_DURATION_MS,
  PERSONAL_UPGRADE_CATALOG,
  PORTABLE_MEDKIT_COST,
  SABOTEUR_DAMAGE_COOLDOWN_MS,
  createInitialPersonalUpgrades,
  getNextInitialCheckupAt,
  getPersonalBladderDrainMul,
  getPersonalUpgradeCost,
  isCheckupDue,
} from './src/shared/features';
import {
  EMERGENCY_COOLDOWN_SEC,
  INITIAL_EMERGENCY_COOLDOWN_SEC,
  INITIAL_KILL_COOLDOWN_SEC,
  KILL_COOLDOWN_SEC,
  REPORT_RANGE,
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
  INVENTORY_MAX_SLOTS,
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
  BASE_BREACH_PAY,
  BASE_MISSION_PAY,
  BASE_REPAIR_PAY,
  DOCTOR_REVIVE_PAY,
  INITIAL_CREDITS,
  NON_DOCTOR_REVIVE_PAY,
  MAX_TRANSFER_AMOUNT,
  MIN_TRANSFER_AMOUNT,
  canBuyCanteenItem,
  canJobDoMission,
  canJobRepair,
  canJobWeldBreach,
  computeAiCreditTransfers,
  computeDynamicBotJobReassignments,
  computeWorkSalary,
  getBrainSpecialtyForJob,
  getJobAsteroidOreBonus,
  getJobMeta,
  getJobMoraleBonus,
  getJobRepairBonusSec,
  isValidJobId,
  pickBalancedBotJob,
  REPAIR_SPECIALIST_JOBS,
} from './src/shared/jobs';
import {
  CARRY_RANGE,
  REQUIRED_CARRIERS,
  canJoinCarry,
  canTreatDowned,
  computeCarriedPosition,
  getCarrySpeedMultiplier,
  getReviveHp,
  isInsideMedbayForTreatment,
  stepRescueBotMove,
  type RescuePathCache,
} from './src/shared/rescue';
import {
  CCTV_SABOTAGE_COOLDOWN_MS,
  CCTV_SABOTAGE_DURATION_MS,
  DRONE_META,
  MERCHANT_OFFERS,
  ROUTE_META,
  SUB_ROLE_META,
  advanceCampaignProgress,
  assignSubRoles,
  buildShipDrone,
  canRescuedCrewJoin,
  canSabotageCctv,
  createInitialVoyageState,
  damageCampaignBoss,
  ensureVoyageState,
  getMoraleValue,
  getSectorMeta,
  hasResourceCost,
  spawnRandomVoyageEvent,
  spendResourceCost,
  tickPlayerMorale,
  tickShipDrones,
  upgradeShipDrone,
} from './src/shared/voyageSystems';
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
  type EnemyCrewUnit,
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
  type SubRole,
  type CampaignRouteKind,
  type DroneKind,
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
  'observatory',
  'sleep_bay',
  'robotics_bay',
  'navigation_archive',
  'water_plant',
  'shuttle_bay',
  'career_hall',
]);

interface RoomRecord {
  code: string;
  hostId: string;
  players: Map<string, { state: PlayerState; client: ClientRecord | null }>;
  botBrains: Map<string, BotBrainState>;
  rescuePaths: Map<string, RescuePathCache>;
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
  disguiseCooldowns: Map<string, number>;
  blackoutCooldowns: Map<string, number>;
  damageCooldowns: Map<string, number>;
  lastJobSwitchAt: Map<string, number>;
  lastAiTransferAt: Map<string, number>;
  nextJobRebalanceAt: number;
  nextSurpriseAmbushAt: number;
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
  subRoles: Map<string, SubRole>;
  lastFlashlightDrainAt: number;
  inSharedGalaxy: boolean;
  galaxyX: number;
  galaxyY: number;
  galaxyTargetX: number;
  galaxyTargetY: number;
  galaxyShipName: string;
  galaxyScanUntil: number;
  galaxyAllianceName: string | null;
  galaxyAllianceInvites: GalaxyAllianceInvite[];
  galaxyShipIcon: ShipCosmeticIcon;
  galaxyShipColorHex: string;
  galaxyUpgrades: GalaxyShipUpgrades;
  galaxyWins: number;
  galaxyKills: number;
  aiWeatherReactAt: number;
  aiStormReactAt: number;
  aiSosReactAt: number;
  aiNextMoraleBoostAt: number;
  aiNextBossStrikeAt: number;
  linkedBattleRoomCode: string | null;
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
const galaxyEnemies: GalaxyEnemyNode[] = createInitialGalaxyEnemies(Date.now());
const galaxyChatLog: GalaxyChatMessage[] = [];
let galaxyWorldEvent: GalaxyWorldEventState = {
  kind: 'none',
  title: '',
  description: '',
  startedAt: 0,
  endsAt: 0,
  nextEventAt: Date.now() + GALAXY_WORLD_BOSS_INTERVAL_MS,
  bossNodeId: null,
};

function pushGalaxyChat(msg: Omit<GalaxyChatMessage, 'id'>): void {
  galaxyChatLog.push({ ...msg, id: crypto.randomUUID() });
  if (galaxyChatLog.length > GALAXY_CHAT_MAX_MESSAGES) {
    galaxyChatLog.splice(0, galaxyChatLog.length - GALAXY_CHAT_MAX_MESSAGES);
  }
}

function spawnGalaxyWorldBoss(now: number): GalaxyEnemyNode {
  const existingIdx = galaxyEnemies.findIndex((e) => e.isWorldBoss);
  const bossNode: GalaxyEnemyNode = {
    id: `world_boss_${now}`,
    name: 'SIÊU CHIẾN HẠM VŨ TRỤ (SERVER BOSS)',
    x: clampGalaxyCoord(GALAXY_SIZE / 2 + (Math.random() - 0.5) * 180),
    y: clampGalaxyCoord(GALAXY_SIZE / 2 + (Math.random() - 0.5) * 180),
    maxHullHp: 240,
    threat: 3,
    isBoss: true,
    isWorldBoss: true,
  };
  if (existingIdx >= 0) {
    galaxyEnemies[existingIdx] = bossNode;
  } else {
    galaxyEnemies.push(bossNode);
  }
  galaxyWorldEvent = {
    kind: 'world_boss',
    title: 'SIÊU CHIẾN HẠM VŨ TRỤ ĐÃ XUẤT HIỆN!',
    description: 'Tập trung tại trung tâm bản đồ Vũ trụ 000 để săn Boss — rơi 200🪙 + Tinh thể hiếm!',
    startedAt: now,
    endsAt: now + 150_000,
    nextEventAt: now + GALAXY_WORLD_BOSS_INTERVAL_MS,
    bossNodeId: bossNode.id,
  };
  pushGalaxyChat({
    shipCode: 'SYS',
    shipName: 'HỆ THỐNG 000',
    senderName: 'RADAR',
    colorHex: '#fbbf24',
    allianceName: null,
    text: `👑 ${galaxyWorldEvent.title} ${galaxyWorldEvent.description}`,
    timestamp: now,
    isSystem: true,
  });
  return bossNode;
}

function buildGalaxyStateForRoom(room: RoomRecord, now: number) {
  const allShips = Array.from(rooms.values())
    .filter((r) => r.inSharedGalaxy && getRoomCounts(r).humans > 0)
    .map((r) => {
      const captain = Array.from(r.players.values()).find((p) => !p.state.isBot)?.state;
      return {
        shipCode: r.code,
        shipName: r.galaxyShipName,
        captainName: captain?.name ?? 'Thuyền trưởng',
        captainColorId: captain?.colorId ?? 'sky',
        shipIcon: r.galaxyShipIcon,
        shipColorHex: r.galaxyShipColorHex,
        allianceName: r.galaxyAllianceName,
        upgrades: r.galaxyUpgrades,
        wins: r.galaxyWins,
        kills: r.galaxyKills,
        x: r.galaxyX,
        y: r.galaxyY,
        targetX: r.galaxyTargetX,
        targetY: r.galaxyTargetY,
        crewCount: r.players.size,
        inBattle: Boolean(r.hazards.boarding?.active),
      };
    });
  return buildGalaxySnapshot({
    selfShipCode: room.code,
    selfX: room.galaxyX,
    selfY: room.galaxyY,
    selfTargetX: room.galaxyTargetX,
    selfTargetY: room.galaxyTargetY,
    scanActiveUntil: room.galaxyScanUntil,
    selfAllianceName: room.galaxyAllianceName,
    selfIcon: room.galaxyShipIcon,
    selfColorHex: room.galaxyShipColorHex,
    selfUpgrades: room.galaxyUpgrades,
    pendingAllianceInvites: room.galaxyAllianceInvites.filter((inv) => now - inv.createdAt < 120_000),
    chatMessages: galaxyChatLog,
    worldEvent: galaxyWorldEvent.kind !== 'none' ? galaxyWorldEvent : null,
    now,
    allShips,
    enemies: galaxyEnemies,
  });
}

function sendGalaxyStateToRoom(room: RoomRecord, now: number): void {
  if (!room.inSharedGalaxy) return;
  broadcast(room, { type: 'galaxy_state', galaxy: buildGalaxyStateForRoom(room, now) });
}

function broadcastGalaxyStates(now: number): void {
  for (const room of rooms.values()) {
    if (!room.inSharedGalaxy) continue;
    if (getRoomCounts(room).humans === 0) continue;
    sendGalaxyStateToRoom(room, now);
  }
}

function flipShipSide(side: 'k8' | 'enemy' | undefined): 'k8' | 'enemy' {
  return (side ?? 'k8') === 'enemy' ? 'k8' : 'enemy';
}

function getLinkedBattlePeer(room: RoomRecord): RoomRecord | null {
  if (!room.linkedBattleRoomCode) return null;
  const peer = rooms.get(room.linkedBattleRoomCode);
  if (
    !peer ||
    peer.code === room.code ||
    peer.linkedBattleRoomCode !== room.code ||
    !peer.hazards.boarding?.active ||
    !peer.hazards.boarding.enemyShip ||
    getRoomCounts(peer).humans === 0
  ) {
    return null;
  }
  return peer;
}

function mirrorCrewFromRoom(sourceRoom: RoomRecord, existingCrew?: EnemyCrewUnit[]): EnemyCrewUnit[] {
  const existingById = new Map<string, EnemyCrewUnit>();
  for (const u of existingCrew ?? []) existingById.set(u.id, u);
  const sourceStates = Array.from(sourceRoom.players.values())
    .map((e) => e.state)
    .filter((p) => !p.isDead)
    .sort((a, b) => Number(a.isBot) - Number(b.isBot));
  const captainId = sourceStates.find((p) => !p.isBot)?.id ?? sourceStates[0]?.id ?? null;

  return sourceStates.map((p): EnemyCrewUnit => {
    const prev = existingById.get(p.id);
    const hp5 = getUnitHp5(p);
    const role: EnemyCrewUnit['role'] =
      p.squadRole === 'medic'
        ? 'medic'
        : p.boardingRole === 'stay_behind'
          ? 'engineer'
          : p.shipId === 'enemy'
            ? 'counter_boarder'
            : 'defender';
    return {
      id: p.id,
      name: p.name,
      colorId: p.colorId,
      role,
      shipId: flipShipSide(p.shipId),
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      facing: p.facing,
      roomId: p.roomId,
      isMoving: p.isMoving,
      hp5,
      maxHp5: p.maxHp5 ?? MAX_BOARDING_HP,
      isDowned: Boolean(p.isDowned),
      carrierIds: [...(p.carrierIds ?? [])],
      carryingTargetId: prev?.carryingTargetId ?? null,
      targetRoomId: p.roomId ?? undefined,
      fireCd: 0,
      treatProgress: 0,
      repathAt: 0,
      capturedByPlayerId: prev?.capturedByPlayerId ?? null,
      inBrig: prev?.inBrig ?? false,
      isCommander: p.id === captainId,
    };
  });
}

function syncMirrorFromPeerToRoom(targetRoom: RoomRecord, peerRoom: RoomRecord): void {
  const targetBoarding = targetRoom.hazards.boarding;
  const peerBoarding = peerRoom.hazards.boarding;
  if (!targetBoarding?.active || !targetBoarding.enemyShip || !peerBoarding?.active) return;

  targetBoarding.enemyShip.crew = mirrorCrewFromRoom(peerRoom, targetBoarding.enemyShip.crew);

  // Mirror peer's live ally projectiles as visual-only enemy projectiles (zero double damage)
  const ownProjectiles = (targetBoarding.projectiles ?? []).filter((pr) => !pr.id.startsWith('mirror_'));
  const peerMirrored = (peerBoarding.projectiles ?? [])
    .filter((pr) => pr.team === 'ally' && !pr.id.startsWith('mirror_'))
    .map((pr) => ({
      ...pr,
      id: `mirror_${pr.id}`,
      shipId: flipShipSide(pr.shipId),
      team: 'enemy' as const,
    }));
  targetBoarding.projectiles = [...ownProjectiles, ...peerMirrored];
}

function createRoomRecord(
  hostId: string,
  hostName: unknown,
  preferredCode: unknown,
  rawGameMode: unknown,
  rawSettings: Partial<RoomSettings> | undefined,
  now: number,
  rawShipName?: unknown
): RoomRecord {
  const preferred = typeof preferredCode === 'string' ? normalizeRoomCode(preferredCode) : '';
  const code = preferred.length === 6 && !rooms.has(preferred) ? preferred : generateRoomCode();
  const gameMode = safeGameMode(rawGameMode);
  const settings = sanitizeRoomSettings(rawSettings, gameMode);
  const spawnCoords = pickGalaxySpawnCoords();
  const captainName = sanitizePlayerName(typeof hostName === 'string' ? hostName : '');
  const galaxyShipName = sanitizeShipName(rawShipName, captainName);
  const room: RoomRecord = {
    code,
    hostId,
    players: new Map(),
    botBrains: new Map(),
    rescuePaths: new Map(),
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
    disguiseCooldowns: new Map(),
    blackoutCooldowns: new Map(),
    damageCooldowns: new Map(),
    lastJobSwitchAt: new Map(),
    lastAiTransferAt: new Map(),
    nextJobRebalanceAt: now + 8000,
    nextSurpriseAmbushAt: now + getNextSurpriseAmbushDelayMs(0, true),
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
    subRoles: new Map(),
    lastFlashlightDrainAt: 0,
    inSharedGalaxy: true,
    galaxyX: spawnCoords.x,
    galaxyY: spawnCoords.y,
    galaxyTargetX: spawnCoords.x,
    galaxyTargetY: spawnCoords.y,
    galaxyShipName,
    galaxyScanUntil: 0,
    galaxyAllianceName: null,
    galaxyAllianceInvites: [],
    galaxyShipIcon: 'rocket',
    galaxyShipColorHex: '#22d3ee',
    galaxyUpgrades: createDefaultGalaxyUpgrades(),
    galaxyWins: 0,
    galaxyKills: 0,
    aiWeatherReactAt: 0,
    aiStormReactAt: 0,
    aiSosReactAt: 0,
    aiNextMoraleBoostAt: 0,
    aiNextBossStrikeAt: 0,
    linkedBattleRoomCode: null,
  };
  rooms.set(code, room);
  return room;
}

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
  const pub = buildPublicSocialState(
    {
      deadBodies: room.deadBodies,
      doorLocks: room.doorLocks,
      emergency: room.emergency,
      emergencyCooldownUntil: room.emergencyCooldownUntil,
      meeting: room.meeting,
      lastEjection: room.lastEjection,
      matchEnd: room.matchEnd,
      rosterLocked: false,
      gameMode: room.gameMode,
    },
    states,
    room.roles,
    recipientCooldowns
  );
  if (role === 'impostor') {
    const dis = room.disguiseCooldowns.get(recipientId);
    const blk = room.blackoutCooldowns.get(recipientId);
    const dmg = room.damageCooldowns.get(recipientId);
    return {
      ...pub,
      ...(typeof dis === 'number' ? { disguiseCooldowns: { [recipientId]: dis } } : {}),
      ...(typeof blk === 'number' ? { blackoutCooldowns: { [recipientId]: blk } } : {}),
      ...(typeof dmg === 'number' ? { damageCooldowns: { [recipientId]: dmg } } : {}),
    };
  }
  return pub;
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
  const subRole = role === 'crew' ? room.subRoles.get(playerId) ?? 'normal' : 'normal';
  send(entry.client.ws, {
    type: 'role_assigned',
    role,
    subRole,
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
  room.subRoles =
    room.gameMode === 'classic'
      ? assignSubRoles(ids, room.roles, Math.random)
      : new Map();
  for (const [id, entry] of room.players) {
    entry.state.specialty = room.specialties.get(id);
    entry.state.subRole = room.subRoles.get(id) ?? 'normal';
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
    entry.state.nextCheckupAt = getNextInitialCheckupAt(now);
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

function spawnBotInRoom(room: RoomRecord, now: number, announce: boolean, isRescued = false): PlayerState | null {
  if (room.players.size >= MAX_PLAYERS_PER_ROOM) return null;
  const states = Array.from(room.players.values()).map((e) => e.state);
  const identity = pickBotIdentity(states);
  const spawn = isRescued
    ? { x: getRoomById('shuttle_bay')?.waypointX ?? SPAWN_POINTS[0].x, y: getRoomById('shuttle_bay')?.waypointY ?? SPAWN_POINTS[0].y }
    : pickOpenSpawn(room);
  const botId = `bot_${++room.botSeq}_${crypto.randomBytes(2).toString('hex')}`;
  const botJob = pickBalancedBotJob(states);
  const botJobMeta = getJobMeta(botJob);

  const botState: PlayerState = {
    id: botId,
    name: isRescued ? `${identity.name} (SOS)` : identity.name,
    colorId: identity.colorId,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facing: 0,
    roomId: getRoomAtPoint(spawn.x, spawn.y),
    emote: isRescued ? 'wave' : null,
    emoteUntil: isRescued ? now + 4000 : 0,
    isMoving: false,
    isBot: true,
    ...(isRescued ? { isRescued: true } : {}),
    isDead: false,
    job: botJob,
    credits: INITIAL_CREDITS,
    vitals: createInitialVitals(),
    inventory: [],
    nextCheckupAt: getNextInitialCheckupAt(now),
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
      getBrainSpecialtyForJob(botJob) ?? pickBalancedSpecialty(room.botSeq)
    )
  );
  broadcast(room, { type: 'player_joined', player: botState });
  if (announce) {
    emitBotChatInRoom(
      room,
      botState,
      isRescued
        ? `Cảm ơn cả đội đã cứu tôi từ tàu SOS! Tôi nhận nghề ${botJobMeta?.icon ?? ''} ${botJobMeta?.name ?? botJob}.`
        : pickRandomGreeting(),
      now
    );
  }
  return botState;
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
  const botJob = room.players.get(playerId)?.state.job;
  room.botBrains.set(
    playerId,
    createBotBrain(playerId, x, y, now, Math.random, immediate, botJob ? getBrainSpecialtyForJob(botJob) : undefined)
  );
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
  room.pendingBotRefills++;
  room.nextBotSpawnAt = now + BOT_REFILL_DELAY_MS;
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
    nextCheckupAt: getNextInitialCheckupAt(now),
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
  send(client.ws, { type: 'galaxy_state', galaxy: buildGalaxyStateForRoom(room, now) });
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
      const room = createRoomRecord(
        client.id,
        msg.name,
        msg.preferredCode,
        msg.gameMode,
        msg.settings,
        now,
        msg.shipName
      );
      joinRoomInternal(client, room, msg.name, msg.colorId, true);
      broadcastGalaxyStates(now);
      break;
    }

    case 'join_room': {
      const code = normalizeRoomCode(typeof msg.roomCode === 'string' ? msg.roomCode : '');
      if (code === SHARED_GALAXY_CODE) {
        leaveCurrentRoom(client);
        const room = createRoomRecord(
          client.id,
          msg.name,
          undefined,
          'survival',
          undefined,
          now
        );
        joinRoomInternal(client, room, msg.name, msg.colorId, true);
        broadcastGalaxyStates(now);
        break;
      }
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
      // Allow real humans to join anytime (even after 5 minutes) when only AI bots fill remaining seats
      if (getRoomCounts(room).humans >= MAX_PLAYERS_PER_ROOM) {
        send(client.ws, {
          type: 'error',
          message: `Phòng ${code} đã đủ ${MAX_PLAYERS_PER_ROOM} người chơi.`,
        });
        return;
      }
      leaveCurrentRoom(client);
      joinRoomInternal(client, room, msg.name, msg.colorId, false);
      broadcastGalaxyStates(now);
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
      if (entry.state.isDowned && !entry.state.isDead) return;

      const allowBridge = Boolean(room.hazards.boarding?.active && room.hazards.boarding?.airlockOpen);
      const wasStrandedOnBridge = !allowBridge && isStrandedOnBridge(entry.state.x, entry.state.y);
      const fallbackX = wasStrandedOnBridge ? SHIP_AIRLOCK.portalX : entry.state.x;
      const fallbackY = wasStrandedOnBridge ? SHIP_AIRLOCK.portalY + 24 : entry.state.y;
      const clamped = clampToWalkable(Number(msg.x), Number(msg.y), fallbackX, fallbackY, allowBridge);
      const closedRooms = getClosedRoomSet(room.doorLocks, now);
      if (!entry.state.isDead && entry.state.shipId !== 'enemy' && isBlockedByClosedDoor(clamped.x, clamped.y, PLAYER_RADIUS, closedRooms)) {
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

      // Drag any downed teammate if 1 carrier (slow) or 2 carriers (fast) are holding them
      for (const other of room.players.values()) {
        if (!other.state.isDowned || !other.state.carrierIds?.includes(client.id)) continue;
        if (other.state.carrierIds.length >= 1) {
          const carriers = other.state.carrierIds
            .map((cid) => room.players.get(cid)?.state)
            .filter((s): s is PlayerState => Boolean(s && !s.isDead && !s.isDowned));
          const pos = computeCarriedPosition(carriers);
          if (pos) {
            const cPos = clampToWalkable(pos.x, pos.y, other.state.x, other.state.y);
            other.state.x = cPos.x;
            other.state.y = cPos.y;
            other.state.roomId = getRoomAtPoint(cPos.x, cPos.y);
            other.state.isMoving = true;
            broadcast(room, {
              type: 'player_moved',
              playerId: other.state.id,
              x: cPos.x,
              y: cPos.y,
              vx: 0,
              vy: 0,
              facing: other.state.facing,
              isMoving: false,
              roomId: other.state.roomId,
            });
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: other.state.id,
              isDowned: true,
              carrierIds: other.state.carrierIds,
              x: cPos.x,
              y: cPos.y,
              roomId: other.state.roomId,
            });
          }
        }
      }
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
      const stationRoomId = REPAIR_STATION_MAP.get(msg.stationId)?.roomId;
      const warCaretaker = isWartimeCaretaker(entry.state, room.hazards);
      const jobCheck = canJobRepair(entry.state.job, stationRoomId);
      if (!jobCheck.ok && !warCaretaker) {
        if (!entry.state.isBot) {
          send(entry.client?.ws, { type: 'error', message: jobCheck.reason ?? 'Không đúng chuyên ngành sửa chữa!' });
        }
        return;
      }
      const repairRes = getShipResources(room.hazards);
      if ((repairRes.spareParts ?? 0) < 1 && !warCaretaker) {
        if (!entry.state.isBot) {
          send(entry.client?.ws, {
            type: 'error',
            message: 'Thiếu Linh kiện sửa chữa! Cần Lọc quặng / Xưởng robot / Mở kiện hàng.',
          });
        }
        return;
      }
      const wasEmergency = room.emergency?.active && room.emergency.stationId === msg.stationId;
      const res = markStationRepaired(room.repairs, msg.stationId, entry.state.name, now);
      room.repairs = res.round;
      if (wasEmergency) {
        room.emergency = null;
        emitSystemChatInRoom(room, `${entry.state.name} đã khắc phục thành công lỗi khẩn cấp!`, now);
        broadcastSocialState(room);
      }
      if (res.changed) {
        const curRes = getShipResources(room.hazards);
        room.hazards = {
          ...room.hazards,
          resources: {
            ...curRes,
            spareParts: Math.max(0, (curRes.spareParts ?? 0) - 1),
          },
        };
        broadcast(room, { type: 'hazard_state', hazards: room.hazards });
        const combo = applyMissionCombo(entry.state, now);
        entry.state.missionCombo = combo.nextCombo;
        entry.state.comboExpiresAt = combo.comboExpiresAt;
        const roomName = getRoomById(REPAIR_STATION_MAP.get(msg.stationId)?.roomId)?.shortName ?? 'trạm';
        entry.state.currentTask = `Vừa sửa ${roomName}`;
        const isEngineer = entry.state.specialty === 'engineer';
        const engBonus = isEngineer ? 20 : 0;
        const jobTimeBonus = getJobRepairBonusSec(entry.state.job);
        if (jobTimeBonus > 0) {
          room.repairs = addBonusTime(room.repairs, jobTimeBonus);
        }
        const repairRoomId = REPAIR_STATION_MAP.get(msg.stationId)?.roomId;
        const repairPay = computeWorkSalary(entry.state.job, repairRoomId, BASE_REPAIR_PAY);
        entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + repairPay;
        send(entry.client?.ws, {
          type: 'player_rescue_state',
          playerId: entry.state.id,
          credits: entry.state.credits,
        });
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
        now,
        room.subRoles.get(client.id)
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

      // Non-chefs cannot self-cook at dining — they must buy food with salary credits at the Canteen!
      if (mission.type === 'cook' && entry.state.job !== 'chef') {
        if (!entry.state.isBot) {
          send(entry.client?.ws, {
            type: 'error',
            message: 'Bạn không phải Đầu bếp nên không thể tự nấu ăn! Hãy dùng tiền lương mua đồ ăn tại quầy Căng tin [F].',
          });
        }
        return;
      }
      // AI doctors never self-examine/consume ship medkits — medkits are reserved strictly for patients.
      if (mission.type === 'heal' && entry.state.isBot && entry.state.job === 'doctor') {
        return;
      }

      // Strict specialty gating for ALL players (humans and AI bots) on work rooms with a dedicated job
      const jobCheck = canJobDoMission(entry.state.job, mission.roomId);
      if (!jobCheck.ok) {
        if (!entry.state.isBot) {
          send(entry.client?.ws, { type: 'error', message: jobCheck.reason ?? 'Không đúng chuyên ngành!' });
        }
        return;
      }

      const costCheck = checkMissionResourceCost(room.hazards, mission.type, now);
      if (!costCheck.ok) {
        if (costCheck.reason) {
          send(entry.client?.ws, { type: 'error', message: costCheck.reason });
        }
        return;
      }

      let hz: ShipHazardState = applyMissionResourceDelta({ ...room.hazards }, mission.type, now);
      const salaryPay = computeWorkSalary(entry.state.job, mission.roomId, BASE_MISSION_PAY);
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + salaryPay;
      send(entry.client?.ws, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        credits: entry.state.credits,
      });
      let repairsChanged = false;
      let eventKind: 'shield_recharged' | 'asteroid_defeated' | 'mission_done' = 'mission_done';
      let eventMessage = `${entry.state.name} hoàn thành: ${mission.shortName} (+${salaryPay}🪙)!`;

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
          eventMessage = `${entry.state.name} (Đầu bếp) nấu xong mẻ đồ ăn (-1 Lương thực → +3 Suất ăn, +${salaryPay}🪙 lương)!`;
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
          eventMessage = `${entry.state.name} nghỉ ngơi tại Phòng khách (+25 thể lực, +20 tinh thần)!`;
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
          eventMessage = `${entry.state.name} mở kiện tiếp tế (+8 đạn, +1 Lương, +1 Y tế, +1 Linh kiện)!`;
          break;
        case 'hydro_harvest':
          hz = {
            ...hz,
            crewScore: hz.crewScore + 80,
            oxygenLevel: Math.min(100, hz.oxygenLevel + 14),
          };
          eventMessage = `${entry.state.name} thu hoạch rau thủy canh (+2 Lương thực, +14% O₂)!`;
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
            ? `${entry.state.name} (Thợ máy) điều chế quặng → +3 Tinh thể, +3 Dầu, +2 Linh kiện, +6 Đạn!`
            : `${entry.state.name} điều chế quặng → +2 Tinh thể, +2 Dầu, +2 Linh kiện, +6 Đạn!`;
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
          eventMessage = `${entry.state.name} lắp ráp robot tại Xưởng cơ khí (+1 Kiện, +2 Linh kiện, +3 Đạn)!`;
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
        case 'shuttle_prep': {
          const oreExtra = getJobAsteroidOreBonus(entry.state.job);
          const r = hz.resources ?? { rawOre: 0, crystals: 0, engineOil: 0, supplyCrates: 0, rations: 0, medkits: 0 };
          hz = {
            ...hz,
            crewScore: hz.crewScore + 85 + (oreExtra > 0 ? 25 : 0),
            ...(oreExtra > 0 ? { resources: { ...r, rawOre: Math.min(30, r.rawOre + oreExtra) } } : {}),
          };
          eventMessage = `${entry.state.name} hoàn tất chuyến trinh sát con thoi (+${2 + oreExtra} Quặng, +1 TT)!`;
          break;
        }
        case 'assign_career': {
          const v = entry.state.vitals ?? createInitialVitals();
          entry.state.vitals = { ...v, morale: Math.min(100, (v.morale ?? 85) + 12 + getJobMoraleBonus(entry.state.job)) };
          send(entry.client?.ws, { type: 'player_vitals', playerId: entry.state.id, vitals: entry.state.vitals });
          hz = { ...hz, crewScore: hz.crewScore + 60 };
          eventMessage = `${entry.state.name} cập nhật phân công nghề nghiệp (+12 Tinh thần, +60đ)!`;
          break;
        }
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
      const weldCheck = canJobWeldBreach(entry.state.job);
      if (!weldCheck.ok) {
        if (!entry.state.isBot) {
          send(client.ws, { type: 'error', message: weldCheck.reason ?? 'Không đúng chuyên ngành hàn vỏ tàu!' });
        }
        return;
      }
      const weldRes = getShipResources(room.hazards);
      if ((weldRes.spareParts ?? 0) < 1) {
        if (!entry.state.isBot) {
          send(client.ws, {
            type: 'error',
            message: 'Thiếu Linh kiện hàn vỏ tàu! Cần Lọc quặng / Xưởng robot / Mở kiện hàng.',
          });
        }
        return;
      }
      const welded = weldHullBreach(room.hazards, entry.state.x, entry.state.y, msg.breachId);
      if (!welded.ok) {
        send(client.ws, { type: 'error', message: welded.reason });
        return;
      }
      const postWeldRes = getShipResources(welded.state);
      room.hazards = {
        ...welded.state,
        resources: {
          ...postWeldRes,
          spareParts: Math.max(0, (postWeldRes.spareParts ?? 0) - 1),
        },
      };
      const weldPay =
        entry.state.job === 'mechanic' || entry.state.job === 'electrician'
          ? Math.round(BASE_BREACH_PAY * 1.5)
          : BASE_BREACH_PAY;
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + weldPay;
      send(entry.client?.ws, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        credits: entry.state.credits,
      });
      const rn = getRoomById(welded.welded.roomId)?.shortName ?? welded.welded.roomId;
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'breach_welded',
          message: `${entry.state.name} đã hàn kín vết nứt tại ${rn} (+${weldPay}🪙 lương)!`,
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

    case 'voyage_action': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      const voyage = ensureVoyageState(room.hazards, now);

      if (msg.action === 'stabilize_storm') {
        if (!voyage.activeEvent || voyage.activeEvent.kind !== 'magnetic_storm' || voyage.activeEvent.resolved) return;
        voyage.activeEvent = { ...voyage.activeEvent, resolved: true, outcomeText: `${entry.state.name} đã ổn định sóng liên lạc!` };
        room.hazards = { ...room.hazards, crewScore: room.hazards.crewScore + 45, voyage: { ...voyage } };
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: { id: crypto.randomUUID(), kind: 'voyage_event', message: `${entry.state.name} đã ổn định lại Bão từ tại Liên lạc!`, timestamp: now },
        });
      } else if (msg.action === 'rescue_sos') {
        const ev = voyage.activeEvent;
        if (!ev || ev.kind !== 'sos_ship' || ev.resolved) return;
        const wanted = Math.max(1, Math.min(3, ev.survivorCount ?? 1));
        const openSlots = canRescuedCrewJoin(room.players.size, MAX_PLAYERS_PER_ROOM);
        const actualRescued = Math.min(wanted, openSlots);
        for (let i = 0; i < actualRescued; i++) {
          spawnBotInRoom(room, now, true, true);
        }
        voyage.rescuedCount += actualRescued;
        const res = { ...room.hazards.resources };
        res.rawOre = Math.min(99, res.rawOre + 3);
        res.crystals = Math.min(99, res.crystals + 2);
        res.supplyCrates = Math.min(99, res.supplyCrates + 2);
        let outcome = `Đã cứu ${actualRescued}/${wanted} người sống sót · +3 Quặng, +2 TT, +2 Hàng!`;
        if (ev.hasRisk) {
          const infected = maybeSpawnOutbreakNest({ ...room.hazards, resources: res }, now);
          if (infected.spawnedNest) {
            room.hazards = { ...infected.state, resources: res };
            outcome += ' ⚠ Cảnh báo: Có ký sinh trùng lẻn lên tàu!';
          } else {
            room.hazards = { ...room.hazards, resources: res };
          }
        } else {
          room.hazards = { ...room.hazards, resources: res };
        }
        voyage.activeEvent = { ...ev, resolved: true, outcomeText: outcome };
        room.hazards = { ...room.hazards, crewScore: room.hazards.crewScore + 65, voyage: { ...voyage } };
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: { id: crypto.randomUUID(), kind: 'sos_rescued', message: `Tàu SOS: ${outcome}`, timestamp: now },
        });
      } else if (msg.action === 'claim_planet') {
        if (!voyage.campaign.planetStopAvailable) return;
        const sector = getSectorMeta(voyage.campaign.sectorIndex);
        const routeMul = ROUTE_META[voyage.campaign.selectedRoute].oreMul;
        const oreGain = sector.rewardOre * routeMul;
        const cryGain = sector.rewardCrystals;
        const res = { ...room.hazards.resources };
        res.rawOre = Math.min(99, res.rawOre + oreGain);
        res.crystals = Math.min(99, res.crystals + cryGain);
        res.rations = Math.min(99, res.rations + 2);
        voyage.campaign.planetStopAvailable = false;
        voyage.campaign.planetClaimedCount += 1;
        room.hazards = { ...room.hazards, resources: res, crewScore: room.hazards.crewScore + 80, voyage: { ...voyage } };
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: { id: crypto.randomUUID(), kind: 'planet_harvested', message: `Đội thám hiểm thu hoạch +${oreGain} Quặng, +${cryGain} Tinh thể, +2 Lương thực!`, timestamp: now },
        });
      } else if (msg.action === 'strike_boss') {
        if (!voyage.campaign.bossActive) return;
        if (room.hazards.ammoCount <= 0) {
          send(entry.client?.ws, { type: 'error', message: 'Cần ít nhất 1 Đạn để khai hỏa vào Trùm!' });
          return;
        }
        const dmg = 35;
        const hit = damageCampaignBoss(voyage, dmg);
        const nextAmmo = Math.max(0, room.hazards.ammoCount - 1);
        const res = { ...room.hazards.resources };
        if (hit.defeated && hit.clearedSector) {
          res.rawOre = Math.min(99, res.rawOre + hit.clearedSector.rewardOre);
          res.crystals = Math.min(99, res.crystals + hit.clearedSector.rewardCrystals);
          res.medkits = Math.min(99, res.medkits + 2);
        }
        room.hazards = {
          ...room.hazards,
          ammoCount: nextAmmo,
          resources: res,
          crewScore: room.hazards.crewScore + (hit.defeated ? 150 : 25),
          voyage: { ...voyage },
        };
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: hit.defeated ? 'boss_defeated' : 'boss_hit',
            message: hit.defeated
              ? `HẠ GỤC ${hit.clearedSector?.bossName}! Chuyển sang chương: ${hit.nextSector?.name}!`
              : `${entry.state.name} bắn trúng ${voyage.campaign.bossName} (-${dmg} HP · còn ${voyage.campaign.bossHp}/${voyage.campaign.bossMaxHp})`,
            timestamp: now,
          },
        });
      } else if (msg.action === 'boost_morale') {
        const curV = entry.state.vitals ?? createInitialVitals();
        const boost = entry.state.roomId === 'lounge' || entry.state.roomId === 'zen_oxygen' ? 18 : 12;
        const nextMorale = Math.min(100, getMoraleValue(curV) + boost);
        entry.state.vitals = { ...curV, morale: nextMorale, stamina: Math.min(100, curV.stamina + 10) };
        send(entry.client?.ws, { type: 'player_vitals', playerId: entry.state.id, vitals: entry.state.vitals });
        broadcast(room, {
          type: 'hazard_state',
          hazards: { ...room.hazards, crewScore: room.hazards.crewScore + 10 },
          event: { id: crypto.randomUUID(), kind: 'morale_boosted', message: `${entry.state.name} hồi phục Tinh thần (+${boost} · ${Math.round(nextMorale)}%)!`, timestamp: now },
        });
      }
      break;
    }

    case 'merchant_trade': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      const voyage = ensureVoyageState(room.hazards, now);
      if (!voyage.activeEvent || voyage.activeEvent.kind !== 'merchant_ship' || voyage.activeEvent.resolved) {
        send(entry.client?.ws, { type: 'error', message: 'Hiện không có tàu thương nhân nào đang cập bến.' });
        return;
      }
      if ((voyage.merchantTradesLeft ?? 0) <= 0) {
        send(entry.client?.ws, { type: 'error', message: 'Thương nhân đã hết lượt giao dịch!' });
        return;
      }
      const offer = MERCHANT_OFFERS.find((o) => o.id === msg.offerId);
      if (!offer) return;
      const res = { ...room.hazards.resources };
      if (!hasResourceCost(res, offer.cost)) {
        send(entry.client?.ws, { type: 'error', message: `Chưa đủ tài nguyên (${offer.costLabel}).` });
        return;
      }
      spendResourceCost(res, offer.cost);
      if (offer.giveResources) {
        for (const [k, v] of Object.entries(offer.giveResources) as [keyof typeof res, number][]) {
          res[k] = Math.min(99, (res[k] ?? 0) + (v ?? 0));
        }
      }
      let nextAmmo = room.hazards.ammoCount;
      if (offer.giveAmmo) nextAmmo = Math.min(99, nextAmmo + offer.giveAmmo);
      if (offer.giveItem) {
        const added = addOrRefillInventoryItem(entry.state.inventory, offer.giveItem, now);
        entry.state.inventory = added.inventory;
        sendInventoryToEntry(room, entry.state.id);
      }
      voyage.merchantTradesLeft = Math.max(0, (voyage.merchantTradesLeft ?? 1) - 1);
      if (voyage.merchantTradesLeft === 0) {
        voyage.activeEvent = { ...voyage.activeEvent, resolved: true, outcomeText: 'Đã giao dịch hết hàng!' };
      }
      room.hazards = { ...room.hazards, resources: res, ammoCount: nextAmmo, voyage: { ...voyage } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: { id: crypto.randomUUID(), kind: 'merchant_trade', message: `${entry.state.name} đổi ${offer.costLabel} lấy ${offer.label}!`, timestamp: now },
      });
      break;
    }

    case 'select_route': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      const route: CampaignRouteKind = msg.route === 'risky_shortcut' ? 'risky_shortcut' : 'safe_detour';
      const voyage = ensureVoyageState(room.hazards, now);
      voyage.campaign.selectedRoute = route;
      voyage.lastObservatoryScanAt = now;
      room.hazards = { ...room.hazards, voyage: { ...voyage } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: { id: crypto.randomUUID(), kind: 'voyage_event', message: `${entry.state.name} chọn tuyến: ${ROUTE_META[route].name}!`, timestamp: now },
      });
      break;
    }

    case 'drone_action': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      const kind: DroneKind =
        msg.kind === 'repair' || msg.kind === 'collector' || msg.kind === 'scout' || msg.kind === 'medic'
          ? msg.kind
          : 'repair';
      const voyage = ensureVoyageState(room.hazards, now);
      const res = { ...room.hazards.resources };
      if (msg.action === 'build') {
        const built = buildShipDrone(voyage, res, kind, now);
        if (!built.ok || !built.drone) {
          send(entry.client?.ws, { type: 'error', message: built.error ?? 'Không thể chế tạo drone.' });
          return;
        }
        room.hazards = { ...room.hazards, resources: res, crewScore: room.hazards.crewScore + 40, voyage: { ...voyage } };
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: { id: crypto.randomUUID(), kind: 'drone_built', message: `${entry.state.name} chế tạo ${built.drone.name} tại Xưởng Robot!`, timestamp: now },
        });
      } else {
        const up = upgradeShipDrone(voyage, res, kind);
        if (!up.ok || !up.drone) {
          send(entry.client?.ws, { type: 'error', message: up.error ?? 'Không thể nâng cấp drone.' });
          return;
        }
        room.hazards = { ...room.hazards, resources: res, crewScore: room.hazards.crewScore + 35, voyage: { ...voyage } };
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: { id: crypto.randomUUID(), kind: 'drone_upgraded', message: `${entry.state.name} nâng cấp ${DRONE_META[kind].name} lên Cấp ${up.drone.level}!`, timestamp: now },
        });
      }
      break;
    }

    case 'sabotage_cctv': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd || room.meeting?.active) return;
      const voyage = ensureVoyageState(room.hazards, now);
      const check = canSabotageCctv(
        room.roles.get(client.id),
        room.subRoles.get(client.id),
        Boolean(room.hazards.powerOutage),
        voyage,
        now
      );
      if (!check.ok) {
        if (check.reason) send(entry.client?.ws, { type: 'error', message: check.reason });
        return;
      }
      voyage.cctvDisabledUntil = now + CCTV_SABOTAGE_DURATION_MS;
      voyage.cctvSabotageCooldownUntil = now + CCTV_SABOTAGE_COOLDOWN_MS;
      room.hazards = { ...room.hazards, voyage: { ...voyage } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: { id: crypto.randomUUID(), kind: 'cctv_sabotaged', message: '⚠ Nguồn Camera an ninh (CCTV) vừa bị cắt đột ngột!', timestamp: now },
      });
      break;
    }

    case 'select_job': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned || room.matchEnd) return;
      if (!isValidJobId(msg.job)) return;
      entry.state.job = msg.job;
      const meta = getJobMeta(msg.job);
      entry.state.currentTask = meta ? `Nghề: ${meta.shortName}` : entry.state.currentTask;
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        job: entry.state.job,
      });
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'job_changed',
          message: `${entry.state.name} đã nhận nghề ${meta?.icon ?? ''} ${meta?.name ?? msg.job}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'carry_downed': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      const target = typeof msg.targetId === 'string' ? room.players.get(msg.targetId) : undefined;
      if (!entry || !target || room.matchEnd || room.meeting?.active) return;
      const check = canJoinCarry(entry.state, target.state, CARRY_RANGE);
      if (!check.ok) {
        if (check.reason) send(entry.client?.ws, { type: 'error', message: check.reason });
        return;
      }
      // Detach rescuer from any previous downed teammate first
      for (const other of room.players.values()) {
        if (other.state.id !== target.state.id && other.state.carrierIds?.includes(entry.state.id)) {
          other.state.carrierIds = other.state.carrierIds.filter((id) => id !== entry.state.id);
          broadcast(room, {
            type: 'player_rescue_state',
            playerId: other.state.id,
            isDowned: Boolean(other.state.isDowned),
            carrierIds: other.state.carrierIds,
          });
        }
      }
      const nextCarriers = [...(target.state.carrierIds ?? []), entry.state.id].slice(0, REQUIRED_CARRIERS);
      target.state.carrierIds = nextCarriers;
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: target.state.id,
        isDowned: true,
        carrierIds: nextCarriers,
      });
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'player_carried',
          message:
            nextCarriers.length >= REQUIRED_CARRIERS
              ? `${entry.state.name} cùng đồng đội đang khiêng nhanh ${target.state.name} về Phòng Y tế (2/2)!`
              : `${entry.state.name} đang khiêng chậm ${target.state.name} về Phòng Y tế (1/2) — vào phụ để khiêng nhanh hơn!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'drop_downed': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      for (const other of room.players.values()) {
        if (msg.targetId && other.state.id !== msg.targetId) continue;
        if (!other.state.carrierIds?.includes(entry.state.id)) continue;
        other.state.carrierIds = other.state.carrierIds.filter((id) => id !== entry.state.id);
        broadcast(room, {
          type: 'player_rescue_state',
          playerId: other.state.id,
          isDowned: Boolean(other.state.isDowned),
          carrierIds: other.state.carrierIds,
        });
      }
      break;
    }

    case 'treat_downed': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      const target = typeof msg.targetId === 'string' ? room.players.get(msg.targetId) : undefined;
      if (!entry || !target || room.matchEnd || room.meeting?.active) return;
      const medRes = getShipResources(room.hazards);
      const check = canTreatDowned(entry.state, target.state, undefined, true, medRes.medkits);
      if (!check.ok) {
        if (!entry.state.isBot && check.reason) send(entry.client?.ws, { type: 'error', message: check.reason });
        return;
      }
      room.hazards = {
        ...room.hazards,
        resources: {
          ...medRes,
          medkits: Math.max(0, medRes.medkits - 1),
        },
      };
      const reviveHp = getReviveHp(entry.state.job);
      const doctorPay = entry.state.job === 'doctor' ? DOCTOR_REVIVE_PAY : NON_DOCTOR_REVIVE_PAY;
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + doctorPay;
      send(entry.client?.ws, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        credits: entry.state.credits,
      });
      target.state.isDowned = false;
      target.state.downedAt = undefined;
      target.state.carrierIds = [];
      target.state.treatmentProgress = 0;
      const tv = target.state.vitals ?? createInitialVitals();
      target.state.vitals = {
        ...tv,
        hp: reviveHp,
        hunger: Math.max(tv.hunger, 55),
        stamina: Math.max(tv.stamina, 65),
        morale: Math.min(100, (tv.morale ?? 80) + 10),
      };
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: target.state.id,
        isDowned: false,
        carrierIds: [],
        treatmentProgress: 0,
      });
      broadcast(room, {
        type: 'player_vitals',
        playerId: target.state.id,
        vitals: target.state.vitals,
      });
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'player_revived',
          message: `${entry.state.name} đã chữa trị thành công cho ${target.state.name} (+${reviveHp} HP, +${doctorPay}🪙 lương)!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'buy_food': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned || room.matchEnd || room.meeting?.active) return;
      if (entry.state.roomId !== 'dining') {
        send(entry.client?.ws, {
          type: 'error',
          message: 'Hãy vào Phòng nấu ăn (Căng tin) để mua đồ ăn!',
        });
        return;
      }
      if (typeof msg.itemId !== 'string') return;
      const curCredits = entry.state.credits ?? INITIAL_CREDITS;
      const curRes = getShipResources(room.hazards);
      const check = canBuyCanteenItem(curCredits, msg.itemId, curRes);
      if (!check.ok || !check.item) {
        if (check.reason) send(entry.client?.ws, { type: 'error', message: check.reason });
        return;
      }
      const item = check.item;
      if (item.grantInventoryItem) {
        const curInv = entry.state.inventory ?? [];
        const hasExisting = curInv.some((it) => it.type === item.grantInventoryItem);
        if (!hasExisting && curInv.length >= INVENTORY_MAX_SLOTS) {
          send(entry.client?.ws, {
            type: 'error',
            message: 'Túi đồ đã đầy (6 ô)! Hãy dùng hoặc bỏ bớt vật phẩm.',
          });
          return;
        }
      }
      room.hazards = {
        ...room.hazards,
        resources: {
          ...curRes,
          ...(item.mealCost ? { cookedMeals: Math.max(0, (curRes.cookedMeals ?? 0) - item.mealCost) } : {}),
          ...(item.medkitCost ? { medkits: Math.max(0, curRes.medkits - item.medkitCost) } : {}),
        },
      };
      entry.state.credits = curCredits - item.price;
      let chefTipNote = '';
      if (item.mealCost && item.mealCost > 0) {
        const chefEntry = Array.from(room.players.values()).find(
          (p) => !p.state.isDead && p.state.job === 'chef' && p.state.id !== entry.state.id
        );
        if (chefEntry) {
          const tip = Math.floor(item.price * 0.5);
          chefEntry.state.credits = (chefEntry.state.credits ?? INITIAL_CREDITS) + tip;
          if (!chefEntry.state.isBot) {
            send(chefEntry.client?.ws, {
              type: 'player_rescue_state',
              playerId: chefEntry.state.id,
              credits: chefEntry.state.credits,
            });
          }
          chefTipNote = ` · Đầu bếp ${chefEntry.state.name} +${tip}🪙`;
        }
      }
      if (item.grantInventoryItem) {
        const added = addOrRefillInventoryItem(entry.state.inventory ?? [], item.grantInventoryItem, now);
        entry.state.inventory = added.inventory;
        send(entry.client?.ws, {
          type: 'player_rescue_state',
          playerId: entry.state.id,
          credits: entry.state.credits,
        });
        sendInventoryToEntry(room, entry.state.id);
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'food_bought',
            message: `${entry.state.name} mua ${item.icon} ${item.name} cất vào túi đồ (-${item.price}🪙${chefTipNote})!`,
            timestamp: now,
          },
        });
        break;
      }
      const cv = entry.state.vitals ?? createInitialVitals();
      const bladderDrop = item.id === 'space_coffee' || item.id === 'zen_tea' || item.id === 'smoothie_boost' ? 5 : 3;
      entry.state.vitals = {
        ...cv,
        hunger: Math.min(100, cv.hunger + item.hunger),
        hp: Math.min(100, cv.hp + item.hp),
        stamina: Math.min(100, cv.stamina + item.stamina),
        morale: Math.min(100, (cv.morale ?? 80) + item.morale),
        bladder: Math.max(0, (cv.bladder ?? 100) - bladderDrop),
        antivirusCharges: Math.min(6, cv.antivirusCharges + (item.antivirusCharges ?? 0)),
      };
      send(entry.client?.ws, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        credits: entry.state.credits,
      });
      send(entry.client?.ws, {
        type: 'player_vitals',
        playerId: entry.state.id,
        vitals: entry.state.vitals,
      });
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'food_bought',
          message: `${entry.state.name} mua ${item.icon} ${item.name} (-${item.price}🪙${chefTipNote})!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'use_restroom': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned || room.matchEnd || room.meeting?.active) return;
      if (entry.state.roomId !== 'restroom') {
        send(entry.client?.ws, {
          type: 'error',
          message: 'Hãy vào Phòng Vệ sinh để giải quyết nhu cầu!',
        });
        return;
      }
      const cv = entry.state.vitals ?? createInitialVitals();
      entry.state.vitals = {
        ...cv,
        bladder: 100,
        stamina: Math.min(100, cv.stamina + 10),
        morale: Math.min(100, (cv.morale ?? 80) + 12),
      };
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
          kind: 'restroom_used',
          message: 'Đã đi vệ sinh xong! Thoải mái hẳn (WC 100% · +12 Tinh thần).',
          timestamp: now,
        },
      });
      break;
    }

    case 'buy_personal_upgrade': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      const curCredits = entry.state.credits ?? INITIAL_CREDITS;
      if (msg.key === 'medkit') {
        if (curCredits < PORTABLE_MEDKIT_COST) {
          send(entry.client?.ws, { type: 'error', message: `Cần ${PORTABLE_MEDKIT_COST}🪙 để mua Túi y tế cầm tay.` });
          return;
        }
        entry.state.credits = curCredits - PORTABLE_MEDKIT_COST;
        const cv = entry.state.vitals ?? createInitialVitals();
        entry.state.vitals = {
          ...cv,
          hp: Math.min(100, cv.hp + 40),
          stamina: Math.min(100, cv.stamina + 25),
          morale: Math.min(100, (cv.morale ?? 80) + 6),
        };
        send(entry.client?.ws, { type: 'player_rescue_state', playerId: entry.state.id, credits: entry.state.credits });
        send(entry.client?.ws, { type: 'player_vitals', playerId: entry.state.id, vitals: entry.state.vitals });
        break;
      }
      const key = msg.key;
      if (!(key in PERSONAL_UPGRADE_CATALOG)) return;
      const meta = PERSONAL_UPGRADE_CATALOG[key];
      const upg = { ...createInitialPersonalUpgrades(), ...(entry.state.personalUpgrades ?? {}) };
      if (upg[key] >= meta.maxLv) return;
      const cost = getPersonalUpgradeCost(upg, key);
      if (curCredits < cost) {
        send(entry.client?.ws, { type: 'error', message: `Cần ${cost}🪙 để nâng cấp ${meta.shortName}.` });
        return;
      }
      entry.state.credits = curCredits - cost;
      upg[key] += 1;
      entry.state.personalUpgrades = upg;
      send(entry.client?.ws, { type: 'player_rescue_state', playerId: entry.state.id, credits: entry.state.credits });
      broadcast(room, { type: 'player_features', playerId: entry.state.id, personalUpgrades: upg });
      send(entry.client?.ws, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: { id: crypto.randomUUID(), kind: 'personal_upgrade', message: `Đã nâng cấp ${meta.icon} ${meta.name} lên Lv.${upg[key]}!`, timestamp: now },
      });
      break;
    }

    case 'ai_command': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      const livingBots = Array.from(room.players.values())
        .filter((e) => e.state.isBot && !e.state.isDead && !e.state.isDowned && room.botBrains.has(e.state.id))
        .sort(
          (a, b) =>
            Math.hypot(a.state.x - entry.state.x, a.state.y - entry.state.y) -
            Math.hypot(b.state.x - entry.state.x, b.state.y - entry.state.y)
        );
      const maxAssign = 2 + (entry.state.personalUpgrades?.radioLv ?? 0);
      let label = `${entry.state.name} đã gửi lệnh tới AI.`;
      if (msg.command === 'follow') {
        const toAssign = livingBots.slice(0, maxAssign);
        toAssign.forEach((b, idx) => {
          const brain = room.botBrains.get(b.state.id);
          if (!brain) return;
          const prefAng = (idx * 2.1) + Math.atan2(b.state.y - entry.state.y, b.state.x - entry.state.x);
          const spot = findClearFollowPoint(entry.state.x, entry.state.y, prefAng, 74);
          const route = findShipPath(b.state.x, b.state.y, spot.x, spot.y);
          brain.goalKind = 'idle';
          brain.targetId = entry.state.id;
          brain.targetRoomId = entry.state.roomId;
          brain.path = route.length > 0 ? route : [spot];
          brain.pathIndex = 0;
          brain.stuckCount = 0;
          brain.workingUntil = 0;
          brain.nextThinkAt = now + 8000;
          b.state.currentTask = `Theo sát ${entry.state.name}`;
        });
        label = `${entry.state.name} gọi ${Math.min(maxAssign, livingBots.length)} AI theo sát bảo vệ!`;
      } else if (msg.command === 'guard') {
        const rid = entry.state.roomId ?? 'helm';
        const toAssign = livingBots.slice(0, maxAssign);
        toAssign.forEach((b, idx) => {
          const brain = room.botBrains.get(b.state.id);
          if (!brain) return;
          const spot = findClearFollowPoint(entry.state.x, entry.state.y, idx * 1.85, 84);
          const route = findShipPath(b.state.x, b.state.y, spot.x, spot.y);
          brain.goalKind = 'patrol';
          brain.targetId = null;
          brain.targetRoomId = rid;
          brain.path = route.length > 0 ? route : [spot];
          brain.pathIndex = 0;
          brain.stuckCount = 0;
          brain.nextThinkAt = now + 10000;
          b.state.currentTask = `Canh gác ${getRoomById(rid)?.shortName ?? rid}`;
        });
        label = `${entry.state.name} lệnh AI canh gác ${getRoomById(rid)?.shortName ?? rid}!`;
      } else if (msg.command === 'repair') {
        const broken = room.repairs.tasks.find((t) => !t.fixed);
        if (broken) {
          const st = REPAIR_STATION_MAP.get(broken.stationId);
          for (const b of livingBots.slice(0, 2)) {
            const brain = room.botBrains.get(b.state.id);
            if (!brain) continue;
            brain.goalKind = 'repair';
            brain.targetId = broken.stationId;
            brain.targetRoomId = broken.roomId;
            if (st) {
              brain.path = [{ x: st.x, y: st.y }];
              brain.pathIndex = 0;
            }
            brain.nextThinkAt = now + 10000;
            b.state.currentTask = `Đi sửa ${getRoomById(broken.roomId)?.shortName ?? broken.roomId}`;
          }
        }
        label = `${entry.state.name} điều AI ưu tiên sửa lỗi tàu!`;
      }
      send(entry.client?.ws, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: { id: crypto.randomUUID(), kind: 'ai_command', message: label, timestamp: now },
      });
      break;
    }

    case 'saboteur_blackout': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      if (room.roles.get(entry.state.id) !== 'impostor') return;
      const readyAt = room.blackoutCooldowns.get(entry.state.id) ?? 0;
      if (now < readyAt) {
        send(entry.client?.ws, { type: 'error', message: `Ngắt điện đang hồi chiêu (${Math.ceil((readyAt - now) / 1000)}s).` });
        return;
      }
      room.blackoutCooldowns.set(entry.state.id, now + BLACKOUT_COOLDOWN_MS);
      const nextPower = Math.max(0, (room.hazards.powerLevel ?? 100) - 40);
      room.hazards = { ...room.hazards, powerLevel: nextPower, powerOutage: nextPower <= 0 };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'saboteur_blackout',
          message:
            nextPower <= 0
              ? '⚠ BÁO ĐỘNG: Ai đó vừa ngắt nguồn điện toàn tàu!'
              : `⚠ Hệ thống điện bị nhiễu loạn (-40%, còn ${Math.round(nextPower)}%)!`,
          timestamp: now,
        },
      });
      broadcastSocialState(room);
      break;
    }

    case 'saboteur_disguise': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      if (room.roles.get(entry.state.id) !== 'impostor') return;
      const readyAt = room.disguiseCooldowns.get(entry.state.id) ?? 0;
      if (now < readyAt) {
        send(entry.client?.ws, { type: 'error', message: `Ẩn màu da đang hồi chiêu (${Math.ceil((readyAt - now) / 1000)}s).` });
        return;
      }
      room.disguiseCooldowns.set(entry.state.id, now + DISGUISE_COOLDOWN_MS);
      entry.state.disguisedUntil = now + DISGUISE_DURATION_MS;
      broadcast(room, {
        type: 'player_features',
        playerId: entry.state.id,
        disguisedUntil: entry.state.disguisedUntil,
      });
      broadcastSocialState(room);
      break;
    }

    case 'saboteur_damage': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      if (room.roles.get(entry.state.id) !== 'impostor') return;
      const readyAt = room.damageCooldowns.get(entry.state.id) ?? 0;
      if (now < readyAt) {
        send(entry.client?.ws, { type: 'error', message: `Phá hoại tàu đang hồi chiêu (${Math.ceil((readyAt - now) / 1000)}s).` });
        return;
      }
      room.damageCooldowns.set(entry.state.id, now + SABOTEUR_DAMAGE_COOLDOWN_MS);
      if ((room.hazards.hullBreaches?.length ?? 0) < 3 && Math.random() < 0.3) {
        room.hazards = spawnHullBreaches(room.hazards, now, 1).state;
      } else {
        const spawned = spawnImpactFaults(room.repairs, now, { count: 1 });
        room.repairs = spawned.round;
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
      }
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: { id: crypto.randomUUID(), kind: 'saboteur_damage', message: '⚠ Hệ thống tàu vừa bị phá hoại!', timestamp: now },
      });
      broadcastSocialState(room);
      break;
    }

    case 'planet_collect': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      const curRes = getShipResources(room.hazards);
      const loot = msg.loot ?? {};
      room.hazards = {
        ...room.hazards,
        resources: {
          ...curRes,
          rawOre: Math.min(99, curRes.rawOre + (loot.rawOre ?? 0)),
          crystals: Math.min(99, curRes.crystals + (loot.crystals ?? 0)),
          engineOil: Math.min(99, curRes.engineOil + (loot.engineOil ?? 0)),
          supplyCrates: Math.min(99, curRes.supplyCrates + (loot.supplyCrates ?? 0)),
          rations: Math.min(99, curRes.rations + (loot.rations ?? 0)),
          medkits: Math.min(99, curRes.medkits + (loot.medkits ?? 0)),
          spareParts: Math.min(99, (curRes.spareParts ?? 0) + (loot.spareParts ?? 0)),
        },
        ammoCount: Math.min(99, room.hazards.ammoCount + (msg.ammo ?? 0)),
      };
      const bonus = msg.rescuedName ? 30 : 10;
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + bonus;
      send(entry.client?.ws, { type: 'player_rescue_state', playerId: entry.state.id, credits: entry.state.credits });
      broadcast(room, { type: 'hazard_state', hazards: room.hazards });
      break;
    }

    case 'perform_checkup': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      const target = typeof msg.targetId === 'string' ? room.players.get(msg.targetId) : undefined;
      if (!entry || !target || entry.state.isDead || entry.state.isDowned || target.state.isDead || room.matchEnd || room.meeting?.active) return;
      if (entry.state.job !== 'doctor') {
        send(entry.client?.ws, { type: 'error', message: 'Chỉ Bác sĩ mới thực hiện khám định kỳ!' });
        return;
      }
      if (entry.state.id === target.state.id) return;
      const tv = target.state.vitals ?? createInitialVitals();
      const isInjured = tv.hp < 100 || getUnitHp5(target.state) < MAX_BOARDING_HP;
      if (!isInjured && !isCheckupDue(target.state.nextCheckupAt, now)) {
        send(entry.client?.ws, { type: 'error', message: `${target.state.name} đang khỏe mạnh và chưa tới lịch khám.` });
        return;
      }
      const dist = Math.hypot(entry.state.x - target.state.x, entry.state.y - target.state.y);
      const bothInMedbay = entry.state.roomId === 'medbay' && target.state.roomId === 'medbay';
      if (dist > CHECKUP_RANGE && !bothInMedbay) {
        send(entry.client?.ws, { type: 'error', message: `Hãy lại gần ${target.state.name} hoặc cùng ở Phòng y tế để chữa/khám!` });
        return;
      }
      target.state.nextCheckupAt = now + CHECKUP_INTERVAL_MS;
      const nextHp = Math.min(100, tv.hp + CHECKUP_HEAL_HP);
      target.state.vitals = {
        ...tv,
        hp: nextHp,
        stamina: Math.min(100, tv.stamina + CHECKUP_HEAL_STAMINA),
        morale: Math.min(100, (tv.morale ?? 80) + CHECKUP_HEAL_MORALE),
      };
      const nextHp5 = Math.max(getUnitHp5(target.state), Math.min(MAX_BOARDING_HP, Math.ceil(nextHp / 10)));
      target.state.hp5 = nextHp5;
      target.state.maxHp5 = MAX_BOARDING_HP;
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + CHECKUP_DOCTOR_PAY;
      send(entry.client?.ws, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        credits: entry.state.credits,
      });
      broadcast(room, {
        type: 'player_vitals',
        playerId: target.state.id,
        vitals: target.state.vitals,
      });
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: target.state.id,
        hp5: target.state.hp5,
        maxHp5: target.state.maxHp5,
      });
      broadcast(room, {
        type: 'player_features',
        playerId: target.state.id,
        nextCheckupAt: target.state.nextCheckupAt,
      });
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'medical_checkup',
          message: `🩺 BS ${entry.state.name} khám định kỳ cho ${target.state.name} (+${CHECKUP_HEAL_HP} HP, +${CHECKUP_DOCTOR_PAY}🪙 lương)!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'take_armory_weapon': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned || room.matchEnd || room.meeting?.active) return;
      if (entry.state.roomId !== 'armory') {
        send(entry.client?.ws, { type: 'error', message: 'Hãy vào Phòng Vũ khí để lấy trang bị!' });
        return;
      }
      const opt = ARMORY_WEAPON_RACK.find((w) => w.type === msg.itemType);
      if (!opt) return;
      const curInv = entry.state.inventory ?? [];
      const hasExisting = curInv.some((it) => it.type === opt.type);
      if (!hasExisting && curInv.length >= INVENTORY_MAX_SLOTS) {
        send(entry.client?.ws, { type: 'error', message: 'Túi đồ đã đầy (6 ô)! Hãy dùng hoặc bỏ bớt vật phẩm.' });
        return;
      }
      const added = addOrRefillInventoryItem(curInv, opt.type, now);
      entry.state.inventory = added.inventory;
      sendInventoryToEntry(room, entry.state.id);
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'armory_weapon_taken',
          message: `⚔️ ${entry.state.name} lấy ${opt.name} tại Phòng Vũ khí!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'boarding_result': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      const loot = msg.loot ?? {};
      const curRes = getShipResources(room.hazards);
      if (msg.outcome === 'victory') {
        const addScore = Math.max(80, Math.min(400, msg.enemiesDefeated * 25 + msg.alliesSurvived * 10));
        const creditReward = Math.min(120, 45 + msg.enemiesDefeated * 8);
        room.hazards = {
          ...room.hazards,
          crewScore: room.hazards.crewScore + addScore,
          ammoCount: Math.min(99, room.hazards.ammoCount + 8),
          resources: {
            ...curRes,
            rawOre: Math.min(99, curRes.rawOre + Math.max(0, Math.min(6, loot.rawOre ?? 3))),
            crystals: Math.min(99, curRes.crystals + Math.max(0, Math.min(4, loot.crystals ?? 2))),
            engineOil: Math.min(99, curRes.engineOil + Math.max(0, Math.min(4, loot.engineOil ?? 2))),
            supplyCrates: Math.min(99, curRes.supplyCrates + Math.max(0, Math.min(4, loot.supplyCrates ?? 2))),
            spareParts: Math.min(99, (curRes.spareParts ?? 0) + Math.max(0, Math.min(5, loot.spareParts ?? 2))),
          },
        };
        entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + creditReward;
        send(entry.client?.ws, { type: 'player_rescue_state', playerId: entry.state.id, credits: entry.state.credits });
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'boarding_victory',
            message: `🏆 Thắng trận giáp lá cà! Hạ ${msg.enemiesDefeated} địch · ${msg.alliesSurvived} đồng đội sống sót (+${creditReward}🪙, +chiến lợi phẩm)!`,
            timestamp: now,
          },
        });
      } else {
        const br = spawnHullBreaches(room.hazards, now, 2, 'enemy_ship');
        room.hazards = { ...br.state, impactCount: br.state.impactCount + 1 };
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'boarding_defeat',
            message: `⚠ Đẩy lùi bất thành khi giáp lá cà! Tàu K-8 bị nứt ${br.spawned.length} khoang — hãy vá vỏ tàu ngay!`,
            timestamp: now,
          },
        });
      }
      break;
    }

    case 'toggle_airlock': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned || room.matchEnd || room.meeting?.active) return;
      const boarding = ensureBoardingState(room.hazards);
      if (!isNearAirlock(entry.state.x, entry.state.y) && !(boarding.active && entry.state.roomId === 'helm')) {
        send(entry.client?.ws, { type: 'error', message: 'Hãy lại gần Cửa ra/vào tàu (phía Bắc hành lang Đông) để mở/đóng!' });
        return;
      }
      boarding.airlockOpen = typeof msg.open === 'boolean' ? msg.open : !boarding.airlockOpen;
      if (!boarding.airlockOpen) {
        const rescued = rescueStrandedBridgePlayers(Array.from(room.players.values()).map((e) => e.state));
        for (const rp of rescued) {
          broadcast(room, {
            type: 'player_rescue_state',
            playerId: rp.id,
            shipId: rp.shipId,
            boardingRole: rp.boardingRole,
            squadRole: rp.squadRole,
            carryingEnemyId: rp.carryingEnemyId,
            isDowned: rp.isDowned,
            carrierIds: rp.carrierIds,
            x: rp.x,
            y: rp.y,
            roomId: rp.roomId,
          });
          broadcast(room, {
            type: 'player_moved',
            playerId: rp.id,
            x: rp.x,
            y: rp.y,
            vx: 0,
            vy: 0,
            facing: rp.facing,
            isMoving: false,
            roomId: rp.roomId,
          });
        }
      }
      room.hazards = { ...room.hazards, boarding: { ...boarding } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'airlock_toggled',
          message: boarding.airlockOpen
            ? `🚪 ${entry.state.name} đã MỞ cửa ra/vào tàu!${boarding.active ? ' Cầu đổ bộ đã hạ — có thể sang tàu địch!' : ''}`
            : `🔒 ${entry.state.name} đã ĐÓNG cửa ra/vào tàu.`,
          timestamp: now,
        },
      });
      const airlockPeer = getLinkedBattlePeer(room);
      if (airlockPeer && airlockPeer.hazards.boarding?.active) {
        airlockPeer.hazards.boarding.airlockOpen = boarding.airlockOpen;
        if (!boarding.airlockOpen) {
          const peerRescued = rescueStrandedBridgePlayers(Array.from(airlockPeer.players.values()).map((e) => e.state));
          for (const rp of peerRescued) {
            broadcast(airlockPeer, {
              type: 'player_rescue_state',
              playerId: rp.id,
              shipId: rp.shipId,
              boardingRole: rp.boardingRole,
              squadRole: rp.squadRole,
              carryingEnemyId: rp.carryingEnemyId,
              isDowned: rp.isDowned,
              carrierIds: rp.carrierIds,
              x: rp.x,
              y: rp.y,
              roomId: rp.roomId,
            });
            broadcast(airlockPeer, {
              type: 'player_moved',
              playerId: rp.id,
              x: rp.x,
              y: rp.y,
              vx: 0,
              vy: 0,
              facing: rp.facing,
              isMoving: false,
              roomId: rp.roomId,
            });
          }
        }
        airlockPeer.hazards = { ...airlockPeer.hazards, boarding: { ...airlockPeer.hazards.boarding } };
        broadcast(airlockPeer, {
          type: 'hazard_state',
          hazards: airlockPeer.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'airlock_toggled',
            message: boarding.airlockOpen
              ? `🚪 ${room.galaxyShipName} đã MỞ cửa cầu đổ bộ!`
              : `🔒 ${room.galaxyShipName} đã ĐÓNG cửa cầu đổ bộ.`,
            timestamp: now,
          },
        });
      }
      break;
    }

    case 'dock_enemy_ship': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      const playerStates = Array.from(room.players.values()).map((e) => e.state);
      const docked = dockEnemyShip(
        room.hazards,
        playerStates,
        now,
        msg.shipName || 'Chiến hạm Xích Quỷ',
        msg.maxHullHp ?? 100
      );
      room.hazards = { ...room.hazards, boarding: { ...docked.boarding } };
      for (const p of playerStates) {
        broadcast(room, {
          type: 'player_rescue_state',
          playerId: p.id,
          job: p.job,
          shipId: p.shipId,
          hp5: p.hp5,
          maxHp5: p.maxHp5,
          boardingRole: p.boardingRole,
        });
        if (p.vitals) {
          broadcast(room, {
            type: 'player_vitals',
            playerId: p.id,
            vitals: p.vitals,
          });
        }
      }
      const promotedName = docked.promotedDoctorId ? room.players.get(docked.promotedDoctorId)?.state.name : null;
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'boarding_docked',
          message: `⚓ Đã áp sát ${docked.boarding.enemyShip?.name ?? 'tàu địch'}! ${docked.stayBehindIds.length} AI ở lại chăm sóc Tàu K-8${promotedName ? ` (🩺 ${promotedName} nhận nhiệm vụ Bác sĩ)` : ''} · ${docked.boarderIds.length} AI sẵn sàng đổ bộ! Vào Phòng Vũ khí lấy súng rồi ra Cửa ra/vào mở [O]!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'cross_airlock': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned || room.matchEnd || room.meeting?.active) return;
      const boarding = ensureBoardingState(room.hazards);
      if (!boarding.active || !boarding.enemyShip) {
        send(entry.client?.ws, { type: 'error', message: 'Chưa có tàu địch nào cập mạn để đổ bộ!' });
        return;
      }
      if (!boarding.airlockOpen) {
        send(entry.client?.ws, { type: 'error', message: 'Cửa ra/vào tàu đang đóng! Nhấn [O] để mở cửa trước.' });
        return;
      }
      if (!isNearAirlock(entry.state.x, entry.state.y)) {
        send(entry.client?.ws, { type: 'error', message: 'Hãy đứng sát Cửa ra/vào tàu để đi sang!' });
        return;
      }
      const targetShip = msg.targetShip ?? ((entry.state.shipId ?? 'k8') === 'k8' ? 'enemy' : 'k8');
      const nextPos = { x: BOARDING_BRIDGE.centerX, y: BOARDING_BRIDGE.landingY };
      entry.state.shipId = targetShip;
      entry.state.x = nextPos.x;
      entry.state.y = nextPos.y;
      entry.state.vx = 0;
      entry.state.vy = 0;
      entry.state.facing = Math.PI / 2;
      entry.state.isMoving = false;
      entry.state.roomId = getRoomAtPoint(nextPos.x, nextPos.y);
      if (targetShip === 'enemy') {
        boarding.phase = 'engaged';
      }
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        shipId: entry.state.shipId,
        hp5: entry.state.hp5,
        maxHp5: entry.state.maxHp5,
        x: entry.state.x,
        y: entry.state.y,
        roomId: entry.state.roomId,
      });
      broadcast(room, {
        type: 'player_moved',
        playerId: entry.state.id,
        x: entry.state.x,
        y: entry.state.y,
        vx: 0,
        vy: 0,
        facing: entry.state.facing,
        isMoving: false,
        roomId: entry.state.roomId,
      });
      room.hazards = { ...room.hazards, boarding: { ...boarding } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
      });
      break;
    }

    case 'boarding_attack': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned || room.matchEnd || room.meeting?.active) return;
      const boarding = ensureBoardingState(room.hazards);
      if (firePlayerBoardingAttack(boarding, entry.state, msg.angle, () => crypto.randomUUID(), now, Boolean(room.hazards.enemyIntelActive))) {
        room.hazards = { ...room.hazards, boarding: { ...boarding } };
        broadcast(room, { type: 'hazard_state', hazards: room.hazards });
      }
      break;
    }

    case 'boarding_sabotage': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned || room.matchEnd || room.meeting?.active) return;
      if ((entry.state.shipId ?? 'k8') !== 'enemy') {
        send(entry.client?.ws, { type: 'error', message: 'Bạn phải sang tàu địch mới đánh phá được!' });
        return;
      }
      const boarding = ensureBoardingState(room.hazards);
      const res = applySabotageToEnemyRoom(boarding, msg.roomId);
      if (!res.ok) {
        if (res.reason) send(entry.client?.ws, { type: 'error', message: res.reason });
        return;
      }
      room.hazards = { ...room.hazards, crewScore: room.hazards.crewScore + 40, boarding: { ...boarding } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'boarding_sabotage',
          message: `💥 ${entry.state.name} đánh phá ${res.label} tàu địch (-${res.hullDmg} vỏ tàu)! Kỹ sư địch đang chạy tới sửa!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'boarding_loot': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned || room.matchEnd || room.meeting?.active) return;
      if ((entry.state.shipId ?? 'k8') !== 'enemy') {
        send(entry.client?.ws, { type: 'error', message: 'Bạn phải sang tàu địch mới cướp đồ được!' });
        return;
      }
      const boarding = ensureBoardingState(room.hazards);
      const res = applyLootFromEnemyRoom(room.hazards, boarding, msg.roomId);
      if (!res.ok) {
        if (res.reason) send(entry.client?.ws, { type: 'error', message: res.reason });
        return;
      }
      if (res.loot?.credits) {
        entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + res.loot.credits;
        broadcast(room, {
          type: 'player_rescue_state',
          playerId: entry.state.id,
          credits: entry.state.credits,
        });
      }
      room.hazards = { ...room.hazards, crewScore: room.hazards.crewScore + 30, boarding: { ...boarding } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'boarding_loot',
          message: `💰 ${entry.state.name} cướp sạch kho ${res.label} trên tàu địch!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'boarding_retreat': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || room.matchEnd) return;
      const boarding = ensureBoardingState(room.hazards);
      if (!boarding.active) return;
      if (!canRetreatFromBoarding(boarding)) {
        send(client.ws, { type: 'error', message: 'Bên đang bị tấn công không thể rút lui!' });
        return;
      }
      const playerStates = Array.from(room.players.values()).map((e) => e.state);
      const start = beginBoardingRetreat(boarding, playerStates, now);
      if (!start.ok) {
        send(client.ws, { type: 'error', message: start.reason ?? 'Không thể rút lui lúc này.' });
        return;
      }
      if (start.immediateResult) {
        const ret = start.immediateResult;
        room.hazards = {
          ...room.hazards,
          crewScore: room.hazards.crewScore + (ret.victory ? 120 : 25),
          boardingWins: (room.hazards.boardingWins ?? 0) + (ret.victory ? 1 : 0),
          boarding: { ...boarding },
        };
        for (const p of playerStates) {
          p.carryingEnemyId = null;
          broadcast(room, {
            type: 'player_rescue_state',
            playerId: p.id,
            shipId: p.shipId,
            boardingRole: p.boardingRole,
            squadRole: p.squadRole,
            carryingEnemyId: null,
            isDowned: p.isDowned,
            carrierIds: p.carrierIds,
            x: p.x,
            y: p.y,
            roomId: p.roomId,
          });
          if (ret.returnedPlayers.some((rp) => rp.id === p.id)) {
            broadcast(room, {
              type: 'player_moved',
              playerId: p.id,
              x: p.x,
              y: p.y,
              vx: 0,
              vy: 0,
              facing: p.facing,
              isMoving: false,
              roomId: p.roomId,
            });
          }
        }
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'boarding_retreated',
            message: boarding.lastSummary ?? `Đã rút lui về Tàu K-8! Thu ${ret.extractedDowned.length} đồng đội bị thương về Y tế.`,
            timestamp: now,
          },
        });
      } else {
        room.hazards = {
          ...room.hazards,
          boarding: { ...boarding },
        };
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'boarding_retreated',
            message: `🏳 Bắt đầu rút lui! AI đồng đội đang quay lại khiêng toàn bộ ${start.downedOnEnemyCount > 0 ? `${start.downedOnEnemyCount} đồng đội bị thương và ` : ''}toàn đội (${start.remainingOnEnemyCount} người) về Tàu K-8!`,
            timestamp: now,
          },
        });
      }
      break;
    }

    case 'set_squad_role': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const botEntry = room.players.get(msg.botId);
      if (!botEntry || !botEntry.state.isBot) return;
      const meta = SQUAD_ROLE_META[msg.role];
      if (!meta) return;
      const isCaretaker = msg.role === 'caretaker';
      botEntry.state.squadRole = msg.role;
      botEntry.state.boardingRole = isCaretaker ? 'stay_behind' : 'boarder';
      let promotedJob: 'mechanic' | undefined;
      if (isCaretaker && (!botEntry.state.job || (!REPAIR_SPECIALIST_JOBS.has(botEntry.state.job) && botEntry.state.job !== 'doctor'))) {
        botEntry.state.job = 'mechanic';
        promotedJob = 'mechanic';
        const brain = room.botBrains.get(botEntry.state.id);
        if (brain) brain.specialty = 'repair';
      }
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: botEntry.state.id,
        boardingRole: botEntry.state.boardingRole,
        squadRole: msg.role,
        ...(promotedJob ? { job: promotedJob } : {}),
      });
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'squad_role_changed',
          message: promotedJob
            ? `${meta.badge} AI ${botEntry.state.name} chuyển chế độ ${meta.label} (nhận việc Thợ sửa chữa)!`
            : `${meta.badge} AI ${botEntry.state.name} chuyển vai trò: ${meta.label}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'deploy_tactical': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned) return;
      const boarding = ensureBoardingState(room.hazards);
      if (!boarding.active) {
        send(entry.client?.ws, { type: 'error', message: 'Chỉ dùng mìn/bom khói khi đang giao tranh đổ bộ!' });
        return;
      }
      const invItem = getActiveItemByType(entry.state.inventory, msg.kind);
      if (invItem) {
        const consumed = consumeItemDurability(entry.state.inventory, invItem.id, 1);
        entry.state.inventory = consumed.inventory;
        sendInventoryToEntry(room, entry.state.id);
      } else {
        // Fallback tactical stock from ship ammo/oil if player hasn't crafted yet
        if (msg.kind === 'laser_mine' && room.hazards.ammoCount < 2) {
          send(entry.client?.ws, { type: 'error', message: 'Cần chế tạo Mìn laser [I] hoặc có ≥ 2 Đạn!' });
          return;
        }
        if (msg.kind === 'smoke_bomb' && room.hazards.resources.engineOil < 1) {
          send(entry.client?.ws, { type: 'error', message: 'Cần chế tạo Bom khói [I] hoặc có ≥ 1 Dầu động cơ!' });
          return;
        }
        if (msg.kind === 'laser_mine') room.hazards.ammoCount -= 2;
        else room.hazards.resources.engineOil -= 1;
      }
      const dep = createDeployable(
        msg.kind,
        entry.state.shipId ?? 'k8',
        'ally',
        entry.state.id,
        entry.state.x,
        entry.state.y,
        now,
        () => crypto.randomUUID()
      );
      boarding.deployables = [...(boarding.deployables ?? []), dep];
      room.hazards = { ...room.hazards, boarding: { ...boarding } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'tactical_deployed',
          message:
            msg.kind === 'laser_mine'
              ? `💣 ${entry.state.name} đã đặt Mìn laser chặn đường!`
              : `💨 ${entry.state.name} đã tung Bom khói che tầm nhìn (9s)!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'ship_capture_decision': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const boarding = ensureBoardingState(room.hazards);
      if (!boarding.active || !boarding.enemyShip || !boarding.enemyShip.surrendered) return;
      const isBoss = Boolean(boarding.enemyShip.isBoss);
      const shipName = boarding.enemyShip.name;
      if (msg.choice === 'salvage') {
        const rew = applySalvageReward(room.hazards, isBoss);
        entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + rew.credits;
        broadcast(room, { type: 'player_rescue_state', playerId: entry.state.id, credits: entry.state.credits });
      } else {
        addEscortShip(room.hazards, shipName, isBoss, now, () => crypto.randomUUID());
      }
      const playerStates = Array.from(room.players.values()).map((e) => e.state);
      retreatFromBoarding(boarding, playerStates, now);
      if (boarding.lastBattleReport) {
        boarding.lastBattleReport.outcome = msg.choice === 'salvage' ? 'salvaged' : 'captured';
      }
      const rankGain = awardRankPoints(entry.state, isBoss ? 80 : 40);
      bumpCounterRaidThreat(room.hazards, isBoss ? 35 : 22);
      room.hazards = {
        ...room.hazards,
        crewScore: room.hazards.crewScore + (isBoss ? 350 : 180),
        boardingWins: (room.hazards.boardingWins ?? 0) + 1,
        enemyIntelActive: false,
        boarding: { ...boarding },
      };
      broadcast(room, { type: 'player_rescue_state', playerId: entry.state.id, rankPoints: rankGain.points });
      for (const p of playerStates) {
        p.carryingEnemyId = null;
        broadcast(room, {
          type: 'player_rescue_state',
          playerId: p.id,
          shipId: p.shipId,
          boardingRole: p.boardingRole,
          squadRole: p.squadRole,
          carryingEnemyId: null,
          isDowned: p.isDowned,
          x: p.x,
          y: p.y,
          roomId: p.roomId,
        });
      }
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: msg.choice === 'salvage' ? 'ship_salvaged' : 'ship_captured',
          message:
            msg.choice === 'salvage'
              ? `⚙ Đã tháo rã ${shipName} — thu về rất nhiều tài nguyên hiếm & tiền lương!`
              : `🚀 Đã thu giữ ${shipName} làm tàu hộ tống bắn yểm trợ ngoài vũ trụ!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'carry_enemy_prisoner': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned) return;
      const boarding = ensureBoardingState(room.hazards);
      if (!boarding.active || !boarding.enemyShip) return;
      if (entry.state.carryingEnemyId) {
        const old = boarding.enemyShip.crew.find((e) => e.id === entry.state.carryingEnemyId);
        if (old) old.capturedByPlayerId = null;
        entry.state.carryingEnemyId = null;
        broadcast(room, { type: 'player_rescue_state', playerId: entry.state.id, carryingEnemyId: null });
        broadcast(room, { type: 'hazard_state', hazards: room.hazards });
        return;
      }
      const target = boarding.enemyShip.crew.find(
        (e) =>
          e.isDowned &&
          !e.inBrig &&
          (!msg.enemyId || e.id === msg.enemyId) &&
          e.shipId === (entry.state.shipId ?? 'k8') &&
          Math.hypot(e.x - entry.state.x, e.y - entry.state.y) <= 135
      );
      if (!target) {
        send(entry.client?.ws, { type: 'error', message: 'Không có địch bị gục gần bạn để bắt làm tù binh.' });
        return;
      }
      target.capturedByPlayerId = entry.state.id;
      entry.state.carryingEnemyId = target.id;
      broadcast(room, { type: 'player_rescue_state', playerId: entry.state.id, carryingEnemyId: target.id });
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'prisoner_captured',
          message: `⛓ ${entry.state.name} đã xốc tù binh ${target.name} — khiêng về Phòng Giam Cánh Tây!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'lock_prisoner_brig': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || !entry.state.carryingEnemyId) return;
      if (!isNearBrigZone(entry.state.x, entry.state.y, entry.state.shipId ?? 'k8')) {
        send(entry.client?.ws, { type: 'error', message: 'Hãy khiêng tù binh vào Phòng Giam Cánh Tây!' });
        return;
      }
      const boarding = ensureBoardingState(room.hazards);
      const enemy = boarding.enemyShip?.crew.find((e) => e.id === entry.state.carryingEnemyId);
      if (!enemy) return;
      enemy.inBrig = true;
      enemy.capturedByPlayerId = null;
      entry.state.carryingEnemyId = null;
      const pris = addPrisonerToBrig(room.hazards, enemy, boarding.enemyShip?.name ?? 'Tàu địch', now);
      bumpCounterRaidThreat(room.hazards, 30);
      const rankRes = awardRankPoints(entry.state, 28);
      broadcast(room, { type: 'player_rescue_state', playerId: entry.state.id, carryingEnemyId: null, rankPoints: rankRes.points });
      broadcast(room, {
        type: 'hazard_state',
        hazards: { ...room.hazards },
        event: {
          id: crypto.randomUUID(),
          kind: 'prisoner_captured',
          message: `🔒 Đã nhốt tù binh ${pris.name} vào Phòng Giam Cánh Tây! Có thể chuộc hoặc chiêu hàng!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'ransom_prisoner': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const list = room.hazards.prisoners ?? [];
      const idx = list.findIndex((p) => p.id === msg.prisonerId);
      if (idx < 0) return;
      const [pris] = list.splice(idx, 1);
      room.hazards.prisoners = [...list];
      if (msg.choice === 'recruit') {
        if ((entry.state.credits ?? INITIAL_CREDITS) < PRISONER_RECRUIT_COST.credits) {
          send(entry.client?.ws, { type: 'error', message: `Cần ${PRISONER_RECRUIT_COST.credits}🪙 để chiêu hàng tù binh!` });
          return;
        }
        entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) - PRISONER_RECRUIT_COST.credits;
        const softCap = getSoftAiCap(room.settings.perfMode);
        const { bots } = getRoomCounts(room);
        let recruitedNote = `${pris.name} đã gia nhập Tàu K-8 làm đồng minh!`;
        if (bots < softCap) {
          const spawned = spawnBotInRoom(room, now, true);
          if (spawned) {
            spawned.name = pris.name;
            spawned.colorId = pris.colorId;
            spawned.job = pris.role === 'engineer' ? 'mechanic' : pris.role === 'medic' ? 'doctor' : 'patroller';
            broadcast(room, { type: 'player_updated', playerId: spawned.id, name: spawned.name, colorId: spawned.colorId });
          }
        } else {
          // Avoid adding extra AI when at soft cap (prevents lag): grant combat bonus instead!
          room.hazards.ammoCount = Math.min(99, room.hazards.ammoCount + 6);
          recruitedNote = `${pris.name} đã đầu hàng & bàn giao +6 Đạn (giữ giới hạn AI chống lag)!`;
        }
        const rankRes = awardRankPoints(entry.state, 30);
        broadcast(room, { type: 'player_rescue_state', playerId: entry.state.id, credits: entry.state.credits, rankPoints: rankRes.points });
        broadcast(room, {
          type: 'hazard_state',
          hazards: { ...room.hazards },
          event: { id: crypto.randomUUID(), kind: 'prisoner_recruited', message: `🤝 ${recruitedNote}`, timestamp: now },
        });
        break;
      }
      const opt = PRISONER_RANSOM_OPTIONS[msg.choice];
      if (msg.choice === 'credits') {
        entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + opt.credits;
      } else if (msg.choice === 'supplies') {
        const r = room.hazards.resources;
        r.rawOre = Math.min(99, r.rawOre + 3);
        r.crystals = Math.min(99, r.crystals + 2);
        r.spareParts = Math.min(99, (r.spareParts ?? 0) + 2);
        r.medkits = Math.min(99, r.medkits + 2);
      } else {
        entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + opt.credits;
        room.hazards.enemyIntelActive = true;
      }
      broadcast(room, { type: 'player_rescue_state', playerId: entry.state.id, credits: entry.state.credits });
      broadcast(room, {
        type: 'hazard_state',
        hazards: { ...room.hazards },
        event: {
          id: crypto.randomUUID(),
          kind: 'prisoner_ransomed',
          message: `💰 Đã xử lý tù binh ${pris.name} (${opt.label})!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'upgrade_armory': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead) return;
      if (entry.state.roomId !== 'armory') {
        send(entry.client?.ws, { type: 'error', message: 'Hãy vào Phòng vũ khí để nâng cấp súng & giáp!' });
        return;
      }
      const cur = entry.state.armoryUpgrades ?? createInitialArmoryUpgrades();
      const cost = getArmoryUpgradeCost(cur, msg.key);
      if (cost.maxed) {
        send(entry.client?.ws, { type: 'error', message: 'Hạng mục này đã đạt cấp tối đa!' });
        return;
      }
      const credits = entry.state.credits ?? INITIAL_CREDITS;
      if (credits < cost.credits || room.hazards.resources.rawOre < cost.rawOre || room.hazards.resources.crystals < cost.crystals) {
        send(entry.client?.ws, {
          type: 'error',
          message: `Cần ${cost.credits}🪙 · ${cost.rawOre} Quặng · ${cost.crystals} Tinh thể.`,
        });
        return;
      }
      entry.state.credits = credits - cost.credits;
      room.hazards.resources.rawOre -= cost.rawOre;
      room.hazards.resources.crystals -= cost.crystals;
      entry.state.armoryUpgrades = { ...cur, [msg.key]: cost.nextLv };
      const meta = ARMORY_UPGRADE_CATALOG[msg.key];
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        credits: entry.state.credits,
        armoryUpgrades: entry.state.armoryUpgrades,
      });
      broadcast(room, {
        type: 'hazard_state',
        hazards: { ...room.hazards },
        event: {
          id: crypto.randomUUID(),
          kind: 'armory_upgraded',
          message: `⚡ ${entry.state.name} nâng cấp ${meta.name} lên Lv.${cost.nextLv}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'stabilize_weather': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead) return;
      const boarding = ensureBoardingState(room.hazards);
      if (!boarding.weather) return;
      const wTitle = boarding.weather.title;
      boarding.weather = null;
      boarding.nextWeatherAt = now + 30000;
      room.hazards = { ...room.hazards, crewScore: room.hazards.crewScore + 35, boarding: { ...boarding } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'weather_incident',
          message: `✅ ${entry.state.name} đã ổn định sự cố ${wTitle}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'spawn_boss_battle': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const playerStates = Array.from(room.players.values()).map((e) => e.state);
      const docked = dockEnemyShip(room.hazards, playerStates, now, 'ĐẠI CHIẾN HẠM HỦY DIỆT (BOSS)', 260, true);
      room.hazards = { ...room.hazards, boarding: { ...docked.boarding } };
      for (const p of playerStates) {
        broadcast(room, {
          type: 'player_rescue_state',
          playerId: p.id,
          shipId: p.shipId,
          hp5: p.hp5,
          maxHp5: p.maxHp5,
          boardingRole: p.boardingRole,
          squadRole: p.squadRole,
        });
      }
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'boss_spawned',
          message: '☠ ĐẠI CHIẾN HẠM BOSS đã áp sát! Có cửa thép khóa & tháp pháo tự động bên trong!',
          timestamp: now,
        },
      });
      break;
    }

    case 'galaxy_move': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      room.galaxyTargetX = clampGalaxyCoord(Number(msg.x));
      room.galaxyTargetY = clampGalaxyCoord(Number(msg.y));
      broadcastGalaxyStates(now);
      break;
    }

    case 'galaxy_scan': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      room.galaxyScanUntil = now + GALAXY_SCAN_DURATION_MS;
      sendGalaxyStateToRoom(room, now);
      break;
    }

    case 'set_ship_name': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const nextName = sanitizeShipName(msg.shipName, entry.state.name);
      room.galaxyShipName = nextName;
      broadcastGalaxyStates(now);
      emitSystemChatInRoom(room, `🚀 ${entry.state.name} đã đổi tên tàu thành "${nextName}"!`, now);
      break;
    }

    case 'galaxy_chat': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const text = sanitizeGalaxyChatText(msg.text);
      if (!text) return;
      pushGalaxyChat({
        shipCode: room.code,
        shipName: room.galaxyShipName,
        senderName: entry.state.name,
        colorHex: room.galaxyShipColorHex,
        allianceName: room.galaxyAllianceName,
        text,
        timestamp: now,
      });
      broadcastGalaxyStates(now);
      break;
    }

    case 'galaxy_alliance_action': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;

      if (msg.action === 'create') {
        const clean = sanitizeAllianceName(msg.name) || `HM-${room.code.slice(0, 3)}`;
        room.galaxyAllianceName = clean;
        pushGalaxyChat({
          shipCode: 'SYS',
          shipName: 'HỆ THỐNG 000',
          senderName: 'LIÊN MINH',
          colorHex: '#34d399',
          allianceName: clean,
          text: `🛡 Tàu ${room.galaxyShipName} đã thành lập Hạm đội [${clean}]!`,
          timestamp: now,
          isSystem: true,
        });
        broadcastGalaxyStates(now);
      } else if (msg.action === 'invite') {
        if (!msg.targetShipCode) return;
        const targetRoom = rooms.get(msg.targetShipCode);
        if (!targetRoom || targetRoom.code === room.code || getRoomCounts(targetRoom).humans === 0) {
          send(client.ws, { type: 'error', message: 'Không tìm thấy tàu mục tiêu trực tuyến.' });
          return;
        }
        if (!room.galaxyAllianceName) {
          room.galaxyAllianceName = `HM-${room.code.slice(0, 3)}`;
        }
        const allianceName = room.galaxyAllianceName;
        targetRoom.galaxyAllianceInvites = targetRoom.galaxyAllianceInvites.filter(
          (i) => i.fromShipCode !== room.code && now - i.createdAt < 120_000
        );
        targetRoom.galaxyAllianceInvites.push({
          id: crypto.randomUUID(),
          fromShipCode: room.code,
          fromShipName: room.galaxyShipName,
          allianceName,
          createdAt: now,
        });
        emitSystemChatInRoom(targetRoom, `🤝 Tàu ${room.galaxyShipName} mời bạn gia nhập Liên minh [${allianceName}]! Mở Bản đồ vũ trụ [P] để chấp nhận.`, now);
        send(client.ws, { type: 'error', message: `Đã gửi lời mời liên minh [${allianceName}] tới ${targetRoom.galaxyShipName}!` });
        broadcastGalaxyStates(now);
      } else if (msg.action === 'accept') {
        const invite = room.galaxyAllianceInvites.find((i) => i.fromShipCode === msg.targetShipCode);
        if (!invite) return;
        room.galaxyAllianceName = invite.allianceName;
        room.galaxyAllianceInvites = room.galaxyAllianceInvites.filter((i) => i.fromShipCode !== invite.fromShipCode);
        pushGalaxyChat({
          shipCode: 'SYS',
          shipName: 'HỆ THỐNG 000',
          senderName: 'LIÊN MINH',
          colorHex: '#34d399',
          allianceName: invite.allianceName,
          text: `🤝 ${room.galaxyShipName} đã gia nhập Liên minh [${invite.allianceName}]!`,
          timestamp: now,
          isSystem: true,
        });
        broadcastGalaxyStates(now);
      } else if (msg.action === 'decline') {
        room.galaxyAllianceInvites = room.galaxyAllianceInvites.filter((i) => i.fromShipCode !== msg.targetShipCode);
        sendGalaxyStateToRoom(room, now);
      } else if (msg.action === 'leave') {
        const old = room.galaxyAllianceName;
        room.galaxyAllianceName = null;
        if (old) {
          emitSystemChatInRoom(room, `Bạn đã rời khỏi Liên minh [${old}].`, now);
        }
        broadcastGalaxyStates(now);
      }
      break;
    }

    case 'galaxy_trade': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const targetRoom = rooms.get(msg.targetShipCode);
      if (!targetRoom || targetRoom.code === room.code || getRoomCounts(targetRoom).humans === 0) {
        send(client.ws, { type: 'error', message: 'Tàu kia không còn trực tuyến.' });
        return;
      }
      const dist = Math.hypot(targetRoom.galaxyX - room.galaxyX, targetRoom.galaxyY - room.galaxyY);
      if (dist > GALAXY_TRADE_RANGE) {
        send(client.ws, { type: 'error', message: `Cần bay lại gần hơn (≤${GALAXY_TRADE_RANGE}) để giao thương!` });
        return;
      }
      const offer = GALAXY_TRADE_OFFERS.find((o) => o.id === msg.resourceKey);
      if (!offer) return;
      const curAmt = room.hazards.resources[offer.id] ?? 0;
      if (curAmt < offer.amount) {
        send(client.ws, { type: 'error', message: `Không đủ ${offer.label} (cần ${offer.amount}).` });
        return;
      }
      room.hazards.resources[offer.id] = Math.max(0, curAmt - offer.amount);
      targetRoom.hazards.resources[offer.id] = Math.min(99, (targetRoom.hazards.resources[offer.id] ?? 0) + offer.amount);
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + offer.rewardCredits;
      send(client.ws, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        credits: entry.state.credits,
      });
      broadcast(room, {
        type: 'hazard_state',
        hazards: { ...room.hazards, crewScore: room.hazards.crewScore + 20 },
        event: {
          id: crypto.randomUUID(),
          kind: 'voyage_event',
          message: `📦 Đã tiếp tế ${offer.amount} ${offer.label} cho ${targetRoom.galaxyShipName} (+${offer.rewardCredits}🪙)!`,
          timestamp: now,
        },
      });
      broadcast(targetRoom, {
        type: 'hazard_state',
        hazards: { ...targetRoom.hazards },
        event: {
          id: crypto.randomUUID(),
          kind: 'voyage_event',
          message: `🎁 Nhận được ${offer.amount} ${offer.label} từ tàu ${room.galaxyShipName}!`,
          timestamp: now,
        },
      });
      pushGalaxyChat({
        shipCode: 'SYS',
        shipName: 'GIAO THƯƠNG',
        senderName: 'RADAR',
        colorHex: '#38bdf8',
        allianceName: null,
        text: `📦 ${room.galaxyShipName} vừa gửi ${offer.amount} ${offer.label} cho ${targetRoom.galaxyShipName}!`,
        timestamp: now,
        isSystem: true,
      });
      broadcastGalaxyStates(now);
      break;
    }

    case 'galaxy_upgrade_ship': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const key =
        msg.upgradeKind === 'hull'
          ? 'hullLevel'
          : msg.upgradeKind === 'turret'
            ? 'turretLevel'
            : 'radarLevel';
      const curLevel = room.galaxyUpgrades[key] ?? 1;
      if (curLevel >= 5) {
        send(client.ws, { type: 'error', message: 'Hạng mục này đã đạt cấp tối đa (Lv.5)!' });
        return;
      }
      const cost = getGalaxyUpgradeCost(curLevel);
      const curCredits = entry.state.credits ?? INITIAL_CREDITS;
      if (
        curCredits < cost.credits ||
        room.hazards.resources.crystals < cost.crystals ||
        (room.hazards.resources.spareParts ?? 0) < cost.spareParts
      ) {
        send(client.ws, {
          type: 'error',
          message: `Cần ${cost.credits}🪙, ${cost.spareParts} Linh kiện${cost.crystals > 0 ? `, ${cost.crystals} Tinh thể` : ''}!`,
        });
        return;
      }
      entry.state.credits = curCredits - cost.credits;
      room.hazards.resources.crystals = Math.max(0, room.hazards.resources.crystals - cost.crystals);
      room.hazards.resources.spareParts = Math.max(0, (room.hazards.resources.spareParts ?? 0) - cost.spareParts);
      room.galaxyUpgrades[key] = curLevel + 1;
      if (msg.upgradeKind === 'hull') {
        room.hazards.shieldHitsLeft = Math.min(8, room.hazards.shieldHitsLeft + 2);
        room.hazards.oxygenLevel = Math.min(100, room.hazards.oxygenLevel + 15);
      }
      send(client.ws, {
        type: 'player_rescue_state',
        playerId: entry.state.id,
        credits: entry.state.credits,
      });
      const label = msg.upgradeKind === 'hull' ? 'Vỏ tàu' : msg.upgradeKind === 'turret' ? 'Pháo phòng thủ' : 'Radar';
      broadcast(room, {
        type: 'hazard_state',
        hazards: { ...room.hazards, crewScore: room.hazards.crewScore + 40 },
        event: {
          id: crypto.randomUUID(),
          kind: 'voyage_event',
          message: `🔧 Đã nâng cấp ${label} của tàu lên Lv.${curLevel + 1}!`,
          timestamp: now,
        },
      });
      broadcastGalaxyStates(now);
      break;
    }

    case 'galaxy_set_cosmetic': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (msg.icon && SHIP_COSMETIC_ICONS.some((i) => i.id === msg.icon)) {
        room.galaxyShipIcon = msg.icon;
      }
      if (msg.colorHex && SHIP_COLOR_PRESETS.some((c) => c.hex === msg.colorHex)) {
        room.galaxyShipColorHex = msg.colorHex;
      }
      broadcastGalaxyStates(now);
      break;
    }

    case 'galaxy_assist_ally': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const targetRoom = rooms.get(msg.targetShipCode);
      if (!targetRoom || targetRoom.code === room.code || getRoomCounts(targetRoom).humans === 0) return;
      const isAlly = Boolean(
        room.galaxyAllianceName &&
        targetRoom.galaxyAllianceName &&
        room.galaxyAllianceName === targetRoom.galaxyAllianceName
      );
      if (!isAlly) {
        send(client.ws, { type: 'error', message: 'Chỉ có thể tiếp viện cho tàu cùng Liên minh!' });
        return;
      }
      if (!targetRoom.hazards.boarding?.active || !targetRoom.hazards.boarding.enemyShip) {
        send(client.ws, { type: 'error', message: 'Tàu đồng minh hiện không trong trận chiến.' });
        return;
      }
      const strikeDmg = 18 + (room.galaxyUpgrades.turretLevel - 1) * 6;
      targetRoom.hazards.boarding.enemyShip.hullHp = Math.max(0, targetRoom.hazards.boarding.enemyShip.hullHp - strikeDmg);
      targetRoom.hazards.shieldHitsLeft = Math.min(8, targetRoom.hazards.shieldHitsLeft + 1);
      broadcast(targetRoom, {
        type: 'hazard_state',
        hazards: { ...targetRoom.hazards, boarding: { ...targetRoom.hazards.boarding } },
        event: {
          id: crypto.randomUUID(),
          kind: 'voyage_event',
          message: `🚀 Đồng minh ${room.galaxyShipName} bắn tiếp viện! (-${strikeDmg} Vỏ địch, +1 Khiên!)`,
          timestamp: now,
        },
      });
      pushGalaxyChat({
        shipCode: 'SYS',
        shipName: 'LIÊN MINH',
        senderName: 'TIẾP VIỆN',
        colorHex: '#34d399',
        allianceName: room.galaxyAllianceName,
        text: `⚡ ${room.galaxyShipName} vừa bắn tiếp viện cứu ${targetRoom.galaxyShipName} (-${strikeDmg} HP địch)!`,
        timestamp: now,
        isSystem: true,
      });
      broadcastGalaxyStates(now);
      break;
    }

    case 'galaxy_spawn_world_boss': {
      if (!client.roomCode) return;
      const existing = galaxyEnemies.find((e) => e.isWorldBoss && (e.respawnAt ?? 0) <= now);
      if (existing) {
        send(client.ws, { type: 'error', message: 'Siêu Chiến Hạm Vũ Trụ đang có mặt trên bản đồ!' });
        return;
      }
      spawnGalaxyWorldBoss(now);
      broadcastGalaxyStates(now);
      break;
    }

    case 'galaxy_attack': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.hazards.boarding?.active) {
        send(client.ws, { type: 'error', message: 'Tàu đang trong trận đổ bộ!' });
        return;
      }
      const playerStates = Array.from(room.players.values()).map((e) => e.state);
      if (msg.targetKind === 'enemy') {
        const enemyNode = galaxyEnemies.find((en) => en.id === msg.targetId && (en.respawnAt ?? 0) <= now);
        if (!enemyNode) {
          send(client.ws, { type: 'error', message: 'Mục tiêu không còn ở tọa độ này.' });
          return;
        }
        const dist = Math.hypot(enemyNode.x - room.galaxyX, enemyNode.y - room.galaxyY);
        if (dist > GALAXY_DOCK_RANGE) {
          const ratio = (dist - GALAXY_DOCK_RANGE * 0.65) / Math.max(1, dist);
          room.galaxyX = clampGalaxyCoord(room.galaxyX + (enemyNode.x - room.galaxyX) * ratio);
          room.galaxyY = clampGalaxyCoord(room.galaxyY + (enemyNode.y - room.galaxyY) * ratio);
        }
        room.galaxyTargetX = room.galaxyX;
        room.galaxyTargetY = room.galaxyY;
        const docked = dockEnemyShip(
          room.hazards,
          playerStates,
          now,
          enemyNode.name,
          enemyNode.maxHullHp,
          Boolean(enemyNode.isBoss),
          false,
          false
        );
        enemyNode.respawnAt = now + GALAXY_ENEMY_RESPAWN_MS;
        room.hazards = { ...room.hazards, boarding: { ...docked.boarding } };
        for (const p of playerStates) {
          broadcast(room, {
            type: 'player_rescue_state',
            playerId: p.id,
            shipId: p.shipId,
            hp5: p.hp5,
            maxHp5: p.maxHp5,
            boardingRole: p.boardingRole,
            squadRole: p.squadRole,
          });
        }
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: enemyNode.isBoss ? 'boss_spawned' : 'boarding_docked',
            message: `⚔ Đã tiếp cận và khóa cửa với ${enemyNode.name} tại (${Math.round(enemyNode.x)}, ${Math.round(enemyNode.y)})!`,
            timestamp: now,
          },
        });
        broadcastGalaxyStates(now);
        break;
      }

      if (msg.targetKind === 'player_ship') {
        const targetRoom = rooms.get(msg.targetId);
        if (!targetRoom || targetRoom.code === room.code || getRoomCounts(targetRoom).humans === 0) {
          send(client.ws, { type: 'error', message: 'Tàu người chơi không còn trực tuyến.' });
          return;
        }
        if (room.galaxyAllianceName && targetRoom.galaxyAllianceName === room.galaxyAllianceName) {
          send(client.ws, { type: 'error', message: 'Không thể tấn công tàu cùng Liên minh! Hãy dùng nút Tiếp viện hoặc Giao thương.' });
          return;
        }
        if (targetRoom.hazards.boarding?.active) {
          send(client.ws, { type: 'error', message: 'Tàu đó đang giao chiến với một tàu khác!' });
          return;
        }
        const dist = Math.hypot(targetRoom.galaxyX - room.galaxyX, targetRoom.galaxyY - room.galaxyY);
        if (dist > GALAXY_DOCK_RANGE) {
          const ratio = (dist - GALAXY_DOCK_RANGE * 0.65) / Math.max(1, dist);
          room.galaxyX = clampGalaxyCoord(room.galaxyX + (targetRoom.galaxyX - room.galaxyX) * ratio);
          room.galaxyY = clampGalaxyCoord(room.galaxyY + (targetRoom.galaxyY - room.galaxyY) * ratio);
        }
        room.galaxyTargetX = room.galaxyX;
        room.galaxyTargetY = room.galaxyY;

        const targetStates = Array.from(targetRoom.players.values()).map((e) => e.state);
        const attackerDocked = dockEnemyShip(
          room.hazards,
          playerStates,
          now,
          targetRoom.galaxyShipName,
          140,
          false,
          false,
          false
        );
        const defenderDocked = dockEnemyShip(
          targetRoom.hazards,
          targetStates,
          now,
          room.galaxyShipName,
          140,
          false,
          true,
          true
        );

        // Link both player ships so crews, AI bots, damage, bullets, and airlock stay 100% synchronized!
        attackerDocked.boarding.airlockOpen = true;
        defenderDocked.boarding.airlockOpen = true;
        attackerDocked.boarding.phase = 'engaged';
        defenderDocked.boarding.phase = 'engaged';

        room.linkedBattleRoomCode = targetRoom.code;
        targetRoom.linkedBattleRoomCode = room.code;
        room.hazards = { ...room.hazards, boarding: { ...attackerDocked.boarding } };
        targetRoom.hazards = { ...targetRoom.hazards, boarding: { ...defenderDocked.boarding } };
        syncMirrorFromPeerToRoom(room, targetRoom);
        syncMirrorFromPeerToRoom(targetRoom, room);

        for (const p of playerStates) {
          broadcast(room, {
            type: 'player_rescue_state',
            playerId: p.id,
            shipId: p.shipId,
            hp5: p.hp5,
            maxHp5: p.maxHp5,
            boardingRole: p.boardingRole,
            squadRole: p.squadRole,
          });
        }
        for (const p of targetStates) {
          broadcast(targetRoom, {
            type: 'player_rescue_state',
            playerId: p.id,
            shipId: p.shipId,
            hp5: p.hp5,
            maxHp5: p.maxHp5,
            boardingRole: p.boardingRole,
            squadRole: p.squadRole,
          });
        }
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'boarding_docked',
            message: `🚀 Đã đổ bộ tấn công tàu người chơi ${targetRoom.galaxyShipName}!`,
            timestamp: now,
          },
        });
        broadcast(targetRoom, {
          type: 'hazard_state',
          hazards: targetRoom.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'counter_raid',
            message: `🚨 BÁO ĐỘNG ĐỎ! Tàu người chơi ${room.galaxyShipName} đang đổ bộ tấn công bất ngờ — KHÔNG thể rút lui!`,
            timestamp: now,
          },
        });
        broadcastGalaxyStates(now);
        break;
      }
      break;
    }

    case 'set_escort_formation': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      room.hazards = { ...room.hazards, escortFormation: msg.formation };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'escort_formation',
          message: `🛡 Đội hình Hộ tống chuyển sang: ${ESCORT_FORMATION_META[msg.formation].label}`,
          timestamp: now,
        },
      });
      break;
    }

    case 'upgrade_escort': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const fleet = room.hazards.escortFleet ?? [];
      const target = fleet.find((e) => e.id === msg.escortId);
      if (!target) return;
      const cost = getEscortUpgradeCost(target);
      if (!cost) {
        send(entry.client?.ws, { type: 'error', message: 'Tàu hộ tống đã đạt cấp tối đa (Lv.3)!' });
        return;
      }
      const r = room.hazards.resources;
      if ((entry.state.credits ?? INITIAL_CREDITS) < cost.credits || r.rawOre < cost.rawOre || r.crystals < cost.crystals) {
        send(entry.client?.ws, { type: 'error', message: `Cần ${cost.credits}🪙, ${cost.rawOre} Quặng, ${cost.crystals} TT!` });
        return;
      }
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) - cost.credits;
      r.rawOre -= cost.rawOre;
      r.crystals -= cost.crystals;
      target.level = (target.level ?? 1) + 1;
      target.power = Math.min(3, target.power + 1);
      broadcast(room, { type: 'player_rescue_state', playerId: entry.state.id, credits: entry.state.credits });
      broadcast(room, {
        type: 'hazard_state',
        hazards: { ...room.hazards, escortFleet: [...fleet] },
        event: {
          id: crypto.randomUUID(),
          kind: 'escort_upgraded',
          message: `⬆ Đã nâng cấp ${target.name} lên Lv.${target.level}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'helm_sos_rescued': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const r = room.hazards.resources;
      r.rawOre = Math.min(99, r.rawOre + 3);
      r.crystals = Math.min(99, r.crystals + 2);
      r.medkits = Math.min(99, r.medkits + 1);
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + 75;
      const voyage = ensureVoyageState(room.hazards, now);
      voyage.rescuedCount = (voyage.rescuedCount ?? 0) + 1;
      const rankRes = awardRankPoints(entry.state, 35);
      broadcast(room, { type: 'player_rescue_state', playerId: entry.state.id, credits: entry.state.credits, rankPoints: rankRes.points });
      broadcast(room, {
        type: 'hazard_state',
        hazards: { ...room.hazards, crewScore: room.hazards.crewScore + 120, voyage: { ...voyage } },
        event: {
          id: crypto.randomUUID(),
          kind: 'sos_rescued',
          message: `🆘 Giải cứu thành công ${msg.shipName ?? 'tàu bị nạn'}! +75🪙 · +3 Quặng · +2 TT · +35 XP cấp bậc!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'trigger_counter_raid': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (room.hazards.boarding?.active) {
        send(client.ws, { type: 'error', message: 'Đang có giao tranh đổ bộ!' });
        return;
      }
      const playerStates = Array.from(room.players.values()).map((e) => e.state);
      const name = COUNTER_RAID_NAMES[Math.floor(Math.random() * COUNTER_RAID_NAMES.length)];
      const docked = dockEnemyShip(room.hazards, playerStates, now, name, 130, false, true);
      room.hazards = { ...room.hazards, counterRaidThreat: 0, boarding: { ...docked.boarding } };
      for (const p of playerStates) {
        broadcast(room, {
          type: 'player_rescue_state',
          playerId: p.id,
          shipId: p.shipId,
          hp5: p.hp5,
          maxHp5: p.maxHp5,
          boardingRole: p.boardingRole,
          squadRole: p.squadRole,
        });
      }
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'counter_raid',
          message: `🚨 ${name} đang đột kích Tàu K-8 để giải cứu tù binh! Mau thủ Phòng Giam Cánh Tây!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'set_perf_mode': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const nextMode: 'normal' | 'eco' = msg.perfMode === 'eco' ? 'eco' : 'normal';
      const targetCrew =
        nextMode === 'eco'
          ? room.gameMode === 'zombie'
            ? ECO_TARGET_CREW_ZOMBIE
            : ECO_TARGET_CREW_CLASSIC
          : getTargetCrewCount(room.gameMode);
      room.settings = { ...room.settings, perfMode: nextMode, targetCrewCount: targetCrew };
      // Trim excess AI bots immediately in eco mode to relieve lag!
      if (nextMode === 'eco') {
        const botIds = Array.from(room.players.values())
          .filter((e) => e.state.isBot && !e.state.isDead && !e.state.isDowned)
          .map((e) => e.state.id);
        const { humans } = getRoomCounts(room);
        const maxBots = Math.max(2, targetCrew - humans);
        let toRemove = botIds.length - maxBots;
        for (const id of botIds) {
          if (toRemove <= 0) break;
          removeBotFromRoom(room, id);
          toRemove--;
        }
      }
      room.hazards = { ...room.hazards, settings: { ...room.settings } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'perf_mode_changed',
          message:
            nextMode === 'eco'
              ? `🍃 Đã bật Chế độ Tiết kiệm (tối đa ${targetCrew} thành viên, giảm tải AI & hiệu ứng).`
              : `⚡ Đã bật Chế độ Chuẩn (mục tiêu ${targetCrew} thành viên).`,
          timestamp: now,
        },
      });
      break;
    }

    case 'set_boarding_tactic': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const boarding = ensureBoardingState(room.hazards);
      if (!boarding.active) return;
      const valid = new Set(['auto', 'rally_bridge', 'all_out', 'retreat_k8']);
      const tactic = valid.has(msg.tactic) ? msg.tactic : 'auto';
      boarding.tactic = tactic;
      if (tactic === 'retreat_k8') boarding.airlockOpen = true;
      room.hazards = { ...room.hazards, boarding: { ...boarding } };
      const label =
        tactic === 'rally_bridge'
          ? 'Tập hợp tại cầu đổ bộ'
          : tactic === 'all_out'
          ? 'Tổng tấn công tàu địch'
          : tactic === 'retreat_k8'
          ? 'Rút toàn bộ quân về Tàu K-8'
          : 'Tự động chiến đấu';
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'boarding_tactic',
          message: `🎯 Lệnh đội hình: ${label}!`,
          timestamp: now,
        },
      });
      break;
    }

    case 'extinguish_fire': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead || entry.state.isDowned) return;
      const removed = extinguishCabinFire(room.hazards, {
        fireId: msg.fireId,
        roomId: msg.roomId ?? entry.state.roomId ?? undefined,
        playerX: entry.state.x,
        playerY: entry.state.y,
        maxRange: 260,
      });
      if (!removed) {
        send(client.ws, { type: 'error', message: 'Không có đám cháy nào đủ gần để dập.' });
        return;
      }
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + 35;
      room.hazards = { ...room.hazards, crewScore: room.hazards.crewScore + 45, fires: [...(room.hazards.fires ?? [])] };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'fire_extinguished',
          message: `🧯 ${entry.state.name} đã dập tắt đám cháy ở ${getRoomById(removed.roomId)?.shortName ?? removed.roomId}! (+35đ)`,
          timestamp: now,
        },
      });
      break;
    }

    case 'vent_room_fire': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry || entry.state.isDead) return;
      const res = ventRoomToSuppressFire(room.hazards, msg.roomId);
      if (!res.ok) {
        send(client.ws, { type: 'error', message: res.reason ?? 'Không thể xả khí dập lửa.' });
        return;
      }
      entry.state.credits = (entry.state.credits ?? INITIAL_CREDITS) + 25;
      room.hazards = { ...room.hazards, fires: [...(room.hazards.fires ?? [])] };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'fire_vented',
          message: `💨 ${entry.state.name} đã xả khí dập lửa tại ${getRoomById(msg.roomId)?.shortName ?? msg.roomId}! (-${res.oxygenCost}% O₂)`,
          timestamp: now,
        },
      });
      break;
    }

    case 'start_wave_defense': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const wd = startWaveDefense(room.hazards, now);
      room.hazards = { ...room.hazards, waveDefense: { ...wd } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'wave_defense',
          message: '🛡️ Chế độ Thủ thành theo đợt đã kích hoạt! Chuẩn bị đón Đợt 1 sau 5 giây!',
          timestamp: now,
        },
      });
      break;
    }

    case 'stop_wave_defense': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      stopWaveDefense(room.hazards);
      room.hazards = { ...room.hazards, waveDefense: room.hazards.waveDefense ? { ...room.hazards.waveDefense } : undefined };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'wave_defense',
          message: '⏹️ Đã tạm dừng chế độ Thủ thành theo đợt.',
          timestamp: now,
        },
      });
      break;
    }

    case 'set_cosmetic_loadout': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const entry = room.players.get(client.id);
      if (!entry) return;
      const allowedPets = new Set(['none', 'drone_orb', 'star_cat', 'nebula_jelly', 'mini_rocket']);
      const allowedTrails = new Set(['none', 'spark', 'frost', 'aurora']);
      const allowedSkins = new Set(['standard', 'gold', 'neon', 'starlight']);
      if (msg.petId && allowedPets.has(msg.petId)) {
        entry.state.petId = msg.petId as typeof entry.state.petId;
      }
      if (msg.trailId && allowedTrails.has(msg.trailId)) {
        entry.state.trailId = msg.trailId as typeof entry.state.trailId;
      }
      if (msg.suitSkinId && allowedSkins.has(msg.suitSkinId)) {
        entry.state.suitSkinId = msg.suitSkinId as typeof entry.state.suitSkinId;
      }
      broadcast(room, {
        type: 'player_updated',
        playerId: entry.state.id,
        name: entry.state.name,
        colorId: entry.state.colorId,
        petId: entry.state.petId,
        trailId: entry.state.trailId,
        suitSkinId: entry.state.suitSkinId,
      });
      break;
    }

    case 'transfer_credits': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const sender = room.players.get(client.id);
      const target = room.players.get(msg.targetId);
      if (!sender || !target || sender.state.id === target.state.id) {
        send(client.ws, { type: 'error', message: 'Không tìm thấy người nhận hợp lệ.' });
        return;
      }
      if (sender.state.isDead || target.state.isDead) {
        send(client.ws, { type: 'error', message: 'Chỉ có thể chuyển khoản cho thành viên còn sống.' });
        return;
      }
      const amount = Math.floor(Number(msg.amount));
      if (!Number.isFinite(amount) || amount < MIN_TRANSFER_AMOUNT || amount > MAX_TRANSFER_AMOUNT) {
        send(client.ws, { type: 'error', message: `Số tiền chuyển phải từ ${MIN_TRANSFER_AMOUNT} đến ${MAX_TRANSFER_AMOUNT}🪙.` });
        return;
      }
      const senderCredits = sender.state.credits ?? INITIAL_CREDITS;
      if (senderCredits < amount) {
        send(client.ws, { type: 'error', message: `Không đủ tiền để chuyển (hiện có ${senderCredits}🪙).` });
        return;
      }
      sender.state.credits = senderCredits - amount;
      target.state.credits = (target.state.credits ?? INITIAL_CREDITS) + amount;
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: sender.state.id,
        credits: sender.state.credits,
      });
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: target.state.id,
        credits: target.state.credits,
      });
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'morale_boosted',
          message: `💸 ${sender.state.name} đã chuyển ${amount}🪙 cho ${target.state.name}!`,
          timestamp: now,
        },
      });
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

  // --- Smart AI rescue & medbay treatment (all modes, BFS pathfinding, solo slow carry or duo fast carry) ---
  const busyRescueBots = new Set<string>();
  const batchedMoves: {
    playerId: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: number;
    isMoving: boolean;
    roomId: RoomId | null;
  }[] = [];
  const moveRescueBot = (bot: PlayerState, goalX: number, goalY: number, speed: number) => {
    const allowBridge = Boolean(room.hazards.boarding?.airlockOpen);
    if (stepRescueBotMove(room.rescuePaths, bot, goalX, goalY, speed, dtSec, now, allowBridge)) {
      batchedMoves.push({
        playerId: bot.id,
        x: bot.x,
        y: bot.y,
        vx: bot.vx,
        vy: bot.vy,
        facing: bot.facing,
        isMoving: bot.isMoving,
        roomId: bot.roomId,
      });
    }
  };

  if (!room.meeting?.active && !room.matchEnd) {
    const o2Emergency = isOxygenEmergency(room.hazards);
    const o2Critical = isOxygenCritical(room.hazards);
    const activeBreachCount = room.hazards.hullBreaches?.length ?? 0;

    // Identify bots actively fixing oxygen/hull leaks so rescue logic NEVER pulls them off root-cause survival!
    const oxygenProtectedBots = new Set<string>();
    if (o2Emergency) {
      for (const [bid, brain] of room.botBrains) {
        if (
          brain.goalKind === 'weld_breach' ||
          (brain.goalKind === 'mission' &&
            (brain.targetRoomId === 'zen_oxygen' || brain.targetRoomId === 'hydroponics'))
        ) {
          oxygenProtectedBots.add(bid);
        }
      }
    }
    const livingHealthyBotsCount = Array.from(room.players.values()).filter(
      (e) =>
        e.state.isBot &&
        !e.state.isDead &&
        !e.state.isDowned &&
        (e.state.shipId ?? 'k8') === 'k8' &&
        room.roles.get(e.state.id) !== 'impostor'
    ).length;
    const o2ReserveNeed = o2Emergency
      ? Math.min(livingHealthyBotsCount, (o2Critical ? 3 : 2) + Math.min(activeBreachCount, 1))
      : 0;

    const downedEntries = Array.from(room.players.values())
      .filter((e) => !e.state.isDead && e.state.isDowned && (e.state.shipId ?? 'k8') === 'k8')
      .sort((a, b) => (a.state.isBot ? 1 : 0) - (b.state.isBot ? 1 : 0));
    for (const targetEntry of downedEntries) {
      const target = targetEntry.state;
      // Prune dead/downed/missing carriers, AND drop low-HP bot carriers during critical O2 loss so they don't die on top of mates!
      const validCarriers = (target.carrierIds ?? []).filter((cid) => {
        const ce = room.players.get(cid);
        if (!ce || ce.state.isDead || ce.state.isDowned || (ce.state.shipId ?? 'k8') !== (target.shipId ?? 'k8')) {
          return false;
        }
        if (o2Emergency && ce.state.isBot) {
          const hp = ce.state.vitals?.hp ?? 100;
          if (oxygenProtectedBots.has(cid) || (o2Critical && hp < 45)) {
            return false;
          }
        }
        return true;
      });
      if (validCarriers.length !== (target.carrierIds ?? []).length) {
        target.carrierIds = validCarriers;
        broadcast(room, {
          type: 'player_rescue_state',
          playerId: target.id,
          isDowned: true,
          carrierIds: validCarriers,
        });
      }

      const alreadyInMedbay = isInsideMedbayForTreatment(target);
      const assignedBots: { state: PlayerState; client: ClientRecord | null }[] = [];
      if (alreadyInMedbay) {
        const doctorBot = Array.from(room.players.values())
          .filter(
            (e) =>
              e.state.isBot &&
              !e.state.isDead &&
              !e.state.isDowned &&
              (e.state.shipId ?? 'k8') === 'k8' &&
              !busyRescueBots.has(e.state.id) &&
              !oxygenProtectedBots.has(e.state.id) &&
              room.roles.get(e.state.id) !== 'impostor'
          )
          .sort((a, b) => {
            const aDoc = a.state.job === 'doctor' ? -500 : 0;
            const bDoc = b.state.job === 'doctor' ? -500 : 0;
            return (
              Math.hypot(a.state.x - target.x, a.state.y - target.y) +
              aDoc -
              (Math.hypot(b.state.x - target.x, b.state.y - target.y) + bDoc)
            );
          })[0];
        if (doctorBot) {
          assignedBots.push(doctorBot);
          busyRescueBots.add(doctorBot.state.id);
        }
      } else {
        for (const cid of validCarriers) {
          const ce = room.players.get(cid);
          if (ce && ce.state.isBot && (ce.state.shipId ?? 'k8') === 'k8') {
            assignedBots.push(ce);
            busyRescueBots.add(ce.state.id);
          }
        }
        // Throttle carriers during an oxygen emergency so bots fix O₂ first instead of dogpiling and wiping!
        const maxCarriersNow = o2Emergency ? 1 : REQUIRED_CARRIERS;
        const canSpareMoreRescuers = !o2Emergency || livingHealthyBotsCount - busyRescueBots.size > o2ReserveNeed;
        const needCount = canSpareMoreRescuers ? Math.max(0, maxCarriersNow - validCarriers.length) : 0;
        if (needCount > 0) {
          // Prefer non-doctor bots first so Doctors stay free to treat at Phòng Y tế
          const candidates = Array.from(room.players.values())
            .filter(
              (e) =>
                e.state.isBot &&
                !e.state.isDead &&
                !e.state.isDowned &&
                (e.state.shipId ?? 'k8') === 'k8' &&
                !busyRescueBots.has(e.state.id) &&
                !oxygenProtectedBots.has(e.state.id) &&
                (!o2Emergency || (e.state.vitals?.hp ?? 100) >= 50) &&
                !validCarriers.includes(e.state.id) &&
                room.roles.get(e.state.id) !== 'impostor'
            )
            .sort((a, b) => {
              const aDoc = a.state.job === 'doctor' ? 90 : 0;
              const bDoc = b.state.job === 'doctor' ? 90 : 0;
              const distA = Math.hypot(a.state.x - target.x, a.state.y - target.y) + aDoc;
              const distB = Math.hypot(b.state.x - target.x, b.state.y - target.y) + bDoc;
              return distA - distB;
            })
            .slice(0, needCount);
          for (const cand of candidates) {
            assignedBots.push(cand);
            busyRescueBots.add(cand.state.id);
          }
        }
      }

      const humanCarrier = validCarriers
        .map((cid) => room.players.get(cid)?.state)
        .find((s): s is PlayerState => Boolean(s && !s.isBot && !s.isDead && !s.isDowned));
      const attachedBotIds = validCarriers.filter((cid) => room.players.get(cid)?.state.isBot);

      for (const botEntry of assignedBots) {
        const bot = botEntry.state;
        const isAttached = (target.carrierIds ?? []).includes(bot.id);
        const carrierCount = target.carrierIds?.length ?? 0;
        const targetDist = Math.hypot(target.x - bot.x, target.y - bot.y);

        if (alreadyInMedbay) {
          if (targetDist <= CARRY_RANGE + 30) {
            const medRes = getShipResources(room.hazards);
            const usedMedkit = medRes.medkits >= 1;
            if (usedMedkit) {
              room.hazards = {
                ...room.hazards,
                resources: {
                  ...medRes,
                  medkits: Math.max(0, medRes.medkits - 1),
                },
              };
            }
            const reviveHp = usedMedkit ? Math.max(getReviveHp(bot.job), 80) : 70;
            const reviveHp5 = Math.max(1, Math.min(MAX_BOARDING_HP, Math.ceil((reviveHp / 100) * MAX_BOARDING_HP)));
            bot.credits = (bot.credits ?? INITIAL_CREDITS) + (bot.job === 'doctor' ? DOCTOR_REVIVE_PAY : 15);
            target.isDowned = false;
            target.downedAt = undefined;
            target.carrierIds = [];
            target.treatmentProgress = 0;
            target.hp5 = reviveHp5;
            target.maxHp5 = MAX_BOARDING_HP;
            room.rescuePaths.delete(bot.id);
            const tv = target.vitals ?? createInitialVitals();
            target.vitals = {
              ...tv,
              hp: reviveHp,
              hunger: Math.max(tv.hunger, 55),
              stamina: Math.max(tv.stamina, 65),
              morale: Math.min(100, (tv.morale ?? 80) + 10),
            };
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: target.id,
              isDowned: false,
              carrierIds: [],
              treatmentProgress: 0,
              hp5: target.hp5,
              maxHp5: target.maxHp5,
            });
            broadcast(room, {
              type: 'player_vitals',
              playerId: target.id,
              vitals: target.vitals,
            });
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'player_revived',
                message: usedMedkit
                  ? `🩺 AI ${bot.name} đã dùng 1 Bộ y tế cứu sống ${target.name} tại Phòng Y tế (${reviveHp5}/${MAX_BOARDING_HP} HP)!`
                  : `🩺 AI ${bot.name} đã sơ cứu khẩn cấp cho ${target.name} tại Phòng Y tế (${reviveHp5}/${MAX_BOARDING_HP} HP)!`,
                timestamp: now,
              },
            });
            break;
          }
          moveRescueBot(bot, target.x, target.y, 198);
          continue;
        }

        if (!isAttached) {
          if (targetDist <= CARRY_RANGE - 10) {
            const nextC = [...(target.carrierIds ?? []), bot.id].slice(0, REQUIRED_CARRIERS);
            target.carrierIds = nextC;
            room.rescuePaths.delete(bot.id);
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: target.id,
              isDowned: true,
              carrierIds: nextC,
            });
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'player_carried',
                message:
                  nextC.length >= REQUIRED_CARRIERS
                    ? `AI ${bot.name} đã phụ khiêng nhanh ${target.name} về Phòng Y tế (2/2)!`
                    : `AI ${bot.name} đang tự khiêng chậm ${target.name} về Phòng Y tế (1/2) — vào phụ để đi nhanh hơn!`,
                timestamp: now,
              },
            });
          } else {
            moveRescueBot(bot, target.x, target.y, 215);
          }
          continue;
        }

        // Attached to downed teammate: check arrival inside Phòng Y tế first
        if (isInsideMedbayForTreatment(target)) {
          const medRes = getShipResources(room.hazards);
          if (bot.job === 'doctor' && medRes.medkits >= 1) {
            room.hazards = {
              ...room.hazards,
              resources: {
                ...medRes,
                medkits: Math.max(0, medRes.medkits - 1),
              },
            };
            const reviveHp = getReviveHp(bot.job);
            const reviveHp5 = Math.max(1, Math.min(MAX_BOARDING_HP, Math.ceil((reviveHp / 100) * MAX_BOARDING_HP)));
            bot.credits = (bot.credits ?? INITIAL_CREDITS) + DOCTOR_REVIVE_PAY;
            target.isDowned = false;
            target.downedAt = undefined;
            target.carrierIds = [];
            target.treatmentProgress = 0;
            target.hp5 = reviveHp5;
            target.maxHp5 = MAX_BOARDING_HP;
            room.rescuePaths.delete(bot.id);
            const tv = target.vitals ?? createInitialVitals();
            target.vitals = {
              ...tv,
              hp: reviveHp,
              hunger: Math.max(tv.hunger, 55),
              stamina: Math.max(tv.stamina, 65),
              morale: Math.min(100, (tv.morale ?? 80) + 10),
            };
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: target.id,
              isDowned: false,
              carrierIds: [],
              treatmentProgress: 0,
              hp5: target.hp5,
              maxHp5: target.maxHp5,
            });
            broadcast(room, {
              type: 'player_vitals',
              playerId: target.id,
              vitals: target.vitals,
            });
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'player_revived',
                message: `🩺 Bác sĩ AI ${bot.name} đã dùng 1 Bộ y tế chữa trị cho ${target.name} tại Phòng Y tế (+${reviveHp} HP)!`,
                timestamp: now,
              },
            });
          } else {
            target.carrierIds = [];
            for (const aid of attachedBotIds) room.rescuePaths.delete(aid);
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: target.id,
              isDowned: true,
              carrierIds: [],
            });
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'player_carried',
                message:
                  bot.job === 'doctor'
                    ? `Đã đưa ${target.name} vào Phòng Y tế — đang chờ Bộ y tế để chữa trị!`
                    : `Đã khiêng ${target.name} vào Phòng Y tế — đang chờ 🩺 Bác sĩ chữa trị!`,
                timestamp: now,
              },
            });
          }
          break;
        }

        // Carry speed: slow when solo (1/2), fast when duo (2/2)!
        const carrySpeed = 195 * getCarrySpeedMultiplier(Math.max(1, carrierCount));
        if (humanCarrier) {
          // Cooperate smoothly alongside human co-carrier instead of fighting over direction
          const hDist = Math.hypot(humanCarrier.x - bot.x, humanCarrier.y - bot.y);
          if (hDist > 26) {
            const prefAng = Math.atan2(bot.y - humanCarrier.y, bot.x - humanCarrier.x);
            const coSpot = findClearFollowPoint(humanCarrier.x, humanCarrier.y, prefAng, 34);
            moveRescueBot(bot, coSpot.x, coSpot.y, Math.max(carrySpeed, 185));
          }
        } else {
          // Solo bot carries slowly right away OR 2 bots carry together in formation using BFS pathfinding
          const botSlot = attachedBotIds.indexOf(bot.id);
          const offsetX = attachedBotIds.length >= 2 ? (botSlot === 0 ? -14 : 14) : 0;
          moveRescueBot(bot, MEDBAY_RESPAWN_POINT.x + offsetX, MEDBAY_RESPAWN_POINT.y, carrySpeed);
        }
      }

      if (target.isDowned && (target.carrierIds?.length ?? 0) >= 1) {
        const carriers = (target.carrierIds ?? [])
          .map((cid) => room.players.get(cid)?.state)
          .filter((s): s is PlayerState => Boolean(s && !s.isDead && !s.isDowned));
        const pos = computeCarriedPosition(carriers);
        if (pos) {
          const cPos = clampToWalkable(pos.x, pos.y, target.x, target.y, Boolean(room.hazards.boarding?.airlockOpen));
          target.x = cPos.x;
          target.y = cPos.y;
          target.roomId = getRoomAtPoint(cPos.x, cPos.y);
          batchedMoves.push({
            playerId: target.id,
            x: cPos.x,
            y: cPos.y,
            vx: 0,
            vy: 0,
            facing: target.facing,
            isMoving: false,
            roomId: target.roomId,
          });
        }
      }
    }
  }

  // AI Doctor proactively heals any living injured crewmate (missing HP, not just downed!) nearby or inside Phòng Y tế (0 medkits consumed)
  for (const docEntry of room.players.values()) {
    const docBot = docEntry.state;
    if (!docBot.isBot || docBot.job !== 'doctor' || docBot.isDead || docBot.isDowned || (docBot.shipId ?? 'k8') !== 'k8') continue;
    if (busyRescueBots.has(docBot.id)) continue;
    const lastHealAt = (docBot as PlayerState & { _lastInjuredHealAt?: number })._lastInjuredHealAt ?? 0;
    if (now - lastHealAt < 2400) continue;
    const patientEntry = Array.from(room.players.values()).find((pe) => {
      const p = pe.state;
      if (p.id === docBot.id || p.isDead || p.isDowned || (p.shipId ?? 'k8') !== 'k8') return false;
      const pv = p.vitals ?? createInitialVitals();
      const injured = pv.hp < 95 || getUnitHp5(p) < MAX_BOARDING_HP;
      if (!injured) return false;
      const nearDoc = Math.hypot(p.x - docBot.x, p.y - docBot.y) <= CHECKUP_RANGE + 30;
      const bothMed = docBot.roomId === 'medbay' && p.roomId === 'medbay';
      return nearDoc || bothMed;
    });
    if (!patientEntry) continue;
    (docBot as PlayerState & { _lastInjuredHealAt?: number })._lastInjuredHealAt = now;
    const patient = patientEntry.state;
    const pv = patient.vitals ?? createInitialVitals();
    const nextHp = Math.min(100, pv.hp + 25);
    const nextHp5 = Math.min(MAX_BOARDING_HP, Math.max(getUnitHp5(patient) + 2, Math.ceil(nextHp / 10)));
    patient.vitals = { ...pv, hp: nextHp, morale: Math.min(100, (pv.morale ?? 80) + 6) };
    syncVitalsFromHp5(patient, nextHp5);
    broadcast(room, {
      type: 'player_vitals',
      playerId: patient.id,
      vitals: patient.vitals,
    });
    broadcast(room, {
      type: 'player_rescue_state',
      playerId: patient.id,
      hp5: patient.hp5,
      maxHp5: patient.maxHp5,
    });
    broadcast(room, {
      type: 'hazard_state',
      hazards: room.hazards,
      event: {
        id: crypto.randomUUID(),
        kind: 'medical_checkup',
        message: `🩺 BS ${docBot.name} đã băng bó hồi máu cho ${patient.name} (${patient.hp5}/${MAX_BOARDING_HP} HP)!`,
        timestamp: now,
      },
    });
  }

  const boardingRef = room.hazards.boarding;
  const boardingActiveNow = Boolean(boardingRef?.active && boardingRef.enemyShip);
  const allyOnEnemyNow =
    boardingActiveNow &&
    Array.from(room.players.values()).some((e) => !e.state.isBot && !e.state.isDead && e.state.shipId === 'enemy');
  const enemyOnK8Now =
    boardingActiveNow &&
    Boolean(boardingRef?.enemyShip?.crew.some((en) => !en.isDowned && !en.inBrig && en.shipId === 'k8'));
  const boardingRetreatingNow = boardingRef?.phase === 'retreating';
  const boardingBusyBots = new Set<string>();
  if (boardingActiveNow) {
    for (const e of room.players.values()) {
      const p = e.state;
      if (!p.isBot || p.isDead || p.isDowned) continue;
      if (
        p.carryingEnemyId ||
        p.shipId === 'enemy' ||
        (p.boardingRole === 'boarder' &&
          p.squadRole !== 'caretaker' &&
          ((!boardingRetreatingNow &&
            (p.squadRole === 'assault' || p.squadRole === 'medic') &&
            getUnitHp5(p) >= 4) ||
            (enemyOnK8Now && (p.squadRole === 'guard' || boardingRef?.isCounterRaid) && getUnitHp5(p) >= 4) ||
            (!boardingRetreatingNow &&
              p.squadRole === 'guard' &&
              !enemyOnK8Now &&
              allyOnEnemyNow &&
              getUnitHp5(p) >= 6) ||
            (boardingRef?.airlockOpen &&
              (allyOnEnemyNow || boardingRef.phase === 'engaged') &&
              (getUnitHp5(p) >= 4 || getUnitHp5(p) <= 3))))
      ) {
        boardingBusyBots.add(p.id);
      }
    }
  }

  for (const action of actions) {
    const botEntry = room.players.get(action.botId);
    if (!botEntry || botEntry.state.isDead || botEntry.state.isDowned || busyRescueBots.has(action.botId) || boardingBusyBots.has(action.botId)) continue;

    if (action.type === 'move') {
      const clamped = clampToWalkable(action.x, action.y, botEntry.state.x, botEntry.state.y);
      const roomId = getRoomAtPoint(clamped.x, clamped.y);
      const moved = Math.hypot(clamped.x - botEntry.state.x, clamped.y - botEntry.state.y);
      const wasMoving = botEntry.state.isMoving;
      botEntry.state.x = clamped.x;
      botEntry.state.y = clamped.y;
      botEntry.state.vx = action.vx;
      botEntry.state.vy = action.vy;
      botEntry.state.facing = action.facing;
      botEntry.state.isMoving = action.isMoving;
      botEntry.state.roomId = roomId;
      if (moved > 0.25 || wasMoving !== action.isMoving) {
        batchedMoves.push({
          playerId: action.botId,
          x: clamped.x,
          y: clamped.y,
          vx: action.vx,
          vy: action.vy,
          facing: action.facing,
          isMoving: action.isMoving,
          roomId,
        });
      }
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
      const stationRoomId = REPAIR_STATION_MAP.get(action.stationId)?.roomId;
      const warCaretaker = isWartimeCaretaker(botEntry.state, room.hazards);
      if (!canJobRepair(botEntry.state.job, stationRoomId).ok && !warCaretaker) continue;
      const repairRes = getShipResources(room.hazards);
      if ((repairRes.spareParts ?? 0) < 1 && !warCaretaker) continue;
      const prevStatus = room.repairs.status;
      const res = markStationRepaired(room.repairs, action.stationId, botEntry.state.name, now);
      room.repairs = res.round;
      if (res.changed) {
        const curRes = getShipResources(room.hazards);
        room.hazards = {
          ...room.hazards,
          resources: {
            ...curRes,
            spareParts: Math.max(0, (curRes.spareParts ?? 0) - 1),
          },
        };
        const repairPay = computeWorkSalary(botEntry.state.job, stationRoomId, BASE_REPAIR_PAY);
        botEntry.state.credits = (botEntry.state.credits ?? INITIAL_CREDITS) + repairPay;
        broadcast(room, { type: 'hazard_state', hazards: room.hazards });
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
      if (mission.type === 'cook' && botEntry.state.job !== 'chef') continue;
      if (
        !canJobDoMission(botEntry.state.job, mission.roomId).ok &&
        !canEmergencyOverrideOxygen(botEntry.state, room.hazards, mission.roomId) &&
        !canEmergencyOverrideDefense(botEntry.state, room.hazards, mission.roomId, now)
      ) {
        continue;
      }
      if (!checkMissionResourceCost(room.hazards, mission.type, now).ok) continue;
      const salaryPay = computeWorkSalary(botEntry.state.job, mission.roomId, BASE_MISSION_PAY);
      botEntry.state.credits = (botEntry.state.credits ?? INITIAL_CREDITS) + salaryPay;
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
        case 'cook':
          hz = { ...hz, crewScore: hz.crewScore + 100 };
          eventMessage = `${botEntry.state.name} (Đầu bếp) nấu xong mẻ đồ ăn (-1 Lương thực → +3 Suất ăn)!`;
          break;
        case 'hydro_harvest':
          hz = { ...hz, crewScore: hz.crewScore + 80, oxygenLevel: Math.min(100, hz.oxygenLevel + 14) };
          eventMessage = `${botEntry.state.name} thu hoạch rau thủy canh (+2 Lương thực, +14% O₂)!`;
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
          eventMessage = `${botEntry.state.name} điều chế quặng → +2 Tinh thể, +2 Dầu, +2 Linh kiện, +6 Đạn!`;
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
          eventMessage = `${botEntry.state.name} lắp ráp robot tại Xưởng cơ khí (+1 Kiện, +2 Linh kiện, +3 Đạn)!`;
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
      const warCaretaker = isWartimeCaretaker(botEntry.state, room.hazards);
      const o2BreachFix = isOxygenBreachOverride(botEntry.state, room.hazards);
      if (!canJobWeldBreach(botEntry.state.job).ok && !warCaretaker && !o2BreachFix) continue;
      const weldRes = getShipResources(room.hazards);
      if ((weldRes.spareParts ?? 0) < 1 && !warCaretaker && !o2BreachFix) continue;
      const welded = weldHullBreach(room.hazards, botEntry.state.x, botEntry.state.y, action.breachId);
      if (!welded.ok) continue;
      const weldPay =
        botEntry.state.job === 'mechanic' || botEntry.state.job === 'electrician'
          ? Math.round(BASE_BREACH_PAY * 1.5)
          : BASE_BREACH_PAY;
      botEntry.state.credits = (botEntry.state.credits ?? INITIAL_CREDITS) + weldPay;
      const postWeldRes = getShipResources(welded.state);
      room.hazards = {
        ...welded.state,
        resources: {
          ...postWeldRes,
          spareParts: Math.max(0, (postWeldRes.spareParts ?? 0) - 1),
        },
      };
      broadcast(room, { type: 'hazard_state', hazards: room.hazards });
    } else if (action.type === 'scan_map') {
      if (botEntry.state.job !== 'radar_scanner') continue;
      if (room.hazards.faultsRevealedRound === room.repairs.roundNumber) continue;
      room.hazards = {
        ...room.hazards,
        faultsRevealedRound: room.repairs.roundNumber,
        faultsRevealedAt: now,
      };
      broadcast(room, { type: 'hazard_state', hazards: room.hazards });
    } else if (action.type === 'buy_food') {
      if (botEntry.state.roomId !== 'dining') continue;
      const curCredits = botEntry.state.credits ?? INITIAL_CREDITS;
      const curRes = getShipResources(room.hazards);
      const check = canBuyCanteenItem(curCredits, action.itemId, curRes);
      if (!check.ok || !check.item) continue;
      const item = check.item;
      room.hazards = {
        ...room.hazards,
        resources: {
          ...curRes,
          ...(item.mealCost ? { cookedMeals: Math.max(0, (curRes.cookedMeals ?? 0) - item.mealCost) } : {}),
          ...(item.medkitCost ? { medkits: Math.max(0, curRes.medkits - item.medkitCost) } : {}),
        },
      };
      botEntry.state.credits = curCredits - item.price;
      let chefTipNote = '';
      if (item.mealCost && item.mealCost > 0) {
        const chefEntry = Array.from(room.players.values()).find(
          (p) => !p.state.isDead && p.state.job === 'chef' && p.state.id !== botEntry.state.id
        );
        if (chefEntry) {
          const tip = Math.floor(item.price * 0.5);
          chefEntry.state.credits = (chefEntry.state.credits ?? INITIAL_CREDITS) + tip;
          if (!chefEntry.state.isBot) {
            send(chefEntry.client?.ws, {
              type: 'player_rescue_state',
              playerId: chefEntry.state.id,
              credits: chefEntry.state.credits,
            });
          }
          chefTipNote = ` · Đầu bếp ${chefEntry.state.name} +${tip}🪙`;
        }
      }
      const cv = botEntry.state.vitals ?? createInitialVitals();
      const bladderDrop = item.id === 'space_coffee' || item.id === 'zen_tea' || item.id === 'smoothie_boost' ? 5 : 3;
      botEntry.state.vitals = {
        ...cv,
        hunger: Math.min(100, cv.hunger + item.hunger),
        hp: Math.min(100, cv.hp + item.hp),
        stamina: Math.min(100, cv.stamina + item.stamina),
        morale: Math.min(100, (cv.morale ?? 80) + item.morale),
        bladder: Math.max(0, (cv.bladder ?? 100) - bladderDrop),
        antivirusCharges: Math.min(6, cv.antivirusCharges + (item.antivirusCharges ?? 0)),
      };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'food_bought',
          message: `${botEntry.state.name} mua ${item.icon} ${item.name} (-${item.price}🪙${chefTipNote})!`,
          timestamp: now,
        },
      });
    } else if (action.type === 'use_restroom') {
      if (botEntry.state.roomId !== 'restroom') continue;
      const cv = botEntry.state.vitals ?? createInitialVitals();
      botEntry.state.vitals = {
        ...cv,
        bladder: 100,
        stamina: Math.min(100, cv.stamina + 10),
        morale: Math.min(100, (cv.morale ?? 80) + 12),
      };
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

  // Tick active cabin fires & Wave Defense independently of whether a boarding fight is already open
  if (room.hazards.fires && room.hazards.fires.length > 0 && !room.meeting?.active && !room.matchEnd) {
    const fTick = tickCabinFires(
      room.hazards,
      Array.from(room.players.values()).map((e) => e.state),
      now,
      dtSec
    );
    if (fTick.spreadFires.length > 0) {
      broadcast(room, {
        type: 'hazard_state',
        hazards: { ...room.hazards, fires: [...room.hazards.fires] },
        event: {
          id: crypto.randomUUID(),
          kind: 'fire_started',
          message: `🔥 Đám cháy đã lan sang ${getRoomById(fTick.spreadFires[0].roomId)?.shortName ?? fTick.spreadFires[0].roomId}!`,
          timestamp: now,
        },
      });
    }
    for (const burnedId of fTick.burnedPlayerIds) {
      const bp = room.players.get(burnedId);
      if (bp?.state.vitals) {
        broadcast(room, { type: 'player_vitals', playerId: burnedId, vitals: bp.state.vitals });
      }
    }
  }

  if (room.hazards.waveDefense?.active && !room.meeting?.active && !room.matchEnd) {
    const wd = room.hazards.waveDefense;
    if (wd.phase === 'prep' && now >= wd.nextWaveAt && !room.hazards.boarding?.active) {
      const spec = getWaveEnemySpec(wd.wave);
      wd.phase = 'combat';
      const docked = dockEnemyShip(
        room.hazards,
        Array.from(room.players.values()).map((e) => e.state),
        now,
        spec.shipName,
        spec.maxHullHp,
        spec.isBoss
      );
      docked.boarding.airlockOpen = true;
      room.hazards = { ...room.hazards, boarding: { ...docked.boarding }, waveDefense: { ...wd } };
      if (spec.spawnZombieNest && !room.hazards.fires?.length) {
        spawnCabinFire(room.hazards, now);
      }
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'wave_defense',
          message: `🌊 Đợt ${wd.wave}: ${spec.shipName} đang áp sát! Cửa cầu đổ bộ đã mở!`,
          timestamp: now,
        },
      });
    } else if (wd.phase === 'combat' && !room.hazards.boarding?.active) {
      const cleared = markWaveCleared(room.hazards, now);
      for (const e of room.players.values()) {
        if (!e.state.isDead) {
          e.state.credits = (e.state.credits ?? INITIAL_CREDITS) + cleared.rewardCredits;
        }
      }
      room.hazards = {
        ...room.hazards,
        crewScore: room.hazards.crewScore + cleared.rewardScore,
        waveDefense: { ...room.hazards.waveDefense! },
      };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'wave_defense',
          message: `✅ Vượt qua Đợt ${cleared.clearedWave}! Thưởng +${cleared.rewardCredits}đ · Đợt ${cleared.nextWave} tới sau 18s!`,
          timestamp: now,
        },
      });
    }
  }

  if (room.hazards.boarding?.active && !room.meeting?.active && !room.matchEnd) {
    const peerRoom = getLinkedBattlePeer(room);
    const isLinkedPvp = Boolean(peerRoom);
    if (peerRoom) {
      syncMirrorFromPeerToRoom(room, peerRoom);
    }
    const prevEnemyHpById = new Map<string, number>();
    if (isLinkedPvp && room.hazards.boarding.enemyShip) {
      for (const u of room.hazards.boarding.enemyShip.crew) {
        prevEnemyHpById.set(u.id, u.hp5);
      }
    }
    const prevAirlockOpen = Boolean(room.hazards.boarding.airlockOpen);
    const prevEnemySurrendered = Boolean(room.hazards.boarding.enemyShip?.surrendered);

    const prevShipIds = new Map<string, 'k8' | 'enemy'>();
    for (const e of room.players.values()) {
      prevShipIds.set(e.state.id, e.state.shipId ?? 'k8');
    }
    const bTick = tickBoardingSimulation(room.hazards, stateMap, now, dtSec, () => crypto.randomUUID(), busyRescueBots, isLinkedPvp);

    if (isLinkedPvp && peerRoom && room.hazards.boarding.enemyShip && peerRoom.hazards.boarding?.active) {
      // Forward projectile/mine damage applied to mirrored units directly to the real player/bot in peerRoom
      for (const u of room.hazards.boarding.enemyShip.crew) {
        const prevHp = prevEnemyHpById.get(u.id);
        if (typeof prevHp !== 'number') continue;
        const dmg = prevHp - u.hp5;
        if (dmg <= 0) continue;
        const peerEntry = peerRoom.players.get(u.id);
        if (!peerEntry || peerEntry.state.isDead || peerEntry.state.isDowned) continue;
        const nextHp5 = Math.max(0, getUnitHp5(peerEntry.state) - dmg);
        syncVitalsFromHp5(peerEntry.state, nextHp5);
        if (nextHp5 <= 0) {
          peerEntry.state.isDowned = true;
          peerEntry.state.downedAt = now;
          peerEntry.state.carrierIds = [];
          peerEntry.state.treatmentProgress = 0;
          peerEntry.state.vx = 0;
          peerEntry.state.vy = 0;
          peerEntry.state.isMoving = false;
        }
        broadcast(peerRoom, {
          type: 'player_rescue_state',
          playerId: peerEntry.state.id,
          hp5: peerEntry.state.hp5,
          maxHp5: peerEntry.state.maxHp5,
          isDowned: peerEntry.state.isDowned,
          downedAt: peerEntry.state.downedAt,
          carrierIds: peerEntry.state.carrierIds,
        });
        if (peerEntry.state.vitals) {
          broadcast(peerRoom, {
            type: 'player_vitals',
            playerId: peerEntry.state.id,
            vitals: peerEntry.state.vitals,
          });
        }
      }

      // Forward airlock changes between linked ships
      if (room.hazards.boarding.airlockOpen !== prevAirlockOpen) {
        peerRoom.hazards.boarding.airlockOpen = room.hazards.boarding.airlockOpen;
        peerRoom.hazards = { ...peerRoom.hazards, boarding: { ...peerRoom.hazards.boarding } };
        broadcast(peerRoom, { type: 'hazard_state', hazards: peerRoom.hazards });
      }

      // Keep both mirrors fresh with authoritative crew & live projectiles
      syncMirrorFromPeerToRoom(room, peerRoom);
      syncMirrorFromPeerToRoom(peerRoom, room);

      // If this side forced the other player's ship to surrender, end peer's boarding encounter cleanly too
      const peerBoarding = peerRoom.hazards.boarding;
      if (!prevEnemySurrendered && room.hazards.boarding.enemyShip.surrendered && peerBoarding) {
        const defeatSummary = `Tàu của bạn đã thất thủ trước ${room.galaxyShipName}! Toàn đội đã rút về khoang an toàn.`;
        peerBoarding.active = false;
        peerBoarding.airlockOpen = false;
        peerBoarding.phase = 'retreated';
        peerBoarding.lastSummary = defeatSummary;
        for (const pe of peerRoom.players.values()) {
          pe.state.carryingEnemyId = null;
          if (pe.state.shipId === 'enemy' || isStrandedOnBridge(pe.state.x, pe.state.y)) {
            pe.state.shipId = 'k8';
            pe.state.x = SHIP_AIRLOCK.portalX;
            pe.state.y = SHIP_AIRLOCK.portalY;
            pe.state.vx = 0;
            pe.state.vy = 0;
            pe.state.isMoving = false;
            pe.state.roomId = getRoomAtPoint(pe.state.x, pe.state.y);
          }
          broadcast(peerRoom, {
            type: 'player_rescue_state',
            playerId: pe.state.id,
            shipId: pe.state.shipId,
            carryingEnemyId: null,
            x: pe.state.x,
            y: pe.state.y,
            roomId: pe.state.roomId,
          });
        }
        peerRoom.linkedBattleRoomCode = null;
        room.linkedBattleRoomCode = null;
        peerRoom.hazards = { ...peerRoom.hazards, boarding: { ...peerBoarding } };
        broadcast(peerRoom, {
          type: 'hazard_state',
          hazards: peerRoom.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'boarding_retreated',
            message: defeatSummary,
            timestamp: now,
          },
        });
      }
    }
    for (const mp of bTick.movedPlayers) {
      batchedMoves.push({
        playerId: mp.id,
        x: mp.x,
        y: mp.y,
        vx: mp.vx,
        vy: mp.vy,
        facing: mp.facing,
        isMoving: mp.isMoving,
        roomId: mp.roomId,
      });
      if (prevShipIds.get(mp.id) !== (mp.shipId ?? 'k8')) {
        broadcast(room, {
          type: 'player_rescue_state',
          playerId: mp.id,
          shipId: mp.shipId,
          x: mp.x,
          y: mp.y,
          roomId: mp.roomId,
        });
      }
    }
    for (const dp of bTick.damagedPlayers) {
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: dp.id,
        hp5: dp.hp5,
        maxHp5: dp.maxHp5,
        isDowned: dp.isDowned,
        downedAt: dp.downedAt,
        carrierIds: dp.carrierIds,
      });
      if (dp.vitals) {
        broadcast(room, {
          type: 'player_vitals',
          playerId: dp.id,
          vitals: dp.vitals,
        });
      }
    }
    for (const pb of bTick.prisonerBotUpdates ?? []) {
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: pb.id,
        carryingEnemyId: pb.carryingEnemyId ?? null,
        rankPoints: pb.rankPoints,
      });
    }
    if ((bTick.bonusCredits ?? 0) > 0 || (bTick.bonusMorale ?? 0) > 0) {
      for (const e of room.players.values()) {
        if (e.state.isDead) continue;
        if (!e.state.isBot && (bTick.bonusCredits ?? 0) > 0) {
          e.state.credits = (e.state.credits ?? INITIAL_CREDITS) + (bTick.bonusCredits ?? 0);
          send(e.client?.ws, {
            type: 'player_rescue_state',
            playerId: e.state.id,
            credits: e.state.credits,
          });
        }
        if ((bTick.bonusMorale ?? 0) > 0 && e.state.vitals) {
          e.state.vitals.morale = Math.min(100, (e.state.vitals.morale ?? 80) + (bTick.bonusMorale ?? 0));
          broadcast(room, {
            type: 'player_vitals',
            playerId: e.state.id,
            vitals: e.state.vitals,
          });
        }
      }
    }
    if (bTick.retreatCompleted) {
      const ret = bTick.retreatCompleted;
      const wasBoss = Boolean(room.hazards.boarding.isBossBattle);
      const wasWorldBoss = Boolean(room.hazards.boarding.enemyShip?.name.includes('SIÊU CHIẾN HẠM VŨ TRỤ'));
      room.galaxyKills += room.hazards.boarding.enemiesDownedCount ?? 0;
      if (ret.victory) {
        room.galaxyWins += 1;
        room.hazards.resources.crystals = Math.min(99, room.hazards.resources.crystals + (wasWorldBoss ? 4 : wasBoss ? 2 : 1));
        room.hazards.resources.engineOil = Math.min(99, room.hazards.resources.engineOil + (wasWorldBoss ? 4 : 1));
        room.hazards.resources.spareParts = Math.min(99, (room.hazards.resources.spareParts ?? 0) + (wasWorldBoss ? 3 : 1));
        const bonusCred = wasWorldBoss ? 200 : wasBoss ? 90 : 35;
        for (const e of room.players.values()) {
          if (!e.state.isBot) {
            e.state.credits = (e.state.credits ?? INITIAL_CREDITS) + bonusCred;
            send(e.client?.ws, { type: 'player_rescue_state', playerId: e.state.id, credits: e.state.credits });
          }
        }
        if (wasWorldBoss) {
          galaxyWorldEvent = {
            kind: 'none',
            title: '',
            description: '',
            startedAt: 0,
            endsAt: 0,
            nextEventAt: now + GALAXY_WORLD_BOSS_INTERVAL_MS,
            bossNodeId: null,
          };
          pushGalaxyChat({
            shipCode: 'SYS',
            shipName: 'HỆ THỐNG 000',
            senderName: 'VINH DANH',
            colorHex: '#fbbf24',
            allianceName: room.galaxyAllianceName,
            text: `🏆 Tàu ${room.galaxyShipName} đã HẠ GỤC Siêu Chiến Hạm Vũ Trụ! (+200🪙, +4 Tinh thể, +4 Dầu máy!)`,
            timestamp: now,
            isSystem: true,
          });
        }
        broadcastGalaxyStates(now);
      }
      room.hazards = {
        ...room.hazards,
        crewScore: room.hazards.crewScore + (ret.victory ? (wasWorldBoss ? 250 : 120) : 25),
        boardingWins: (room.hazards.boardingWins ?? 0) + (ret.victory ? 1 : 0),
        boarding: { ...room.hazards.boarding },
      };
      for (const e of room.players.values()) {
        const p = e.state;
        p.carryingEnemyId = null;
        broadcast(room, {
          type: 'player_rescue_state',
          playerId: p.id,
          shipId: p.shipId,
          boardingRole: p.boardingRole,
          squadRole: p.squadRole,
          carryingEnemyId: null,
          isDowned: p.isDowned,
          carrierIds: p.carrierIds,
          x: p.x,
          y: p.y,
          roomId: p.roomId,
        });
        if (ret.returnedPlayers.some((rp) => rp.id === p.id)) {
          broadcast(room, {
            type: 'player_moved',
            playerId: p.id,
            x: p.x,
            y: p.y,
            vx: 0,
            vy: 0,
            facing: p.facing,
            isMoving: false,
            roomId: p.roomId,
          });
        }
      }
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event: {
          id: crypto.randomUUID(),
          kind: 'boarding_retreated',
          message: room.hazards.boarding?.lastSummary ?? `Đã rút lui về Tàu K-8! Thu ${ret.extractedDowned.length} đồng đội bị thương về Y tế.`,
          timestamp: now,
        },
      });
    } else {
      room.hazards = { ...room.hazards, boarding: { ...room.hazards.boarding } };
      broadcast(room, {
        type: 'hazard_state',
        hazards: room.hazards,
        event:
          bTick.events.length > 0
            ? {
                id: crypto.randomUUID(),
                kind: bTick.downedPlayers.length > 0 ? 'player_downed' : 'boarding_sabotage',
                message: bTick.events[0],
                timestamp: now,
              }
            : undefined,
      });
    }
  } else if (
    !room.hazards.boarding?.active &&
    !room.meeting?.active &&
    !room.matchEnd &&
    room.gameMode !== 'classic' &&
    !room.hazards.outbreak?.active &&
    now >= room.nextSurpriseAmbushAt &&
    Array.from(room.players.values()).some((e) => !e.state.isBot && !e.state.isDead)
  ) {
    // Enemy warship spontaneously ambushes K-8 just like players can board them!
    const playerStates = Array.from(room.players.values()).map((e) => e.state);
    const shipName =
      SURPRISE_AMBUSH_SHIP_NAMES[Math.floor(Math.random() * SURPRISE_AMBUSH_SHIP_NAMES.length)];
    const docked = dockEnemyShip(room.hazards, playerStates, now, shipName, 125, false, true, true);
    room.hazards = { ...room.hazards, counterRaidThreat: 0, boarding: { ...docked.boarding } };
    room.nextSurpriseAmbushAt = now + getNextSurpriseAmbushDelayMs(0, false);
    for (const p of playerStates) {
      broadcast(room, {
        type: 'player_rescue_state',
        playerId: p.id,
        shipId: p.shipId,
        hp5: p.hp5,
        maxHp5: p.maxHp5,
        boardingRole: p.boardingRole,
        squadRole: p.squadRole,
      });
    }
    const targetDesc =
      docked.boarding.objectives?.k8RaidTarget === 'brig'
        ? 'Phòng Giam Cánh Tây'
        : getRoomById(docked.boarding.objectives?.k8RaidTarget as RoomId)?.shortName ?? 'khoang kỹ thuật';
    broadcast(room, {
      type: 'hazard_state',
      hazards: room.hazards,
      event: {
        id: crypto.randomUUID(),
        kind: 'counter_raid',
        message: `🚨 BÁO ĐỘNG ĐỎ! ${shipName} vừa ĐÁNH ÚP bất thình lình, chọc thủng cửa gió và lao vào ${targetDesc}! Đánh trả hoặc tràn ngược sang tàu địch!`,
        timestamp: now,
      },
    });
  }

  // Smart player-like AI reactions: stabilize solar flare / meteor shower / storms, rescue SOS, boost morale & strike campaign bosses!
  if (!room.meeting?.active && !room.matchEnd) {
    const livingBots = Array.from(room.players.values())
      .map((e) => e.state)
      .filter((p) => p.isBot && !p.isDead && !p.isDowned);
    const pickReactorBot = () =>
      livingBots.find((b) => b.boardingRole === 'stay_behind' || b.job === 'comms_officer') ?? livingBots[0] ?? null;

    // 1) Boarding weather (solar_flare / meteor_shower / magnetic_interference)
    if (room.hazards.boarding?.active && room.hazards.boarding.weather) {
      if (room.aiWeatherReactAt === 0) {
        room.aiWeatherReactAt = now + 3500 + Math.floor(Math.random() * 2000);
      } else if (now >= room.aiWeatherReactAt) {
        const actor = pickReactorBot();
        if (actor) {
          const wTitle = room.hazards.boarding.weather.title;
          room.hazards.boarding.weather = null;
          room.hazards.boarding.nextWeatherAt = now + 30000;
          room.aiWeatherReactAt = 0;
          room.hazards = { ...room.hazards, crewScore: room.hazards.crewScore + 35, boarding: { ...room.hazards.boarding } };
          broadcast(room, {
            type: 'hazard_state',
            hazards: room.hazards,
            event: {
              id: crypto.randomUUID(),
              kind: 'weather_incident',
              message: `✅ [AI] ${actor.name} đã bấm ổn định sự cố ${wTitle}!`,
              timestamp: now,
            },
          });
        }
      }
    } else if (room.aiWeatherReactAt !== 0) {
      room.aiWeatherReactAt = 0;
    }

    // 2) Voyage events: magnetic_storm & sos_ship
    const voyage = room.hazards.voyage;
    if (voyage?.activeEvent && !voyage.activeEvent.resolved) {
      if (voyage.activeEvent.kind === 'magnetic_storm') {
        if (room.aiStormReactAt === 0) {
          room.aiStormReactAt = now + 4000 + Math.floor(Math.random() * 2000);
        } else if (now >= room.aiStormReactAt) {
          const actor = pickReactorBot();
          if (actor) {
            voyage.activeEvent = { ...voyage.activeEvent, resolved: true, outcomeText: `${actor.name} đã ổn định sóng liên lạc!` };
            room.aiStormReactAt = 0;
            room.hazards = { ...room.hazards, crewScore: room.hazards.crewScore + 45, voyage: { ...voyage } };
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'voyage_event',
                message: `✅ [AI] ${actor.name} đã ổn định lại Bão từ tại Phòng Liên lạc!`,
                timestamp: now,
              },
            });
          }
        }
      } else if (voyage.activeEvent.kind === 'sos_ship') {
        if (room.aiSosReactAt === 0) {
          room.aiSosReactAt = now + 6500 + Math.floor(Math.random() * 2500);
        } else if (now >= room.aiSosReactAt) {
          const actor = pickReactorBot();
          if (actor) {
            const wanted = Math.max(1, Math.min(3, voyage.activeEvent.survivorCount ?? 1));
            const openSlots = canRescuedCrewJoin(room.players.size, MAX_PLAYERS_PER_ROOM);
            const actualRescued = Math.min(wanted, openSlots);
            for (let i = 0; i < actualRescued; i++) {
              spawnBotInRoom(room, now, true, true);
            }
            voyage.rescuedCount += actualRescued;
            room.hazards.resources.rawOre = Math.min(99, room.hazards.resources.rawOre + 3);
            room.hazards.resources.crystals = Math.min(99, room.hazards.resources.crystals + 2);
            room.hazards.resources.supplyCrates = Math.min(99, room.hazards.resources.supplyCrates + 2);
            voyage.activeEvent = {
              ...voyage.activeEvent,
              resolved: true,
              outcomeText: `${actor.name} đã giải cứu ${actualRescued}/${wanted} người sống sót!`,
            };
            room.aiSosReactAt = 0;
            room.hazards = { ...room.hazards, crewScore: room.hazards.crewScore + 50, voyage: { ...voyage } };
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'voyage_event',
                message: `🆘 [AI] ${actor.name} đã ấn giải cứu tàu SOS (+${actualRescued} người, +3 Quặng, +2 TT)!`,
                timestamp: now,
              },
            });
          }
        }
      }
    } else {
      room.aiStormReactAt = 0;
      room.aiSosReactAt = 0;
    }

    // 3) Low crew morale boost (like a thoughtful player hitting boost_morale)
    if (livingBots.length > 0 && now >= room.aiNextMoraleBoostAt) {
      const avgMorale = livingBots.reduce((acc, b) => acc + (b.vitals?.morale ?? 80), 0) / livingBots.length;
      if (avgMorale < 45) {
        const actor = pickReactorBot();
        if (actor) {
          room.aiNextMoraleBoostAt = now + 28000;
          for (const e of room.players.values()) {
            if (e.state.isDead || !e.state.vitals) continue;
            e.state.vitals.morale = Math.min(100, (e.state.vitals.morale ?? 80) + 18);
            broadcast(room, { type: 'player_vitals', playerId: e.state.id, vitals: e.state.vitals });
          }
          emitSystemChatInRoom(room, `🎵 [AI] ${actor.name} đã phát nhạc động viên tinh thần cả tàu (+18 Tinh thần)!`, now);
        }
      }
    }

    // 4) Campaign Boss auto-strike support
    if (voyage?.campaign.bossActive && livingBots.length > 0 && now >= room.aiNextBossStrikeAt) {
      const actor = livingBots.find((b) => b.boardingRole === 'boarder') ?? livingBots[0];
      if (actor) {
        room.aiNextBossStrikeAt = now + 9000;
        const targetName = voyage.campaign.bossName ?? 'Trùm Khu Vực';
        const dmgRes = damageCampaignBoss(voyage, 18 + (room.galaxyUpgrades.turretLevel - 1) * 5);
        room.hazards = { ...room.hazards, voyage: { ...voyage } };
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: 'voyage_event',
            message: dmgRes.defeated
              ? `🏆 [AI] ${actor.name} đã tung đòn kết liễu ${targetName}!`
              : `🔫 [AI] ${actor.name} nã pháo vào ${targetName}!`,
            timestamp: now,
          },
        });
      }
    }
  }

  if (batchedMoves.length === 1) {
    broadcast(room, { type: 'player_moved', ...batchedMoves[0] });
  } else if (batchedMoves.length > 1) {
    broadcast(room, { type: 'player_moved_batch', moves: batchedMoves });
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
        const ignitedFire = Math.random() < 0.45 ? spawnCabinFire(room.hazards, now) : null;
        broadcast(room, { type: 'repair_state', repairs: room.repairs });
        broadcast(room, {
          type: 'hazard_state',
          hazards: room.hazards,
          event: {
            id: crypto.randomUUID(),
            kind: ignitedFire ? 'fire_started' : spawnedOutbreak ? 'outbreak_started' : 'asteroid_impact',
            message: `${spawnedOutbreak
              ? `Thiên thạch va vào tàu (+${totalAdded} lỗi, nứt ${brCount} chỗ O₂) và phát tán Ổ VIRUS!`
              : `Thiên thạch va vào tàu! +${totalAdded} lỗi & nứt ${brCount} chỗ đang xì O₂ rất nhanh!`}${
                ignitedFire ? ` 🔥 Cháy tại ${getRoomById(ignitedFire.roomId)?.shortName ?? ignitedFire.roomId}!` : ''
              }`,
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
          if (!entry.state.isDowned) {
            entry.state.isDowned = true;
            entry.state.downedAt = now;
            entry.state.carrierIds = [];
            entry.state.treatmentProgress = 0;
            entry.state.vx = 0;
            entry.state.vy = 0;
            entry.state.isMoving = false;
            entry.state.vitals = { ...curV, hp: 0, isSleeping: false };
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: entry.state.id,
              isDowned: true,
              downedAt: now,
              carrierIds: [],
              treatmentProgress: 0,
              x: entry.state.x,
              y: entry.state.y,
              roomId: entry.state.roomId,
            });
            broadcast(room, {
              type: 'player_vitals',
              playerId: entry.state.id,
              vitals: entry.state.vitals,
            });
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'player_downed',
                message: `🆘 ${entry.state.name} đã hết máu! Chờ đồng đội/AI khiêng về Phòng Y tế (1 người khiêng chậm, 2 người nhanh)!`,
                timestamp: now,
              },
            });
            hzChanged = false;
          }
          continue;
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

      // Tick gentle survival drift (hunger, stamina, low O2, starvation, sleep, morale)
      const nearBodySet = new Set<string>();
      for (const b of room.deadBodies) {
        for (const entry of room.players.values()) {
          if (!entry.state.isDead && Math.hypot(entry.state.x - b.x, entry.state.y - b.y) < 280) {
            nearBodySet.add(entry.state.id);
          }
        }
      }
      for (const entry of room.players.values()) {
        if (entry.state.isDead) continue;
        const curV = entry.state.vitals ?? createInitialVitals();
        const dr = tickPlayerVitals(
          curV,
          room.hazards.oxygenLevel,
          entry.state.isMoving,
          1,
          getPersonalBladderDrainMul(entry.state.personalUpgrades)
        );
        const sleptVitals = tickPlayerSleep(
          dr.vitals,
          isSleepRoom(entry.state.roomId),
          1,
          dayTick.clock,
          dayTick.dayRolledOver
        );
        const moraleVitals = tickPlayerMorale(sleptVitals, entry.state.roomId, 1, {
          powerOutage: Boolean(room.hazards.powerOutage),
          dayClock: dayTick.clock,
          nearDeadBody: nearBodySet.has(entry.state.id),
        });
        entry.state.vitals = moraleVitals;
        if (dr.needsRespawn) {
          if (!entry.state.isDowned) {
            entry.state.isDowned = true;
            entry.state.downedAt = now;
            entry.state.carrierIds = [];
            entry.state.treatmentProgress = 0;
            entry.state.vx = 0;
            entry.state.vy = 0;
            entry.state.isMoving = false;
            entry.state.vitals = { ...moraleVitals, hp: 0, isSleeping: false };
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: entry.state.id,
              isDowned: true,
              downedAt: now,
              carrierIds: [],
              treatmentProgress: 0,
              x: entry.state.x,
              y: entry.state.y,
              roomId: entry.state.roomId,
            });
            broadcast(room, {
              type: 'player_vitals',
              playerId: entry.state.id,
              vitals: entry.state.vitals,
            });
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'player_downed',
                message: `🆘 ${entry.state.name} đã hết máu! Chờ đồng đội/AI khiêng về Phòng Y tế (1 người khiêng chậm, 2 người nhanh)!`,
                timestamp: now,
              },
            });
          } else {
            entry.state.vitals = { ...moraleVitals, hp: 0, isSleeping: false };
          }
          continue;
        } else if (
          Math.floor(curV.hp) !== Math.floor(moraleVitals.hp) ||
          Math.floor(curV.hunger) !== Math.floor(moraleVitals.hunger) ||
          Math.floor(curV.stamina) !== Math.floor(moraleVitals.stamina) ||
          Math.floor(curV.morale ?? 85) !== Math.floor(moraleVitals.morale ?? 85) ||
          Boolean(curV.isSleeping) !== Boolean(moraleVitals.isSleeping) ||
          Math.floor((curV.sleepHoursToday ?? 0) * 4) !== Math.floor((moraleVitals.sleepHoursToday ?? 0) * 4) ||
          Math.floor(curV.sleepDebtHours ?? 0) !== Math.floor(moraleVitals.sleepDebtHours ?? 0)
        ) {
          broadcast(room, {
            type: 'player_vitals',
            playerId: entry.state.id,
            vitals: moraleVitals,
          });
        }
      }

      // Tick Voyage random events, campaign progression & autonomous drones
      const voyage = ensureVoyageState(room.hazards, now);
      if (voyage.activeEvent && now >= voyage.activeEvent.expiresAt) {
        voyage.activeEvent = null;
        hzChanged = true;
      } else if (!voyage.activeEvent && now >= voyage.nextEventAt && !room.meeting?.active) {
        const evt = spawnRandomVoyageEvent(voyage, now);
        broadcast(room, {
          type: 'hazard_state',
          hazards: { ...room.hazards, voyage: { ...voyage } },
          event: { id: crypto.randomUUID(), kind: 'voyage_event', message: `${evt.title}: ${evt.description}`, timestamp: now },
        });
        hzChanged = false;
      }
      if (!room.meeting?.active && !room.matchEnd) {
        const prog = advanceCampaignProgress(voyage, 0.55);
        if (prog.bossSpawned) {
          broadcast(room, {
            type: 'hazard_state',
            hazards: { ...room.hazards, voyage: { ...voyage } },
            event: { id: crypto.randomUUID(), kind: 'voyage_event', message: `CẢNH BÁO TRÙM: ${prog.bossSpawned} đang chặn đường tàu K-8!`, timestamp: now },
          });
          hzChanged = false;
        }
        const playerStates = Array.from(room.players.values()).map((e) => e.state);
        const droneTick = tickShipDrones(voyage, room.hazards, room.repairs, now, 1, playerStates);
        if (voyage.drones.length > 0) hzChanged = true;
        const repStations = droneTick.repairedStationIds ?? (droneTick.repairedStationId ? [droneTick.repairedStationId] : []);
        for (const sid of repStations) {
          const repRes = markStationRepaired(room.repairs, sid, 'Drone Sửa chữa', now);
          if (repRes.changed) {
            room.repairs = repRes.round;
            broadcast(room, { type: 'repair_state', repairs: room.repairs, lastFixed: { stationId: sid, playerName: 'Drone' } });
          }
        }
        const weldedIds = droneTick.weldedBreachIds ?? (droneTick.weldedBreachId ? [droneTick.weldedBreachId] : []);
        for (const bid of weldedIds) {
          const targetBreach = (room.hazards.hullBreaches ?? []).find((b) => b.id === bid);
          if (targetBreach) {
            const wb = weldHullBreach(room.hazards, targetBreach.x, targetBreach.y, targetBreach.id, 9999);
            if (wb.ok) room.hazards = { ...wb.state, voyage: { ...voyage } };
          }
        }
        if (droneTick.collectedOre) {
          room.hazards = {
            ...room.hazards,
            resources: { ...room.hazards.resources, rawOre: Math.min(99, room.hazards.resources.rawOre + droneTick.collectedOre) },
            voyage: { ...voyage },
          };
          hzChanged = true;
        }
        if (droneTick.scoutAlert) {
          const p = createMapPing('zombie', droneTick.scoutAlert.roomId, { id: 'drone', name: 'Drone Trinh sát', colorId: 'jade' }, now, crypto.randomUUID());
          room.hazards = { ...room.hazards, pings: [...pruneExpiredPings(room.hazards.pings, now).slice(-4), p], voyage: { ...voyage } };
          broadcast(room, {
            type: 'hazard_state',
            hazards: room.hazards,
            event: { id: crypto.randomUUID(), kind: 'ping_sent', message: droneTick.scoutAlert.label, timestamp: now },
          });
          hzChanged = false;
        }
        const healTicks = droneTick.medicHealTicks ?? (droneTick.medicHealTick ? [droneTick.medicHealTick] : []);
        if (healTicks.length > 0) {
          for (const ht of healTicks) {
            if (ht.playerId) {
              const target = room.players.get(ht.playerId)?.state;
              if (target && !target.isDead && !target.isDowned && (target.shipId ?? 'k8') === 'k8') {
                const curHp = target.vitals?.hp ?? 100;
                const nextHp = Math.min(100, curHp + ht.amount);
                target.vitals = { ...(target.vitals ?? { hp: 100, hunger: 100, stamina: 100, antivirusCharges: 3 }), hp: nextHp };
                if (typeof target.hp5 === 'number') target.hp5 = Math.min(target.maxHp5 ?? MAX_BOARDING_HP, Math.ceil(nextHp / 10));
              }
            } else {
              for (const entry of room.players.values()) {
                const p = entry.state;
                if (p.isDead || p.isDowned || (p.shipId ?? 'k8') !== 'k8') continue;
                const curHp = p.vitals?.hp ?? 100;
                if (curHp < 100) {
                  const nextHp = Math.min(100, curHp + ht.amount);
                  p.vitals = { ...(p.vitals ?? { hp: 100, hunger: 100, stamina: 100, antivirusCharges: 3 }), hp: nextHp };
                  if (typeof p.hp5 === 'number') p.hp5 = Math.min(p.maxHp5 ?? MAX_BOARDING_HP, Math.ceil(nextHp / 10));
                }
              }
            }
          }
          hzChanged = true;
        }

        // Dynamic AI job rebalancing every 6s so bots shift roles to prevent ship shortages/emergencies!
        if (now >= room.nextJobRebalanceAt) {
          room.nextJobRebalanceAt = now + 6000;
          const activeFaultCount = room.repairs.status === 'active' ? room.repairs.tasks.filter((t) => !t.fixed).length : 0;
          const breachCount = room.hazards.hullBreaches?.length ?? 0;
          const injuredCount = playerStates.filter((p) => !p.isDead && !p.isDowned && (p.vitals?.hp ?? 100) < 75).length;
          const downedCount = playerStates.filter((p) => !p.isDead && p.isDowned).length;
          const changes = computeDynamicBotJobReassignments(
            playerStates,
            {
              activeFaultCount,
              breachCount,
              powerLevel: room.hazards.powerLevel ?? 100,
              powerOutage: Boolean(room.hazards.powerOutage),
              oxygenLevel: room.hazards.oxygenLevel,
              injuredCount,
              downedCount,
              cookedMeals: room.hazards.resources.cookedMeals ?? 0,
              rations: room.hazards.resources.rations,
              rawOre: room.hazards.resources.rawOre,
              engineOil: room.hazards.resources.engineOil,
              zombieCount: room.hazards.outbreak?.zombies?.length ?? 0,
              boardingActive: Boolean(room.hazards.boarding?.active),
            },
            room.lastJobSwitchAt,
            now
          );
          for (const ch of changes) {
            const botEntry = room.players.get(ch.botId);
            if (!botEntry) continue;
            botEntry.state.job = ch.newJob;
            const meta = getJobMeta(ch.newJob);
            botEntry.state.currentTask = meta ? `Chuyển nghề: ${meta.shortName}` : botEntry.state.currentTask;
            const brain = room.botBrains.get(ch.botId);
            if (brain) {
              brain.specialty = getBrainSpecialtyForJob(ch.newJob);
            }
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: botEntry.state.id,
              job: ch.newJob,
            });
          }

          // AI mutual-aid credit transfers to broke/hungry humans & fellow AI teammates!
          const aiTransfers = computeAiCreditTransfers(playerStates, room.lastAiTransferAt, now, 2);
          for (const tr of aiTransfers) {
            const fromEntry = room.players.get(tr.fromId);
            const toEntry = room.players.get(tr.toId);
            if (!fromEntry || !toEntry) continue;
            const fromCredits = fromEntry.state.credits ?? INITIAL_CREDITS;
            if (fromCredits < tr.amount) continue;
            fromEntry.state.credits = fromCredits - tr.amount;
            toEntry.state.credits = (toEntry.state.credits ?? INITIAL_CREDITS) + tr.amount;
            room.lastAiTransferAt.set(tr.fromId, now);
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: fromEntry.state.id,
              credits: fromEntry.state.credits,
            });
            broadcast(room, {
              type: 'player_rescue_state',
              playerId: toEntry.state.id,
              credits: toEntry.state.credits,
            });
            broadcast(room, {
              type: 'hazard_state',
              hazards: room.hazards,
              event: {
                id: crypto.randomUUID(),
                kind: 'morale_boosted',
                message: `🤝 AI ${fromEntry.state.name} đã chuyển ${tr.amount}🪙 hỗ trợ ${toEntry.state.name}${tr.reason.startsWith('hungry') ? ' mua đồ ăn' : ''}!`,
                timestamp: now,
              },
            });
          }
        }
      }

      if (hzChanged) {
        broadcast(room, { type: 'hazard_state', hazards: room.hazards });
      }
    }
  }, 1000);

  // Adaptive AI crewmate simulation tick (260ms normal / ~480ms eco mode to prevent lag!)
  const botSweep = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.repairs.status === 'failed' || room.matchEnd) continue;
      const minStepMs = room.settings.perfMode === 'eco' ? 460 : 250;
      if (now - room.lastBotTickAt < minStepMs) continue;
      const dtSec = Math.max(0.05, Math.min(0.45, (now - room.lastBotTickAt) / 1000));
      room.lastBotTickAt = now;

      const { humans, bots } = getRoomCounts(room);
      if (humans === 0) continue;

      if (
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
  }, 260);

  let lastGalaxyBroadcastAt = 0;
  const galaxySweep = setInterval(() => {
    const now = Date.now();
    let anyMoved = false;
    for (const room of rooms.values()) {
      if (!room.inSharedGalaxy || getRoomCounts(room).humans === 0) continue;
      const prevX = room.galaxyX;
      const prevY = room.galaxyY;
      const next = stepGalaxyShipPosition(room.galaxyX, room.galaxyY, room.galaxyTargetX, room.galaxyTargetY, 0.5);
      room.galaxyX = next.x;
      room.galaxyY = next.y;
      if (Math.hypot(next.x - prevX, next.y - prevY) > 0.05) {
        anyMoved = true;
      }
      if (!room.hazards.boarding?.active && room.linkedBattleRoomCode) {
        room.linkedBattleRoomCode = null;
      }
    }
    if (galaxyWorldEvent.kind === 'none' && now >= galaxyWorldEvent.nextEventAt) {
      spawnGalaxyWorldBoss(now);
      anyMoved = true;
    } else if (galaxyWorldEvent.kind === 'world_boss' && now >= galaxyWorldEvent.endsAt) {
      const idx = galaxyEnemies.findIndex((e) => e.isWorldBoss);
      if (idx >= 0) galaxyEnemies.splice(idx, 1);
      galaxyWorldEvent = {
        kind: 'none',
        title: '',
        description: '',
        startedAt: 0,
        endsAt: 0,
        nextEventAt: now + GALAXY_WORLD_BOSS_INTERVAL_MS,
        bossNodeId: null,
      };
      anyMoved = true;
    }
    if (anyMoved || now - lastGalaxyBroadcastAt >= 2000) {
      lastGalaxyBroadcastAt = now;
      broadcastGalaxyStates(now);
    }
  }, 500);

  server.on('close', () => {
    clearInterval(heartbeat);
    clearInterval(repairSweep);
    clearInterval(botSweep);
    clearInterval(galaxySweep);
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
