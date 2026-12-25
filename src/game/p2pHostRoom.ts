import {
  BOT_REFILL_DELAY_MS,
  BOT_TICK_INTERVAL_MS,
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
} from '../shared/crewAi';
import {
  extinguishCabinFire,
  spawnCabinFire,
  tickCabinFires,
  ventRoomToSuppressFire,
} from '../shared/cabinFire';
import {
  getWaveEnemySpec,
  markWaveCleared,
  startWaveDefense,
  stopWaveDefense,
} from '../shared/waveDefense';
import {
  GALAXY_CHAT_MAX_MESSAGES,
  GALAXY_DOCK_RANGE,
  GALAXY_ENEMY_RESPAWN_MS,
  GALAXY_SCAN_DURATION_MS,
  GALAXY_SIZE,
  SHIP_COLOR_PRESETS,
  SHIP_COSMETIC_ICONS,
  buildGalaxySnapshot,
  clampGalaxyCoord,
  createDefaultGalaxyUpgrades,
  createInitialGalaxyEnemies,
  getGalaxyUpgradeCost,
  sanitizeAllianceName,
  sanitizeGalaxyChatText,
  sanitizeShipName,
  stepGalaxyShipPosition,
  type GalaxyChatMessage,
  type GalaxyEnemyNode,
  type GalaxyShipUpgrades,
  type ShipCosmeticIcon,
} from '../shared/openSpace';
import { getMissionById } from '../shared/missions';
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
  SABOTEUR_KNOCKOUT_COOLDOWN_MS,
  advanceShiftGoals,
  computeMvpAwards,
  createEmptyMatchStats,
  createInitialPersonalUpgrades,
  createShiftGoalsForJob,
  getNextInitialCheckupAt,
  getPersonalBladderDrainMul,
  getPersonalUpgradeCost,
  isCheckupDue,
  type ShiftGoalKind,
} from '../shared/features';
import {
  BOARDING_BRIDGE,
  clampToWalkable,
  getRoomAtPoint,
  isBlockedByClosedDoor,
  isPositionClear,
  sanitizeChatText,
  sanitizePlayerName,
} from '../shared/physics';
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
} from '../shared/crewProgress';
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
} from '../shared/shipHazards';
import {
  isSleepRoom,
  tickDayClock,
  tickPlayerSleep,
} from '../shared/dayNight';
import { SPAWN_POINTS, getRoomById } from '../shared/shipLayout';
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
} from '../shared/boarding';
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
} from '../shared/tacticalBoarding';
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
} from '../shared/socialDeduction';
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
} from '../shared/jobs';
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
} from '../shared/rescue';
import {
  CCTV_SABOTAGE_COOLDOWN_MS,
  CCTV_SABOTAGE_DURATION_MS,
  DRONE_META,
  MERCHANT_OFFERS,
  ROUTE_META,
  advanceCampaignProgress,
  assignSubRoles,
  buildShipDrone,
  canRescuedCrewJoin,
  canSabotageCctv,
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
} from '../shared/voyageSystems';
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
  type SubRole,
  type CampaignRouteKind,
  type DroneKind,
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
  'observatory',
  'sleep_bay',
  'robotics_bay',
  'navigation_archive',
  'water_plant',
  'shuttle_bay',
  'career_hall',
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
  private rescuePaths = new Map<string, RescuePathCache>();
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
  private subRoles = new Map<string, SubRole>();
  private survivalSaboteurIds = new Set<string>();
  private disguiseCooldowns = new Map<string, number>();
  private blackoutCooldowns = new Map<string, number>();
  private damageCooldowns = new Map<string, number>();
  private lastJobSwitchAt = new Map<string, number>();
  private lastAiTransferAt = new Map<string, number>();
  private nextJobRebalanceAt = 0;
  private nextSurpriseAmbushAt = 0;
  private lastFlashlightDrainAt = 0;
  private galaxyX = GALAXY_SIZE / 2;
  private galaxyY = GALAXY_SIZE / 2;
  private galaxyTargetX = GALAXY_SIZE / 2;
  private galaxyTargetY = GALAXY_SIZE / 2;
  private galaxyScanUntil = 0;
  private customShipName = '';
  private galaxyAllianceName: string | null = null;
  private galaxyShipIcon: ShipCosmeticIcon = 'rocket';
  private galaxyShipColorHex = '#22d3ee';
  private galaxyUpgrades: GalaxyShipUpgrades = createDefaultGalaxyUpgrades();
  private galaxyWins = 0;
  private galaxyKills = 0;
  private galaxyChatLog: GalaxyChatMessage[] = [];
  private aiWeatherReactAt = 0;
  private aiStormReactAt = 0;
  private aiSosReactAt = 0;
  private aiNextMoraleBoostAt = 0;
  private aiNextBossStrikeAt = 0;
  private galaxyEnemies: GalaxyEnemyNode[] = createInitialGalaxyEnemies(Date.now());
  private lastGalaxyTickAt = 0;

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
    this.nextSurpriseAmbushAt = now + getNextSurpriseAmbushDelayMs(0, true);
    this.galaxyEnemies = createInitialGalaxyEnemies(now);
    this.lastGalaxyTickAt = now;
  }

  private buildGalaxyState(now: number) {
    const hostPlayer = this.players.get(this.hostId);
    const shipName = sanitizeShipName(this.customShipName, hostPlayer?.name);
    return buildGalaxySnapshot({
      selfShipCode: this.code,
      selfX: this.galaxyX,
      selfY: this.galaxyY,
      selfTargetX: this.galaxyTargetX,
      selfTargetY: this.galaxyTargetY,
      scanActiveUntil: this.galaxyScanUntil,
      selfAllianceName: this.galaxyAllianceName,
      selfIcon: this.galaxyShipIcon,
      selfColorHex: this.galaxyShipColorHex,
      selfUpgrades: this.galaxyUpgrades,
      chatMessages: this.galaxyChatLog,
      now,
      allShips: [
        {
          shipCode: this.code,
          shipName,
          captainName: hostPlayer?.name ?? 'Thuyền trưởng',
          captainColorId: hostPlayer?.colorId ?? 'sky',
          shipIcon: this.galaxyShipIcon,
          shipColorHex: this.galaxyShipColorHex,
          allianceName: this.galaxyAllianceName,
          upgrades: this.galaxyUpgrades,
          wins: this.galaxyWins,
          kills: this.galaxyKills,
          x: this.galaxyX,
          y: this.galaxyY,
          targetX: this.galaxyTargetX,
          targetY: this.galaxyTargetY,
          crewCount: this.players.size,
          inBattle: Boolean(this.hazards.boarding?.active),
        },
      ],
      enemies: this.galaxyEnemies,
    });
  }

  private broadcastGalaxyState(now: number): void {
    this.transport.broadcast({ type: 'galaxy_state', galaxy: this.buildGalaxyState(now) });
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

  private isPlayerSaboteur(playerId: string): boolean {
    if (this.gameMode === 'survival') return this.survivalSaboteurIds.has(playerId);
    return (this.roles.get(playerId) ?? 'crew') === 'impostor';
  }

  private ensurePlayerStats(player: PlayerState) {
    if (!player.matchStats) {
      player.matchStats = createEmptyMatchStats(player);
    }
    return player.matchStats;
  }

  private ensurePlayerShiftGoals(player: PlayerState) {
    if (!player.shiftGoals || player.shiftGoals.length === 0) {
      player.shiftGoals = createShiftGoalsForJob(player.job);
    }
    return player.shiftGoals;
  }

  private recordPlayerProgress(
    player: PlayerState,
    kind: ShiftGoalKind,
    now: number,
    statField?: 'repairsDone' | 'missionsDone' | 'breachesWelded' | 'revivesDone' | 'combatWins' | 'survivorsRescued' | 'sabotagesDone',
    creditDelta = 0
  ): void {
    const stats = this.ensurePlayerStats(player);
    if (statField) stats[statField] += 1;
    if (creditDelta > 0) stats.creditsEarned += creditDelta;

    const goals = this.ensurePlayerShiftGoals(player);
    const res = advanceShiftGoals(goals, kind, 1);
    player.shiftGoals = res.goals;

    if (res.newlyCompleted.length > 0) {
      for (const done of res.newlyCompleted) {
        player.credits = (player.credits ?? INITIAL_CREDITS) + done.rewardCredits;
        stats.creditsEarned += done.rewardCredits;
        const cv = player.vitals ?? createInitialVitals();
        player.vitals = {
          ...cv,
          morale: Math.min(100, (cv.morale ?? 80) + done.rewardMorale),
        };
        if (!player.isBot) {
          this.transport.sendTo(player.id, {
            type: 'player_rescue_state',
            playerId: player.id,
            credits: player.credits,
          });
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
              kind: 'shift_completed',
              message: `Hoàn thành ca trực "${done.label}"! (+${done.rewardCredits}🪙 · +${done.rewardMorale} Tinh thần)`,
              timestamp: now,
            },
          });
        }
      }
    }

    if (!player.isBot) {
      this.transport.sendTo(player.id, {
        type: 'player_features',
        playerId: player.id,
        personalUpgrades: player.personalUpgrades,
        shiftGoals: player.shiftGoals,
        disguisedUntil: player.disguisedUntil,
        matchStats: player.matchStats,
      });
    }
  }

  private attachLeaderboard(matchEnd: MatchEndState): MatchEndState {
    const leaderboard = Array.from(this.players.values())
      .map((p) => {
        const s = p.matchStats ?? createEmptyMatchStats(p);
        return { ...s, name: p.name, colorId: p.colorId };
      })
      .sort(
        (a, b) =>
          b.repairsDone + b.breachesWelded + b.missionsDone + b.revivesDone * 2 + b.combatWins -
          (a.repairsDone + a.breachesWelded + a.missionsDone + a.revivesDone * 2 + a.combatWins)
      );
    const mvpAwards = computeMvpAwards(leaderboard);
    return { ...matchEnd, leaderboard, mvpAwards };
  }

  private buildSocialForRecipient(recipientId: string): SocialState {
    const isSab = this.isPlayerSaboteur(recipientId);
    const recipientCooldowns: Record<string, number> = {};
    const disguiseCds: Record<string, number> = {};
    const blackoutCds: Record<string, number> = {};
    const damageCds: Record<string, number> = {};
    if (isSab) {
      const cd = this.killCooldowns.get(recipientId);
      if (typeof cd === 'number') recipientCooldowns[recipientId] = cd;
      const dcd = this.disguiseCooldowns.get(recipientId);
      if (typeof dcd === 'number') disguiseCds[recipientId] = dcd;
      const bcd = this.blackoutCooldowns.get(recipientId);
      if (typeof bcd === 'number') blackoutCds[recipientId] = bcd;
      const scd = this.damageCooldowns.get(recipientId);
      if (typeof scd === 'number') damageCds[recipientId] = scd;
    }
    const now = Date.now();
    const base = buildPublicSocialState(
      {
        deadBodies: this.deadBodies,
        doorLocks: this.doorLocks,
        emergency: this.emergency,
        emergencyCooldownUntil: this.emergencyCooldownUntil,
        meeting: this.meeting,
        lastEjection: this.lastEjection,
        matchEnd: this.matchEnd,
        rosterLocked: false,
        gameMode: this.gameMode,
      },
      this.players.values(),
      this.roles,
      recipientCooldowns
    );
    return {
      ...base,
      survivalSaboteurActive: this.survivalSaboteurIds.size > 0,
      ...(isSab
        ? {
            disguiseCooldowns: disguiseCds,
            blackoutCooldowns: blackoutCds,
            damageCooldowns: damageCds,
          }
        : {}),
    };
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
    const isSurvivalSab = this.gameMode === 'survival' && this.survivalSaboteurIds.has(playerId);
    const specialty = role === 'crew' ? this.specialties.get(playerId) : undefined;
    const subRole = role === 'crew' ? this.subRoles.get(playerId) ?? 'normal' : 'normal';
    this.transport.sendTo(playerId, {
      type: 'role_assigned',
      role,
      subRole,
      isSurvivalSaboteur: isSurvivalSab,
      fellowImpostorIds: this.getFellowImpostorIds(playerId),
      killCooldownUntil: role === 'impostor' || isSurvivalSab ? this.killCooldowns.get(playerId) ?? 0 : 0,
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
    this.subRoles =
      this.gameMode === 'classic'
        ? assignSubRoles(ids, this.roles, Math.random)
        : new Map();
    for (const [id, p] of this.players) {
      p.specialty = this.specialties.get(id);
      p.subRole = this.subRoles.get(id) ?? 'normal';
    }
    this.killCooldowns.clear();
    this.survivalSaboteurIds.clear();
    this.disguiseCooldowns.clear();
    this.blackoutCooldowns.clear();
    this.damageCooldowns.clear();
    for (const [id, role] of this.roles) {
      if (role === 'impostor') {
        this.killCooldowns.set(id, now + INITIAL_KILL_COOLDOWN_SEC * 1000);
      }
    }
    // In Survival mode, keep assignRoles() returning 0 impostors, and optionally designate 1 secret Saboteur
    if (this.gameMode === 'survival' && ids.length >= 2) {
      const candidates = Array.from(this.players.values()).filter((p) => !p.isDead);
      const humanCandidates = candidates.filter((p) => !p.isBot);
      const pool = humanCandidates.length > 0 && Math.random() < 0.72 ? humanCandidates : candidates;
      if (pool.length > 0) {
        const picked = pool[Math.floor(Math.random() * pool.length)];
        this.survivalSaboteurIds.add(picked.id);
        this.killCooldowns.set(picked.id, now + INITIAL_KILL_COOLDOWN_SEC * 1000);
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
    this.matchEnd = this.attachLeaderboard(winner);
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
    this.survivalSaboteurIds.clear();
    this.disguiseCooldowns.clear();
    this.blackoutCooldowns.clear();
    this.damageCooldowns.clear();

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
      player.disguisedUntil = undefined;
      player.matchStats = createEmptyMatchStats(player);
      player.shiftGoals = createShiftGoalsForJob(player.job);
      player.nextCheckupAt = getNextInitialCheckupAt(now);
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

  private spawnBot(now: number, announce: boolean, isRescued = false): PlayerState | null {
    if (this.players.size >= MAX_PLAYERS_PER_ROOM) return null;
    const identity = pickBotIdentity(this.players.values());
    const spawn = isRescued
      ? { x: getRoomById('shuttle_bay')?.waypointX ?? SPAWN_POINTS[0].x, y: getRoomById('shuttle_bay')?.waypointY ?? SPAWN_POINTS[0].y }
      : SPAWN_POINTS[this.pickOpenSpawnIndex()];
    const botId = `bot_${++this.botSeq}_${Math.random().toString(36).slice(2, 6)}`;
    const botJob = pickBalancedBotJob(this.players.values());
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
      linkMode: 'local',
      isBot: true,
      ...(isRescued ? { isRescued: true } : {}),
      isDead: false,
      job: botJob,
      credits: INITIAL_CREDITS,
      vitals: createInitialVitals(),
      inventory: [],
      nextCheckupAt: getNextInitialCheckupAt(now),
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
        getBrainSpecialtyForJob(botJob) ?? pickBalancedSpecialty(this.botSeq)
      )
    );
    this.transport.broadcast({ type: 'player_joined', player: botState });

    if (announce) {
      this.emitPlayerChat(
        botState,
        isRescued
          ? `Cảm ơn cả đội đã cứu tôi từ tàu SOS! Tôi nhận nghề ${botJobMeta?.icon ?? ''} ${botJobMeta?.name ?? botJob}.`
          : pickRandomGreeting(),
        now
      );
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
    const botJob = this.players.get(botId)?.job;
    this.botBrains.set(
      botId,
      createBotBrain(botId, x, y, now, Math.random, immediate, botJob ? getBrainSpecialtyForJob(botJob) : undefined)
    );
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
        isSurvivalSaboteur: this.gameMode === 'survival' && this.survivalSaboteurIds.has(playerId),
        gameMode: this.gameMode,
        settings: this.settings,
        ...(specialty ? { specialty } : {}),
      });
      return true;
    }

    const now = Date.now();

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
      nextCheckupAt: getNextInitialCheckupAt(now),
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
      } else {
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
        this.transport.sendTo(senderId, { type: 'galaxy_state', galaxy: this.buildGalaxyState(now) });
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
        if (player.isDowned && !player.isDead) return;

        const allowBridge = Boolean(this.hazards.boarding?.active && this.hazards.boarding?.airlockOpen);
        const wasStrandedOnBridge = !allowBridge && isStrandedOnBridge(player.x, player.y);
        const fallbackX = wasStrandedOnBridge ? SHIP_AIRLOCK.portalX : player.x;
        const fallbackY = wasStrandedOnBridge ? SHIP_AIRLOCK.portalY + 24 : player.y;
        const clamped = clampToWalkable(Number(msg.x), Number(msg.y), fallbackX, fallbackY, allowBridge);
        // Living players on K-8 cannot pass through locked doors; ghosts & boarders on enemy ship phase right through!
        const closedRooms = getClosedRoomSet(this.doorLocks, now);
        if (!player.isDead && player.shipId !== 'enemy' && isBlockedByClosedDoor(clamped.x, clamped.y, PLAYER_RADIUS, closedRooms)) {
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

        // Drag downed teammate if 1+ carriers are holding them (1 solo slow, 2 duo fast)
        for (const other of this.players.values()) {
          if (!other.isDowned || !other.carrierIds?.includes(senderId)) continue;
          if (other.carrierIds.length >= 1) {
            const carriers = other.carrierIds
              .map((cid) => this.players.get(cid))
              .filter((s): s is PlayerState => Boolean(s && !s.isDead && !s.isDowned));
            const pos = computeCarriedPosition(carriers);
            if (pos) {
              const cPos = clampToWalkable(pos.x, pos.y, other.x, other.y);
              other.x = cPos.x;
              other.y = cPos.y;
              other.roomId = getRoomAtPoint(cPos.x, cPos.y);
              this.transport.broadcast({
                type: 'player_moved',
                playerId: other.id,
                x: cPos.x,
                y: cPos.y,
                vx: 0,
                vy: 0,
                facing: other.facing,
                isMoving: false,
                roomId: other.roomId,
              });
              this.transport.broadcast({
                type: 'player_rescue_state',
                playerId: other.id,
                isDowned: true,
                carrierIds: other.carrierIds,
                x: cPos.x,
                y: cPos.y,
                roomId: other.roomId,
              });
            }
          }
        }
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

        const stationRoomId = REPAIR_STATION_MAP.get(msg.stationId)?.roomId;
        const warCaretaker = isWartimeCaretaker(player, this.hazards);
        const jobCheck = canJobRepair(player.job, stationRoomId);
        if (!jobCheck.ok && !warCaretaker) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: jobCheck.reason ?? 'Không đúng chuyên ngành sửa chữa!' });
          }
          return;
        }
        const repairRes = getShipResources(this.hazards);
        if ((repairRes.spareParts ?? 0) < 1 && !warCaretaker) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'error',
              message: 'Thiếu Linh kiện sửa chữa! Cần Lọc quặng / Xưởng robot / Mở kiện hàng.',
            });
          }
          return;
        }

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
          const curRes = getShipResources(this.hazards);
          this.hazards = {
            ...this.hazards,
            resources: {
              ...curRes,
              spareParts: Math.max(0, (curRes.spareParts ?? 0) - 1),
            },
          };
          this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
          const combo = applyMissionCombo(player, now);
          player.missionCombo = combo.nextCombo;
          player.comboExpiresAt = combo.comboExpiresAt;
          const roomName = getRoomById(REPAIR_STATION_MAP.get(msg.stationId)?.roomId)?.shortName ?? 'trạm';
          player.currentTask = `Vừa sửa ${roomName}`;

          const isEngineer = player.specialty === 'engineer';
          const engBonus = isEngineer ? 20 : 0;
          const jobTimeBonus = getJobRepairBonusSec(player.job);
          if (jobTimeBonus > 0) {
            this.repairs = addBonusTime(this.repairs, jobTimeBonus);
          }
          const repairRoomId = REPAIR_STATION_MAP.get(msg.stationId)?.roomId;
          const repairPay = computeWorkSalary(player.job, repairRoomId, BASE_REPAIR_PAY);
          player.credits = (player.credits ?? INITIAL_CREDITS) + repairPay;
          this.recordPlayerProgress(player, 'repair', now, 'repairsDone', repairPay);
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'player_rescue_state',
              playerId: player.id,
              credits: player.credits,
            });
          }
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

        // Survival mode Saboteur: NON-LETHAL attack! Victim is knocked downed so crew/AI can carry to Medbay!
        if (this.gameMode === 'survival' && this.survivalSaboteurIds.has(senderId)) {
          if (this.meeting?.active || this.matchEnd || killer.isDead || target.isDead || target.isDowned) return;
          if (killer.id === target.id || now < cd) return;
          if (Math.hypot(killer.x - target.x, killer.y - target.y) > 125) return;

          target.isDowned = true;
          target.downedAt = now;
          target.carrierIds = [];
          target.treatmentProgress = 0;
          target.isMoving = false;
          target.vx = 0;
          target.vy = 0;
          const tv = target.vitals ?? createInitialVitals();
          target.vitals = { ...tv, hp: 0, isSleeping: false };
          this.killCooldowns.set(senderId, now + SABOTEUR_KNOCKOUT_COOLDOWN_MS);
          this.recordPlayerProgress(killer, 'combat', now, 'sabotagesDone', 0);

          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: target.id,
            isDowned: true,
            downedAt: now,
            carrierIds: [],
            treatmentProgress: 0,
            x: target.x,
            y: target.y,
            roomId: target.roomId,
          });
          this.transport.broadcast({
            type: 'player_vitals',
            playerId: target.id,
            vitals: target.vitals,
          });
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'player_downed',
              message: `⚠ ${target.name} bị tấn công bất tỉnh! Hãy khiêng về Phòng Y tế để Bác sĩ cấp cứu!`,
              timestamp: now,
            },
          });
          this.broadcastSocialState();
          break;
        }

        if (!canKillTarget(killer, target, this.roles, cd, now, Boolean(this.meeting?.active), Boolean(this.matchEnd))) {
          return;
        }
        target.isDead = true;
        target.isMoving = false;
        target.vx = 0;
        target.vy = 0;
        this.deadBodies.push(createDeadBody(target, now, Math.random().toString(36).slice(2, 6)));
        this.killCooldowns.set(senderId, now + KILL_COOLDOWN_SEC * 1000);
        this.recordPlayerProgress(killer, 'combat', now, 'sabotagesDone', 0);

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
          now,
          this.subRoles.get(senderId)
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

        // Non-chefs cannot self-cook at dining — they must buy food with salary credits at the Canteen!
        if (mission.type === 'cook' && player.job !== 'chef') {
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'error',
              message: 'Bạn không phải Đầu bếp nên không thể tự nấu ăn! Hãy dùng tiền lương mua đồ ăn tại quầy Căng tin [F].',
            });
          }
          return;
        }
        // AI doctors never self-examine/consume ship medkits — medkits are reserved strictly for patients.
        if (mission.type === 'heal' && player.isBot && player.job === 'doctor') {
          return;
        }

        // Strict specialty gating for ALL players (humans and AI bots) on work rooms with a dedicated job
        const jobCheck = canJobDoMission(player.job, mission.roomId);
        if (
          !jobCheck.ok &&
          !canEmergencyOverrideOxygen(player, this.hazards, mission.roomId) &&
          !canEmergencyOverrideDefense(player, this.hazards, mission.roomId, now)
        ) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: jobCheck.reason ?? 'Không đúng chuyên ngành!' });
          }
          return;
        }

        const costCheck = checkMissionResourceCost(this.hazards, mission.type, now);
        if (!costCheck.ok) {
          if (!player.isBot && costCheck.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: costCheck.reason });
          }
          return;
        }

        let hz: ShipHazardState = applyMissionResourceDelta({ ...this.hazards }, mission.type, now);
        const salaryPay = computeWorkSalary(player.job, mission.roomId, BASE_MISSION_PAY);
        player.credits = (player.credits ?? INITIAL_CREDITS) + salaryPay;
        this.recordPlayerProgress(player, 'mission', now, 'missionsDone', salaryPay);
        if (!player.isBot) {
          this.transport.sendTo(player.id, {
            type: 'player_rescue_state',
            playerId: player.id,
            credits: player.credits,
          });
        }
        let repairsChanged = false;
        let eventKind: 'shield_recharged' | 'asteroid_defeated' | 'mission_done' = 'mission_done';
        let eventMessage = `${player.name} hoàn thành: ${mission.shortName} (+${salaryPay}🪙)!`;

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
            eventMessage = `${player.name} (Đầu bếp) nấu xong mẻ đồ ăn (-1 Lương thực → +3 Suất ăn, +${salaryPay}🪙 lương)!`;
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
            eventMessage = `${player.name} nghỉ ngơi tại Phòng khách (+25 thể lực, +20 tinh thần)!`;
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
            eventMessage = `${player.name} mở kiện tiếp tế (+8 đạn, +1 Lương, +1 Y tế, +1 Linh kiện)!`;
            break;
          case 'hydro_harvest':
            hz = { ...hz, crewScore: hz.crewScore + 80, oxygenLevel: Math.min(100, hz.oxygenLevel + 14) };
            eventMessage = `${player.name} thu hoạch rau thủy canh (+2 Lương thực, +14% O₂)!`;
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
              ? `${player.name} (Thợ máy) điều chế quặng → +3 Tinh thể, +3 Dầu, +2 Linh kiện, +6 Đạn!`
              : `${player.name} điều chế quặng → +2 Tinh thể, +2 Dầu, +2 Linh kiện, +6 Đạn!`;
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
            eventMessage = `${player.name} lắp ráp robot tại Xưởng cơ khí (+1 Kiện, +2 Linh kiện, +3 Đạn)!`;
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
          case 'shuttle_prep': {
            const oreExtra = getJobAsteroidOreBonus(player.job);
            const r = hz.resources ?? { rawOre: 0, crystals: 0, engineOil: 0, supplyCrates: 0, rations: 0, medkits: 0 };
            hz = {
              ...hz,
              crewScore: hz.crewScore + 85 + (oreExtra > 0 ? 25 : 0),
              ...(oreExtra > 0 ? { resources: { ...r, rawOre: Math.min(30, r.rawOre + oreExtra) } } : {}),
            };
            eventMessage = `${player.name} hoàn tất chuyến trinh sát con thoi (+${2 + oreExtra} Quặng, +1 TT)!`;
            break;
          }
          case 'assign_career': {
            const v = player.vitals ?? createInitialVitals();
            player.vitals = { ...v, morale: Math.min(100, (v.morale ?? 85) + 12 + getJobMoraleBonus(player.job)) };
            if (!player.isBot) {
              this.transport.sendTo(player.id, { type: 'player_vitals', playerId: player.id, vitals: player.vitals });
            }
            hz = { ...hz, crewScore: hz.crewScore + 60 };
            eventMessage = `${player.name} cập nhật phân công nghề nghiệp (+12 Tinh thần, +60đ)!`;
            break;
          }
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
        const warCaretaker = isWartimeCaretaker(player, this.hazards);
        const o2BreachFix = isOxygenBreachOverride(player, this.hazards);
        const weldCheck = canJobWeldBreach(player.job);
        if (!weldCheck.ok && !warCaretaker && !o2BreachFix) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: weldCheck.reason ?? 'Không đúng chuyên ngành hàn vỏ tàu!' });
          }
          return;
        }
        const weldRes = getShipResources(this.hazards);
        if ((weldRes.spareParts ?? 0) < 1 && !warCaretaker && !o2BreachFix) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'error',
              message: 'Thiếu Linh kiện hàn vỏ tàu! Cần Lọc quặng / Xưởng robot / Mở kiện hàng.',
            });
          }
          return;
        }
        const welded = weldHullBreach(this.hazards, player.x, player.y, msg.breachId);
        if (!welded.ok) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: welded.reason });
          }
          return;
        }
        const postWeldRes = getShipResources(welded.state);
        this.hazards = {
          ...welded.state,
          resources: {
            ...postWeldRes,
            spareParts: Math.max(0, (postWeldRes.spareParts ?? 0) - 1),
          },
        };
        const weldPay =
          player.job === 'mechanic' || player.job === 'electrician'
            ? Math.round(BASE_BREACH_PAY * 1.5)
            : BASE_BREACH_PAY;
        player.credits = (player.credits ?? INITIAL_CREDITS) + weldPay;
        this.recordPlayerProgress(player, 'weld', now, 'breachesWelded', weldPay);
        if (!player.isBot) {
          this.transport.sendTo(player.id, {
            type: 'player_rescue_state',
            playerId: player.id,
            credits: player.credits,
          });
        }
        const rn = getRoomById(welded.welded.roomId)?.shortName ?? welded.welded.roomId;
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'breach_welded',
            message: `${player.name} đã hàn kín vết nứt tại ${rn} (+${weldPay}🪙 lương)!`,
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

      case 'voyage_action': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        const voyage = ensureVoyageState(this.hazards, now);

        if (msg.action === 'stabilize_storm') {
          if (!voyage.activeEvent || voyage.activeEvent.kind !== 'magnetic_storm' || voyage.activeEvent.resolved) return;
          voyage.activeEvent = { ...voyage.activeEvent, resolved: true, outcomeText: `${player.name} đã ổn định sóng liên lạc!` };
          this.hazards = { ...this.hazards, crewScore: this.hazards.crewScore + 45, voyage: { ...voyage } };
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: { id: makeId(), kind: 'voyage_event', message: `${player.name} đã ổn định lại Bão từ tại Liên lạc!`, timestamp: now },
          });
        } else if (msg.action === 'rescue_sos') {
          const ev = voyage.activeEvent;
          if (!ev || ev.kind !== 'sos_ship' || ev.resolved) return;
          const wanted = Math.max(1, Math.min(3, ev.survivorCount ?? 1));
          const openSlots = canRescuedCrewJoin(this.players.size, MAX_PLAYERS_PER_ROOM);
          const actualRescued = Math.min(wanted, openSlots);
          for (let i = 0; i < actualRescued; i++) {
            this.spawnBot(now, true, true);
          }
          voyage.rescuedCount += actualRescued;
          const res = { ...this.hazards.resources };
          res.rawOre = Math.min(99, res.rawOre + 3);
          res.crystals = Math.min(99, res.crystals + 2);
          res.supplyCrates = Math.min(99, res.supplyCrates + 2);
          let outcome = `Đã cứu ${actualRescued}/${wanted} người sống sót · +3 Quặng, +2 TT, +2 Hàng!`;
          if (ev.hasRisk) {
            const infected = maybeSpawnOutbreakNest({ ...this.hazards, resources: res }, now);
            if (infected.spawnedNest) {
              this.hazards = { ...infected.state, resources: res };
              outcome += ' ⚠ Cảnh báo: Có ký sinh trùng lẻn lên tàu!';
            } else {
              this.hazards = { ...this.hazards, resources: res };
            }
          } else {
            this.hazards = { ...this.hazards, resources: res };
          }
          voyage.activeEvent = { ...ev, resolved: true, outcomeText: outcome };
          this.hazards = { ...this.hazards, crewScore: this.hazards.crewScore + 65, voyage: { ...voyage } };
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: { id: makeId(), kind: 'sos_rescued', message: `Tàu SOS: ${outcome}`, timestamp: now },
          });
        } else if (msg.action === 'claim_planet') {
          if (!voyage.campaign.planetStopAvailable) return;
          const sector = getSectorMeta(voyage.campaign.sectorIndex);
          const routeMul = ROUTE_META[voyage.campaign.selectedRoute].oreMul;
          const oreGain = sector.rewardOre * routeMul;
          const cryGain = sector.rewardCrystals;
          const res = { ...this.hazards.resources };
          res.rawOre = Math.min(99, res.rawOre + oreGain);
          res.crystals = Math.min(99, res.crystals + cryGain);
          res.rations = Math.min(99, res.rations + 2);
          voyage.campaign.planetStopAvailable = false;
          voyage.campaign.planetClaimedCount += 1;
          this.hazards = { ...this.hazards, resources: res, crewScore: this.hazards.crewScore + 80, voyage: { ...voyage } };
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: { id: makeId(), kind: 'planet_harvested', message: `Đội thám hiểm thu hoạch +${oreGain} Quặng, +${cryGain} Tinh thể, +2 Lương thực!`, timestamp: now },
          });
        } else if (msg.action === 'strike_boss') {
          if (!voyage.campaign.bossActive) return;
          if (this.hazards.ammoCount <= 0) {
            if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Cần ít nhất 1 Đạn để khai hỏa vào Trùm!' });
            return;
          }
          const dmg = 35;
          const hit = damageCampaignBoss(voyage, dmg);
          const nextAmmo = Math.max(0, this.hazards.ammoCount - 1);
          const res = { ...this.hazards.resources };
          if (hit.defeated && hit.clearedSector) {
            res.rawOre = Math.min(99, res.rawOre + hit.clearedSector.rewardOre);
            res.crystals = Math.min(99, res.crystals + hit.clearedSector.rewardCrystals);
            res.medkits = Math.min(99, res.medkits + 2);
          }
          this.hazards = {
            ...this.hazards,
            ammoCount: nextAmmo,
            resources: res,
            crewScore: this.hazards.crewScore + (hit.defeated ? 150 : 25),
            voyage: { ...voyage },
          };
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: hit.defeated ? 'boss_defeated' : 'boss_hit',
              message: hit.defeated
                ? `HẠ GỤC ${hit.clearedSector?.bossName}! Chuyển sang chương: ${hit.nextSector?.name}!`
                : `${player.name} bắn trúng ${voyage.campaign.bossName} (-${dmg} HP · còn ${voyage.campaign.bossHp}/${voyage.campaign.bossMaxHp})`,
              timestamp: now,
            },
          });
        } else if (msg.action === 'boost_morale') {
          const curV = player.vitals ?? createInitialVitals();
          const boost = player.roomId === 'lounge' || player.roomId === 'zen_oxygen' ? 18 : 12;
          const nextMorale = Math.min(100, getMoraleValue(curV) + boost);
          player.vitals = { ...curV, morale: nextMorale, stamina: Math.min(100, curV.stamina + 10) };
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'player_vitals', playerId: player.id, vitals: player.vitals });
          }
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: { ...this.hazards, crewScore: this.hazards.crewScore + 10 },
            event: { id: makeId(), kind: 'morale_boosted', message: `${player.name} hồi phục Tinh thần (+${boost} · ${Math.round(nextMorale)}%)!`, timestamp: now },
          });
        }
        break;
      }

      case 'merchant_trade': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        const voyage = ensureVoyageState(this.hazards, now);
        if (!voyage.activeEvent || voyage.activeEvent.kind !== 'merchant_ship' || voyage.activeEvent.resolved) {
          if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Hiện không có tàu thương nhân nào đang cập bến.' });
          return;
        }
        if ((voyage.merchantTradesLeft ?? 0) <= 0) {
          if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Thương nhân đã hết lượt giao dịch!' });
          return;
        }
        const offer = MERCHANT_OFFERS.find((o) => o.id === msg.offerId);
        if (!offer) return;
        const res = { ...this.hazards.resources };
        if (!hasResourceCost(res, offer.cost)) {
          if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: `Chưa đủ tài nguyên (${offer.costLabel}).` });
          return;
        }
        spendResourceCost(res, offer.cost);
        if (offer.giveResources) {
          for (const [k, v] of Object.entries(offer.giveResources) as [keyof typeof res, number][]) {
            res[k] = Math.min(99, (res[k] ?? 0) + (v ?? 0));
          }
        }
        let nextAmmo = this.hazards.ammoCount;
        if (offer.giveAmmo) nextAmmo = Math.min(99, nextAmmo + offer.giveAmmo);
        if (offer.giveItem) {
          const added = addOrRefillInventoryItem(player.inventory, offer.giveItem, now);
          player.inventory = added.inventory;
          this.emitInventoryToPlayer(player);
        }
        voyage.merchantTradesLeft = Math.max(0, (voyage.merchantTradesLeft ?? 1) - 1);
        if (voyage.merchantTradesLeft === 0) {
          voyage.activeEvent = { ...voyage.activeEvent, resolved: true, outcomeText: 'Đã giao dịch hết hàng!' };
        }
        this.hazards = { ...this.hazards, resources: res, ammoCount: nextAmmo, voyage: { ...voyage } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind: 'merchant_trade', message: `${player.name} đổi ${offer.costLabel} lấy ${offer.label}!`, timestamp: now },
        });
        break;
      }

      case 'select_route': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd) return;
        const route: CampaignRouteKind = msg.route === 'risky_shortcut' ? 'risky_shortcut' : 'safe_detour';
        const voyage = ensureVoyageState(this.hazards, now);
        voyage.campaign.selectedRoute = route;
        voyage.lastObservatoryScanAt = now;
        this.hazards = { ...this.hazards, voyage: { ...voyage } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind: 'voyage_event', message: `${player.name} chọn tuyến: ${ROUTE_META[route].name}!`, timestamp: now },
        });
        break;
      }

      case 'drone_action': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        const kind: DroneKind =
          msg.kind === 'repair' || msg.kind === 'collector' || msg.kind === 'scout' || msg.kind === 'medic'
            ? msg.kind
            : 'repair';
        const voyage = ensureVoyageState(this.hazards, now);
        const res = { ...this.hazards.resources };
        if (msg.action === 'build') {
          const built = buildShipDrone(voyage, res, kind, now);
          if (!built.ok || !built.drone) {
            if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: built.error ?? 'Không thể chế tạo drone.' });
            return;
          }
          this.hazards = { ...this.hazards, resources: res, crewScore: this.hazards.crewScore + 40, voyage: { ...voyage } };
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: { id: makeId(), kind: 'drone_built', message: `${player.name} chế tạo ${built.drone.name} tại Xưởng Robot!`, timestamp: now },
          });
        } else {
          const up = upgradeShipDrone(voyage, res, kind);
          if (!up.ok || !up.drone) {
            if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: up.error ?? 'Không thể nâng cấp drone.' });
            return;
          }
          this.hazards = { ...this.hazards, resources: res, crewScore: this.hazards.crewScore + 35, voyage: { ...voyage } };
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: { id: makeId(), kind: 'drone_upgraded', message: `${player.name} nâng cấp ${DRONE_META[kind].name} lên Cấp ${up.drone.level}!`, timestamp: now },
          });
        }
        break;
      }

      case 'sabotage_cctv': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || this.meeting?.active) return;
        const voyage = ensureVoyageState(this.hazards, now);
        const check = canSabotageCctv(
          this.roles.get(senderId),
          this.subRoles.get(senderId),
          Boolean(this.hazards.powerOutage),
          voyage,
          now
        );
        if (!check.ok) {
          if (!player.isBot && check.reason) this.transport.sendTo(player.id, { type: 'error', message: check.reason });
          return;
        }
        voyage.cctvDisabledUntil = now + CCTV_SABOTAGE_DURATION_MS;
        voyage.cctvSabotageCooldownUntil = now + CCTV_SABOTAGE_COOLDOWN_MS;
        this.hazards = { ...this.hazards, voyage: { ...voyage } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind: 'cctv_sabotaged', message: '⚠ Nguồn Camera an ninh (CCTV) vừa bị cắt đột ngột!', timestamp: now },
        });
        break;
      }

      case 'select_job': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned || this.matchEnd) return;
        if (!isValidJobId(msg.job)) return;
        player.job = msg.job;
        const meta = getJobMeta(msg.job);
        player.currentTask = meta ? `Nghề: ${meta.shortName}` : player.currentTask;
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: player.id,
          job: player.job,
        });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'job_changed',
            message: `${player.name} đã nhận nghề ${meta?.icon ?? ''} ${meta?.name ?? msg.job}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'carry_downed': {
        const player = this.players.get(senderId);
        const target = typeof msg.targetId === 'string' ? this.players.get(msg.targetId) : undefined;
        if (!player || !target || this.matchEnd || this.meeting?.active) return;
        const check = canJoinCarry(player, target, CARRY_RANGE);
        if (!check.ok) {
          if (!player.isBot && check.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: check.reason });
          }
          return;
        }
        for (const other of this.players.values()) {
          if (other.id !== target.id && other.carrierIds?.includes(player.id)) {
            other.carrierIds = other.carrierIds.filter((id) => id !== player.id);
            this.transport.broadcast({
              type: 'player_rescue_state',
              playerId: other.id,
              isDowned: Boolean(other.isDowned),
              carrierIds: other.carrierIds,
            });
          }
        }
        const nextCarriers = [...(target.carrierIds ?? []), player.id].slice(0, REQUIRED_CARRIERS);
        target.carrierIds = nextCarriers;
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: target.id,
          isDowned: true,
          carrierIds: nextCarriers,
        });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'player_carried',
            message:
              nextCarriers.length >= REQUIRED_CARRIERS
                ? `${player.name} cùng đồng đội đang khiêng nhanh ${target.name} (2/2) về Phòng Y tế!`
                : `${player.name} đang khiêng chậm ${target.name} (1/2) — thêm người phụ sẽ đi nhanh hơn!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'drop_downed': {
        const player = this.players.get(senderId);
        if (!player) return;
        for (const other of this.players.values()) {
          if (msg.targetId && other.id !== msg.targetId) continue;
          if (!other.carrierIds?.includes(player.id)) continue;
          other.carrierIds = other.carrierIds.filter((id) => id !== player.id);
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: other.id,
            isDowned: Boolean(other.isDowned),
            carrierIds: other.carrierIds,
          });
        }
        break;
      }

      case 'treat_downed': {
        const player = this.players.get(senderId);
        const target = typeof msg.targetId === 'string' ? this.players.get(msg.targetId) : undefined;
        if (!player || !target || this.matchEnd || this.meeting?.active) return;
        const medRes = getShipResources(this.hazards);
        const check = canTreatDowned(player, target, undefined, true, medRes.medkits);
        if (!check.ok) {
          if (!player.isBot && check.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: check.reason });
          }
          return;
        }
        this.hazards = {
          ...this.hazards,
          resources: {
            ...medRes,
            medkits: Math.max(0, medRes.medkits - 1),
          },
        };
        const reviveHp = getReviveHp(player.job);
        const doctorPay = player.job === 'doctor' ? DOCTOR_REVIVE_PAY : NON_DOCTOR_REVIVE_PAY;
        player.credits = (player.credits ?? INITIAL_CREDITS) + doctorPay;
        this.recordPlayerProgress(player, 'revive', now, 'revivesDone', doctorPay);
        if (!player.isBot) {
          this.transport.sendTo(player.id, {
            type: 'player_rescue_state',
            playerId: player.id,
            credits: player.credits,
          });
        }
        target.isDowned = false;
        target.downedAt = undefined;
        target.carrierIds = [];
        target.treatmentProgress = 0;
        const tv = target.vitals ?? createInitialVitals();
        target.vitals = {
          ...tv,
          hp: reviveHp,
          hunger: Math.max(tv.hunger, 55),
          stamina: Math.max(tv.stamina, 65),
          morale: Math.min(100, (tv.morale ?? 80) + 10),
        };
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: target.id,
          isDowned: false,
          carrierIds: [],
          treatmentProgress: 0,
        });
        this.transport.broadcast({
          type: 'player_vitals',
          playerId: target.id,
          vitals: target.vitals,
        });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'player_revived',
            message: `${player.name} đã chữa trị thành công cho ${target.name} (+${reviveHp} HP, +${doctorPay}🪙 lương)!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'buy_food': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned || this.matchEnd || this.meeting?.active) return;
        if (player.roomId !== 'dining') {
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'error',
              message: 'Hãy vào Phòng nấu ăn (Căng tin) để mua đồ ăn!',
            });
          }
          return;
        }
        if (typeof msg.itemId !== 'string') return;
        const curCredits = player.credits ?? INITIAL_CREDITS;
        const curRes = getShipResources(this.hazards);
        const check = canBuyCanteenItem(curCredits, msg.itemId, curRes);
        if (!check.ok || !check.item) {
          if (!player.isBot && check.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: check.reason });
          }
          return;
        }
        const item = check.item;
        if (item.grantInventoryItem) {
          const curInv = player.inventory ?? [];
          const hasExisting = curInv.some((it) => it.type === item.grantInventoryItem);
          if (!hasExisting && curInv.length >= INVENTORY_MAX_SLOTS) {
            if (!player.isBot) {
              this.transport.sendTo(player.id, {
                type: 'error',
                message: 'Túi đồ đã đầy (6 ô)! Hãy dùng hoặc bỏ bớt vật phẩm.',
              });
            }
            return;
          }
        }
        this.hazards = {
          ...this.hazards,
          resources: {
            ...curRes,
            ...(item.mealCost ? { cookedMeals: Math.max(0, (curRes.cookedMeals ?? 0) - item.mealCost) } : {}),
            ...(item.medkitCost ? { medkits: Math.max(0, curRes.medkits - item.medkitCost) } : {}),
          },
        };
        player.credits = curCredits - item.price;
        let chefTipNote = '';
        if (item.mealCost && item.mealCost > 0) {
          const chefPlayer = Array.from(this.players.values()).find(
            (p) => !p.isDead && p.job === 'chef' && p.id !== player.id
          );
          if (chefPlayer) {
            const tip = Math.floor(item.price * 0.5);
            chefPlayer.credits = (chefPlayer.credits ?? INITIAL_CREDITS) + tip;
            if (!chefPlayer.isBot) {
              this.transport.sendTo(chefPlayer.id, {
                type: 'player_rescue_state',
                playerId: chefPlayer.id,
                credits: chefPlayer.credits,
              });
            }
            chefTipNote = ` · Đầu bếp ${chefPlayer.name} +${tip}🪙`;
          }
        }
        if (item.grantInventoryItem) {
          const added = addOrRefillInventoryItem(player.inventory ?? [], item.grantInventoryItem, now);
          player.inventory = added.inventory;
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'player_rescue_state',
              playerId: player.id,
              credits: player.credits,
            });
            this.emitInventoryToPlayer(player);
          }
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'food_bought',
              message: `${player.name} mua ${item.icon} ${item.name} cất vào túi đồ (-${item.price}🪙${chefTipNote})!`,
              timestamp: now,
            },
          });
          break;
        }
        const cv = player.vitals ?? createInitialVitals();
        const bladderDrop = item.id === 'space_coffee' || item.id === 'zen_tea' || item.id === 'smoothie_boost' ? 5 : 3;
        player.vitals = {
          ...cv,
          hunger: Math.min(100, cv.hunger + item.hunger),
          hp: Math.min(100, cv.hp + item.hp),
          stamina: Math.min(100, cv.stamina + item.stamina),
          morale: Math.min(100, (cv.morale ?? 80) + item.morale),
          bladder: Math.max(0, (cv.bladder ?? 100) - bladderDrop),
          antivirusCharges: Math.min(6, cv.antivirusCharges + (item.antivirusCharges ?? 0)),
        };
        if (!player.isBot) {
          this.transport.sendTo(player.id, {
            type: 'player_rescue_state',
            playerId: player.id,
            credits: player.credits,
          });
          this.transport.sendTo(player.id, {
            type: 'player_vitals',
            playerId: player.id,
            vitals: player.vitals,
          });
        }
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'food_bought',
            message: `${player.name} mua ${item.icon} ${item.name} (-${item.price}🪙${chefTipNote})!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'use_restroom': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned || this.matchEnd || this.meeting?.active) return;
        if (player.roomId !== 'restroom') {
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'error',
              message: 'Hãy vào Phòng Vệ sinh để giải quyết nhu cầu!',
            });
          }
          return;
        }
        const cv = player.vitals ?? createInitialVitals();
        player.vitals = {
          ...cv,
          bladder: 100,
          stamina: Math.min(100, cv.stamina + 10),
          morale: Math.min(100, (cv.morale ?? 80) + 12),
        };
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
              kind: 'restroom_used',
              message: 'Đã đi vệ sinh xong! Thoải mái hẳn (WC 100% · +12 Tinh thần).',
              timestamp: now,
            },
          });
        }
        break;
      }

      case 'buy_personal_upgrade': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd) return;
        const curCredits = player.credits ?? INITIAL_CREDITS;

        if (msg.key === 'medkit') {
          if (curCredits < PORTABLE_MEDKIT_COST) {
            if (!player.isBot) {
              this.transport.sendTo(player.id, { type: 'error', message: `Cần ${PORTABLE_MEDKIT_COST}🪙 để mua Túi y tế cầm tay.` });
            }
            return;
          }
          player.credits = curCredits - PORTABLE_MEDKIT_COST;
          const cv = player.vitals ?? createInitialVitals();
          player.vitals = {
            ...cv,
            hp: Math.min(100, cv.hp + 40),
            stamina: Math.min(100, cv.stamina + 25),
            morale: Math.min(100, (cv.morale ?? 80) + 6),
          };
          this.transport.sendTo(player.id, { type: 'player_rescue_state', playerId: player.id, credits: player.credits });
          this.transport.sendTo(player.id, { type: 'player_vitals', playerId: player.id, vitals: player.vitals });
          this.transport.sendTo(player.id, {
            type: 'hazard_state',
            hazards: this.hazards,
            event: { id: makeId(), kind: 'personal_upgrade', message: 'Đã dùng Túi y tế cầm tay (+40 HP · +25 Thể lực)!', timestamp: now },
          });
          break;
        }

        const key = msg.key;
        if (!(key in PERSONAL_UPGRADE_CATALOG)) return;
        const meta = PERSONAL_UPGRADE_CATALOG[key];
        const upg = { ...createInitialPersonalUpgrades(), ...(player.personalUpgrades ?? {}) };
        if (upg[key] >= meta.maxLv) return;
        const cost = getPersonalUpgradeCost(upg, key);
        if (curCredits < cost) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: `Cần ${cost}🪙 để nâng cấp ${meta.shortName}.` });
          }
          return;
        }
        player.credits = curCredits - cost;
        upg[key] += 1;
        player.personalUpgrades = upg;
        this.transport.sendTo(player.id, { type: 'player_rescue_state', playerId: player.id, credits: player.credits });
        this.transport.broadcast({ type: 'player_features', playerId: player.id, personalUpgrades: upg });
        this.transport.sendTo(player.id, {
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind: 'personal_upgrade', message: `Đã nâng cấp ${meta.icon} ${meta.name} lên Lv.${upg[key]}!`, timestamp: now },
        });
        break;
      }

      case 'ai_command': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd) return;
        const livingBots = Array.from(this.players.values())
          .filter((p) => p.isBot && !p.isDead && !p.isDowned && this.botBrains.has(p.id))
          .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
        const radioBonus = player.personalUpgrades?.radioLv ?? 0;
        const maxAssign = 2 + radioBonus;
        let label = '';

        if (msg.command === 'free') {
          for (const b of livingBots) {
            this.resetBotBrain(b.id, b.x, b.y, now, true);
          }
          label = `${player.name} trả toàn bộ AI về tự do làm việc.`;
        } else if (msg.command === 'follow') {
          livingBots.slice(0, maxAssign).forEach((b, idx) => {
            const brain = this.botBrains.get(b.id);
            if (!brain) return;
            const prefAng = (idx * 2.1) + Math.atan2(b.y - player.y, b.x - player.x);
            const spot = findClearFollowPoint(player.x, player.y, prefAng, 74);
            const route = findShipPath(b.x, b.y, spot.x, spot.y);
            brain.goalKind = 'idle';
            brain.targetId = player.id;
            brain.targetRoomId = player.roomId;
            brain.path = route.length > 0 ? route : [spot];
            brain.pathIndex = 0;
            brain.stuckCount = 0;
            brain.workingUntil = 0;
            brain.nextThinkAt = now + 8000;
            b.currentTask = `Theo sát ${player.name}`;
          });
          label = `${player.name} gọi ${Math.min(maxAssign, livingBots.length)} AI theo sát bảo vệ!`;
        } else if (msg.command === 'guard') {
          const rid = player.roomId ?? 'helm';
          livingBots.slice(0, maxAssign).forEach((b, idx) => {
            const brain = this.botBrains.get(b.id);
            if (!brain) return;
            const spot = findClearFollowPoint(player.x, player.y, idx * 1.85, 84);
            const route = findShipPath(b.x, b.y, spot.x, spot.y);
            brain.goalKind = 'patrol';
            brain.targetId = null;
            brain.targetRoomId = rid;
            brain.path = route.length > 0 ? route : [spot];
            brain.pathIndex = 0;
            brain.stuckCount = 0;
            brain.nextThinkAt = now + 10000;
            b.currentTask = `Canh gác ${getRoomById(rid)?.shortName ?? rid}`;
          });
          label = `${player.name} lệnh AI canh gác ${getRoomById(rid)?.shortName ?? rid}!`;
        } else if (msg.command === 'repair') {
          const broken = this.repairs.tasks.find((t) => !t.fixed);
          if (broken) {
            const st = REPAIR_STATION_MAP.get(broken.stationId);
            for (const b of livingBots.slice(0, 2)) {
              const brain = this.botBrains.get(b.id);
              if (!brain) continue;
              brain.goalKind = 'repair';
              brain.targetId = broken.stationId;
              brain.targetRoomId = broken.roomId;
              if (st) {
                brain.path = [{ x: st.x, y: st.y }];
                brain.pathIndex = 0;
              }
              brain.nextThinkAt = now + 10000;
              b.currentTask = `Đi sửa ${getRoomById(broken.roomId)?.shortName ?? broken.roomId}`;
            }
          }
          label = `${player.name} điều AI ưu tiên sửa lỗi tàu!`;
        } else if (msg.command === 'rescue') {
          const downed = Array.from(this.players.values()).find((p) => !p.isDead && p.isDowned);
          if (downed) {
            for (const b of livingBots.slice(0, 2)) {
              b.currentTask = `Cứu ${downed.name}`;
            }
            label = `${player.name} điều AI khẩn trương cứu ${downed.name}!`;
          } else {
            label = 'Hiện không có đồng đội nào bị gục.';
          }
        }
        this.transport.sendTo(player.id, {
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind: 'ai_command', message: label, timestamp: now },
        });
        break;
      }

      case 'saboteur_blackout': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || !this.isPlayerSaboteur(senderId)) return;
        const readyAt = this.blackoutCooldowns.get(senderId) ?? 0;
        if (now < readyAt) {
          this.transport.sendTo(player.id, { type: 'error', message: `Bật mất điện đang hồi chiêu (${Math.ceil((readyAt - now) / 1000)}s).` });
          return;
        }
        this.blackoutCooldowns.set(senderId, now + BLACKOUT_COOLDOWN_MS);
        const nextPower = Math.max(0, (this.hazards.powerLevel ?? 100) - 40);
        this.hazards = { ...this.hazards, powerLevel: nextPower, powerOutage: nextPower <= 0 };
        this.recordPlayerProgress(player, 'combat', now, 'sabotagesDone', 0);
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'saboteur_blackout',
            message:
              nextPower <= 0
                ? '⚠ BÁO ĐỘNG: Ai đó vừa ngắt nguồn điện toàn tàu!'
                : `⚠ Hệ thống điện bị nhiễu loạn (-40%, còn ${Math.round(nextPower)}%)!`,
            timestamp: now,
          },
        });
        this.broadcastSocialState();
        break;
      }

      case 'saboteur_disguise': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || !this.isPlayerSaboteur(senderId)) return;
        const readyAt = this.disguiseCooldowns.get(senderId) ?? 0;
        if (now < readyAt) {
          this.transport.sendTo(player.id, { type: 'error', message: `Ẩn màu da đang hồi chiêu (${Math.ceil((readyAt - now) / 1000)}s).` });
          return;
        }
        this.disguiseCooldowns.set(senderId, now + DISGUISE_COOLDOWN_MS);
        player.disguisedUntil = now + DISGUISE_DURATION_MS;
        this.transport.broadcast({
          type: 'player_features',
          playerId: player.id,
          disguisedUntil: player.disguisedUntil,
        });
        this.transport.sendTo(player.id, {
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind: 'saboteur_disguise', message: `Đã kích hoạt Ẩn màu da & tên (${Math.round(DISGUISE_DURATION_MS / 1000)}s)!`, timestamp: now },
        });
        this.broadcastSocialState();
        break;
      }

      case 'saboteur_damage': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd || !this.isPlayerSaboteur(senderId)) return;
        const readyAt = this.damageCooldowns.get(senderId) ?? 0;
        if (now < readyAt) {
          this.transport.sendTo(player.id, { type: 'error', message: `Phá hoại tàu đang hồi chiêu (${Math.ceil((readyAt - now) / 1000)}s).` });
          return;
        }
        this.damageCooldowns.set(senderId, now + SABOTEUR_DAMAGE_COOLDOWN_MS);
        const targetRoom = player.roomId ?? 'electrical';
        if ((this.hazards.hullBreaches?.length ?? 0) < 3 && Math.random() < 0.3) {
          this.hazards = spawnHullBreaches(this.hazards, now, 1).state;
        } else {
          const spawned = spawnImpactFaults(this.repairs, now, { count: 1 });
          this.repairs = spawned.round;
          this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
        }
        this.recordPlayerProgress(player, 'combat', now, 'sabotagesDone', 0);
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'saboteur_damage',
            message: `⚠ Hệ thống tàu vừa bị phá hoại gần ${getRoomById(targetRoom)?.shortName ?? 'khoang kỹ thuật'}!`,
            timestamp: now,
          },
        });
        this.broadcastSocialState();
        break;
      }

      case 'planet_collect': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd) return;
        const curRes = getShipResources(this.hazards);
        const loot = msg.loot ?? {};
        const nextRes = {
          ...curRes,
          rawOre: Math.min(99, curRes.rawOre + (loot.rawOre ?? 0)),
          crystals: Math.min(99, curRes.crystals + (loot.crystals ?? 0)),
          engineOil: Math.min(99, curRes.engineOil + (loot.engineOil ?? 0)),
          supplyCrates: Math.min(99, curRes.supplyCrates + (loot.supplyCrates ?? 0)),
          rations: Math.min(99, curRes.rations + (loot.rations ?? 0)),
          medkits: Math.min(99, curRes.medkits + (loot.medkits ?? 0)),
          spareParts: Math.min(99, (curRes.spareParts ?? 0) + (loot.spareParts ?? 0)),
        };
        this.hazards = {
          ...this.hazards,
          resources: nextRes,
          ammoCount: Math.min(99, this.hazards.ammoCount + (msg.ammo ?? 0)),
        };
        if (msg.rescuedName) {
          const bot = this.spawnBot(now, true, true);
          if (bot) {
            bot.name = `${sanitizePlayerName(msg.rescuedName)} (SOS)`;
            if (msg.rescuedColorId) bot.colorId = safeColor(msg.rescuedColorId);
            if (this.gameMode === 'survival' && msg.secretSaboteur && this.survivalSaboteurIds.size === 0) {
              this.survivalSaboteurIds.add(bot.id);
              this.broadcastSocialState();
            }
            this.transport.broadcast({
              type: 'player_updated',
              playerId: bot.id,
              name: bot.name,
              colorId: bot.colorId,
            });
          }
          this.recordPlayerProgress(player, 'planet', now, 'survivorsRescued', 30);
          player.credits = (player.credits ?? INITIAL_CREDITS) + 30;
          this.transport.sendTo(player.id, { type: 'player_rescue_state', playerId: player.id, credits: player.credits });
        } else {
          this.recordPlayerProgress(player, 'planet', now, undefined, 10);
          player.credits = (player.credits ?? INITIAL_CREDITS) + 10;
          this.transport.sendTo(player.id, { type: 'player_rescue_state', playerId: player.id, credits: player.credits });
        }
        this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
        break;
      }

      case 'perform_checkup': {
        const player = this.players.get(senderId);
        const target = typeof msg.targetId === 'string' ? this.players.get(msg.targetId) : undefined;
        if (!player || !target || player.isDead || player.isDowned || target.isDead || this.matchEnd || this.meeting?.active) return;
        if (player.job !== 'doctor') {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Chỉ Bác sĩ mới thực hiện khám định kỳ!' });
          }
          return;
        }
        if (player.id === target.id) return;
        const tv = target.vitals ?? createInitialVitals();
        const isInjured = tv.hp < 100 || getUnitHp5(target) < MAX_BOARDING_HP;
        if (!isInjured && !isCheckupDue(target.nextCheckupAt, now)) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: `${target.name} đang khỏe mạnh và chưa tới lịch khám.` });
          }
          return;
        }
        const dist = Math.hypot(player.x - target.x, player.y - target.y);
        const bothInMedbay = player.roomId === 'medbay' && target.roomId === 'medbay';
        if (dist > CHECKUP_RANGE && !bothInMedbay) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: `Hãy lại gần ${target.name} hoặc cùng ở Phòng y tế để chữa/khám!` });
          }
          return;
        }
        target.nextCheckupAt = now + CHECKUP_INTERVAL_MS;
        const nextHp = Math.min(100, tv.hp + CHECKUP_HEAL_HP);
        target.vitals = {
          ...tv,
          hp: nextHp,
          stamina: Math.min(100, tv.stamina + CHECKUP_HEAL_STAMINA),
          morale: Math.min(100, (tv.morale ?? 80) + CHECKUP_HEAL_MORALE),
        };
        const nextHp5 = Math.max(getUnitHp5(target), Math.min(MAX_BOARDING_HP, Math.ceil(nextHp / 10)));
        target.hp5 = nextHp5;
        target.maxHp5 = MAX_BOARDING_HP;
        player.credits = (player.credits ?? INITIAL_CREDITS) + CHECKUP_DOCTOR_PAY;
        this.recordPlayerProgress(player, 'revive', now, 'revivesDone', CHECKUP_DOCTOR_PAY);
        if (!player.isBot) {
          this.transport.sendTo(player.id, {
            type: 'player_rescue_state',
            playerId: player.id,
            credits: player.credits,
          });
        }
        this.transport.broadcast({
          type: 'player_vitals',
          playerId: target.id,
          vitals: target.vitals,
        });
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: target.id,
          hp5: target.hp5,
          maxHp5: target.maxHp5,
        });
        this.transport.broadcast({
          type: 'player_features',
          playerId: target.id,
          nextCheckupAt: target.nextCheckupAt,
        });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'medical_checkup',
            message: `🩺 BS ${player.name} khám định kỳ cho ${target.name} (+${CHECKUP_HEAL_HP} HP, +${CHECKUP_DOCTOR_PAY}🪙 lương)!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'take_armory_weapon': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned || this.matchEnd || this.meeting?.active) return;
        if (player.roomId !== 'armory') {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Hãy vào Phòng Vũ khí để lấy trang bị!' });
          }
          return;
        }
        const opt = ARMORY_WEAPON_RACK.find((w) => w.type === msg.itemType);
        if (!opt) return;
        const curInv = player.inventory ?? [];
        const hasExisting = curInv.some((it) => it.type === opt.type);
        if (!hasExisting && curInv.length >= INVENTORY_MAX_SLOTS) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Túi đồ đã đầy (6 ô)! Hãy dùng hoặc bỏ bớt vật phẩm.' });
          }
          return;
        }
        const added = addOrRefillInventoryItem(curInv, opt.type, now);
        player.inventory = added.inventory;
        if (!player.isBot) {
          this.emitInventoryToPlayer(player);
        }
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'armory_weapon_taken',
            message: `⚔️ ${player.name} lấy ${opt.name} tại Phòng Vũ khí!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'boarding_result': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd) return;
        const loot = msg.loot ?? {};
        const curRes = getShipResources(this.hazards);
        if (msg.outcome === 'victory') {
          const addScore = Math.max(80, Math.min(400, msg.enemiesDefeated * 25 + msg.alliesSurvived * 10));
          const creditReward = Math.min(120, 45 + msg.enemiesDefeated * 8);
          this.hazards = {
            ...this.hazards,
            crewScore: this.hazards.crewScore + addScore,
            ammoCount: Math.min(99, this.hazards.ammoCount + 8),
            resources: {
              ...curRes,
              rawOre: Math.min(99, curRes.rawOre + Math.max(0, Math.min(6, loot.rawOre ?? 3))),
              crystals: Math.min(99, curRes.crystals + Math.max(0, Math.min(4, loot.crystals ?? 2))),
              engineOil: Math.min(99, curRes.engineOil + Math.max(0, Math.min(4, loot.engineOil ?? 2))),
              supplyCrates: Math.min(99, curRes.supplyCrates + Math.max(0, Math.min(4, loot.supplyCrates ?? 2))),
              spareParts: Math.min(99, (curRes.spareParts ?? 0) + Math.max(0, Math.min(5, loot.spareParts ?? 2))),
            },
          };
          player.credits = (player.credits ?? INITIAL_CREDITS) + creditReward;
          this.recordPlayerProgress(player, 'combat', now, 'combatWins', creditReward);
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'player_rescue_state', playerId: player.id, credits: player.credits });
          }
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'boarding_victory',
              message: `🏆 Thắng trận giáp lá cà! Hạ ${msg.enemiesDefeated} địch · ${msg.alliesSurvived} đồng đội sống sót (+${creditReward}🪙, +chiến lợi phẩm)!`,
              timestamp: now,
            },
          });
        } else {
          const br = spawnHullBreaches(this.hazards, now, 2, 'enemy_ship');
          this.hazards = { ...br.state, impactCount: br.state.impactCount + 1 };
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'boarding_defeat',
              message: `⚠ Đẩy lùi bất thành khi giáp lá cà! Tàu K-8 bị nứt ${br.spawned.length} khoang — hãy vá vỏ tàu ngay!`,
              timestamp: now,
            },
          });
        }
        break;
      }

      case 'toggle_airlock': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned || this.matchEnd || this.meeting?.active) return;
        const boarding = ensureBoardingState(this.hazards);
        if (!isNearAirlock(player.x, player.y) && !(boarding.active && player.roomId === 'helm')) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Hãy lại gần Cửa ra/vào tàu (phía Bắc hành lang Đông) để mở/đóng!' });
          }
          return;
        }
        boarding.airlockOpen = typeof msg.open === 'boolean' ? msg.open : !boarding.airlockOpen;
        if (!boarding.airlockOpen) {
          const rescued = rescueStrandedBridgePlayers(this.players.values());
          for (const rp of rescued) {
            this.transport.broadcast({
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
            this.transport.broadcast({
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
        this.hazards = { ...this.hazards, boarding: { ...boarding } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'airlock_toggled',
            message: boarding.airlockOpen
              ? `🚪 ${player.name} đã MỞ cửa ra/vào tàu!${boarding.active ? ' Cầu đổ bộ đã hạ — có thể sang tàu địch!' : ''}`
              : `🔒 ${player.name} đã ĐÓNG cửa ra/vào tàu.`,
            timestamp: now,
          },
        });
        break;
      }

      case 'dock_enemy_ship': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd) return;
        const docked = dockEnemyShip(
          this.hazards,
          this.players.values(),
          now,
          msg.shipName || 'Chiến hạm Xích Quỷ',
          msg.maxHullHp ?? 100
        );
        this.hazards = { ...this.hazards, boarding: { ...docked.boarding } };
        for (const p of this.players.values()) {
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: p.id,
            job: p.job,
            shipId: p.shipId,
            hp5: p.hp5,
            maxHp5: p.maxHp5,
            boardingRole: p.boardingRole,
          });
          if (p.vitals) {
            this.transport.broadcast({
              type: 'player_vitals',
              playerId: p.id,
              vitals: p.vitals,
            });
          }
        }
        const promotedName = docked.promotedDoctorId ? this.players.get(docked.promotedDoctorId)?.name : null;
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'boarding_docked',
            message: `⚓ Đã áp sát ${docked.boarding.enemyShip?.name ?? 'tàu địch'}! ${docked.stayBehindIds.length} AI ở lại chăm sóc Tàu K-8${promotedName ? ` (🩺 ${promotedName} nhận nhiệm vụ Bác sĩ)` : ''} · ${docked.boarderIds.length} AI sẵn sàng đổ bộ! Vào Phòng Vũ khí lấy súng rồi ra Cửa ra/vào mở [O]!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'cross_airlock': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned || this.matchEnd || this.meeting?.active) return;
        const boarding = ensureBoardingState(this.hazards);
        if (!boarding.active || !boarding.enemyShip) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Chưa có tàu địch nào cập mạn để đổ bộ!' });
          }
          return;
        }
        if (!boarding.airlockOpen) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Cửa ra/vào tàu đang đóng! Nhấn [O] để mở cửa trước.' });
          }
          return;
        }
        if (!isNearAirlock(player.x, player.y)) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Hãy đứng sát Cửa ra/vào tàu để đi sang!' });
          }
          return;
        }
        const targetShip = msg.targetShip ?? ((player.shipId ?? 'k8') === 'k8' ? 'enemy' : 'k8');
        const nextPos = { x: BOARDING_BRIDGE.centerX, y: BOARDING_BRIDGE.landingY };
        player.shipId = targetShip;
        player.x = nextPos.x;
        player.y = nextPos.y;
        player.vx = 0;
        player.vy = 0;
        player.facing = Math.PI / 2;
        player.isMoving = false;
        player.roomId = getRoomAtPoint(nextPos.x, nextPos.y);
        if (targetShip === 'enemy') {
          boarding.phase = 'engaged';
        }
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: player.id,
          shipId: player.shipId,
          hp5: player.hp5,
          maxHp5: player.maxHp5,
          x: player.x,
          y: player.y,
          roomId: player.roomId,
        });
        this.transport.broadcast({
          type: 'player_moved',
          playerId: player.id,
          x: player.x,
          y: player.y,
          vx: 0,
          vy: 0,
          facing: player.facing,
          isMoving: false,
          roomId: player.roomId,
        });
        this.hazards = { ...this.hazards, boarding: { ...boarding } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
        });
        break;
      }

      case 'boarding_attack': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned || this.matchEnd || this.meeting?.active) return;
        const boarding = ensureBoardingState(this.hazards);
        if (firePlayerBoardingAttack(boarding, player, msg.angle, makeId, now, Boolean(this.hazards.enemyIntelActive))) {
          this.hazards = { ...this.hazards, boarding: { ...boarding } };
          this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
        }
        break;
      }

      case 'boarding_sabotage': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned || this.matchEnd || this.meeting?.active) return;
        if ((player.shipId ?? 'k8') !== 'enemy') {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Bạn phải sang tàu địch mới đánh phá được!' });
          }
          return;
        }
        const boarding = ensureBoardingState(this.hazards);
        const res = applySabotageToEnemyRoom(boarding, msg.roomId);
        if (!res.ok) {
          if (!player.isBot && res.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: res.reason });
          }
          return;
        }
        this.hazards = { ...this.hazards, crewScore: this.hazards.crewScore + 40, boarding: { ...boarding } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'boarding_sabotage',
            message: `💥 ${player.name} đánh phá ${res.label} tàu địch (-${res.hullDmg} vỏ tàu)! Kỹ sư địch đang chạy tới sửa!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'boarding_loot': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned || this.matchEnd || this.meeting?.active) return;
        if ((player.shipId ?? 'k8') !== 'enemy') {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Bạn phải sang tàu địch mới cướp đồ được!' });
          }
          return;
        }
        const boarding = ensureBoardingState(this.hazards);
        const res = applyLootFromEnemyRoom(this.hazards, boarding, msg.roomId);
        if (!res.ok) {
          if (!player.isBot && res.reason) {
            this.transport.sendTo(player.id, { type: 'error', message: res.reason });
          }
          return;
        }
        if (res.loot?.credits) {
          player.credits = (player.credits ?? INITIAL_CREDITS) + res.loot.credits;
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: player.id,
            credits: player.credits,
          });
        }
        this.hazards = { ...this.hazards, crewScore: this.hazards.crewScore + 30, boarding: { ...boarding } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'boarding_loot',
            message: `💰 ${player.name} cướp sạch kho ${res.label} trên tàu địch!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'boarding_retreat': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || this.matchEnd) return;
        const boarding = ensureBoardingState(this.hazards);
        if (!boarding.active) return;
        if (!canRetreatFromBoarding(boarding)) {
          this.transport.sendTo(senderId, { type: 'error', message: 'Bên đang bị tấn công không thể rút lui!' });
          return;
        }
        const start = beginBoardingRetreat(boarding, this.players.values(), now);
        if (!start.ok) {
          this.transport.sendTo(senderId, { type: 'error', message: start.reason ?? 'Không thể rút lui lúc này.' });
          return;
        }
        if (start.immediateResult) {
          const ret = start.immediateResult;
          this.hazards = {
            ...this.hazards,
            crewScore: this.hazards.crewScore + (ret.victory ? 120 : 25),
            boardingWins: (this.hazards.boardingWins ?? 0) + (ret.victory ? 1 : 0),
            boarding: { ...boarding },
          };
          for (const p of this.players.values()) {
            p.carryingEnemyId = null;
            this.transport.broadcast({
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
              this.transport.broadcast({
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
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'boarding_retreated',
              message: boarding.lastSummary ?? `Đã rút lui về Tàu K-8! Thu ${ret.extractedDowned.length} đồng đội bị thương về Y tế.`,
              timestamp: now,
            },
          });
        } else {
          this.hazards = {
            ...this.hazards,
            boarding: { ...boarding },
          };
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'boarding_retreated',
              message: `🏳 Bắt đầu rút lui! AI đồng đội đang quay lại khiêng toàn bộ ${start.downedOnEnemyCount > 0 ? `${start.downedOnEnemyCount} đồng đội bị thương và ` : ''}toàn đội (${start.remainingOnEnemyCount} người) về Tàu K-8!`,
              timestamp: now,
            },
          });
        }
        break;
      }

      case 'set_squad_role': {
        const bot = this.players.get(msg.botId);
        if (!bot || !bot.isBot) return;
        const meta = SQUAD_ROLE_META[msg.role];
        if (!meta) return;
        const isCaretaker = msg.role === 'caretaker';
        bot.squadRole = msg.role;
        bot.boardingRole = isCaretaker ? 'stay_behind' : 'boarder';
        let promotedJob: 'mechanic' | undefined;
        if (isCaretaker && (!bot.job || (!REPAIR_SPECIALIST_JOBS.has(bot.job) && bot.job !== 'doctor'))) {
          bot.job = 'mechanic';
          promotedJob = 'mechanic';
          const brain = this.botBrains.get(bot.id);
          if (brain) brain.specialty = 'repair';
        }
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: bot.id,
          boardingRole: bot.boardingRole,
          squadRole: msg.role,
          ...(promotedJob ? { job: promotedJob } : {}),
        });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'squad_role_changed',
            message: promotedJob
              ? `${meta.badge} AI ${bot.name} chuyển chế độ ${meta.label} (nhận việc Thợ sửa chữa)!`
              : `${meta.badge} AI ${bot.name} chuyển vai trò: ${meta.label}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'deploy_tactical': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned) return;
        const boarding = ensureBoardingState(this.hazards);
        if (!boarding.active) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, { type: 'error', message: 'Chỉ dùng mìn/bom khói khi đang giao tranh đổ bộ!' });
          }
          return;
        }
        const invItem = getActiveItemByType(player.inventory, msg.kind);
        if (invItem) {
          const consumed = consumeItemDurability(player.inventory, invItem.id, 1);
          player.inventory = consumed.inventory;
          this.emitInventoryToPlayer(player);
        } else {
          if (msg.kind === 'laser_mine' && this.hazards.ammoCount < 2) {
            if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Cần chế tạo Mìn laser [I] hoặc có ≥ 2 Đạn!' });
            return;
          }
          if (msg.kind === 'smoke_bomb' && this.hazards.resources.engineOil < 1) {
            if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Cần chế tạo Bom khói [I] hoặc có ≥ 1 Dầu động cơ!' });
            return;
          }
          if (msg.kind === 'laser_mine') this.hazards.ammoCount -= 2;
          else this.hazards.resources.engineOil -= 1;
        }
        const dep = createDeployable(msg.kind, player.shipId ?? 'k8', 'ally', player.id, player.x, player.y, now, makeId);
        boarding.deployables = [...(boarding.deployables ?? []), dep];
        this.hazards = { ...this.hazards, boarding: { ...boarding } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'tactical_deployed',
            message:
              msg.kind === 'laser_mine'
                ? `💣 ${player.name} đã đặt Mìn laser chặn đường!`
                : `💨 ${player.name} đã tung Bom khói che tầm nhìn (9s)!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'ship_capture_decision': {
        const player = this.players.get(senderId);
        if (!player) return;
        const boarding = ensureBoardingState(this.hazards);
        if (!boarding.active || !boarding.enemyShip || !boarding.enemyShip.surrendered) return;
        const isBoss = Boolean(boarding.enemyShip.isBoss);
        const shipName = boarding.enemyShip.name;
        if (msg.choice === 'salvage') {
          const rew = applySalvageReward(this.hazards, isBoss);
          player.credits = (player.credits ?? INITIAL_CREDITS) + rew.credits;
          this.transport.broadcast({ type: 'player_rescue_state', playerId: player.id, credits: player.credits });
        } else {
          addEscortShip(this.hazards, shipName, isBoss, now, makeId);
        }
        retreatFromBoarding(boarding, this.players.values(), now);
        if (boarding.lastBattleReport) {
          boarding.lastBattleReport.outcome = msg.choice === 'salvage' ? 'salvaged' : 'captured';
        }
        const rankGain = awardRankPoints(player, isBoss ? 80 : 40);
        bumpCounterRaidThreat(this.hazards, isBoss ? 35 : 22);
        this.hazards = {
          ...this.hazards,
          crewScore: this.hazards.crewScore + (isBoss ? 350 : 180),
          boardingWins: (this.hazards.boardingWins ?? 0) + 1,
          enemyIntelActive: false,
          boarding: { ...boarding },
        };
        this.transport.broadcast({ type: 'player_rescue_state', playerId: player.id, rankPoints: rankGain.points });
        for (const p of this.players.values()) {
          p.carryingEnemyId = null;
          this.transport.broadcast({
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
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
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
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned) return;
        const boarding = ensureBoardingState(this.hazards);
        if (!boarding.active || !boarding.enemyShip) return;
        if (player.carryingEnemyId) {
          const old = boarding.enemyShip.crew.find((e) => e.id === player.carryingEnemyId);
          if (old) old.capturedByPlayerId = null;
          player.carryingEnemyId = null;
          this.transport.broadcast({ type: 'player_rescue_state', playerId: player.id, carryingEnemyId: null });
          this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
          return;
        }
        const target = boarding.enemyShip.crew.find(
          (e) =>
            e.isDowned &&
            !e.inBrig &&
            (!msg.enemyId || e.id === msg.enemyId) &&
            e.shipId === (player.shipId ?? 'k8') &&
            Math.hypot(e.x - player.x, e.y - player.y) <= 135
        );
        if (!target) {
          if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Không có địch bị gục gần bạn để bắt làm tù binh.' });
          return;
        }
        target.capturedByPlayerId = player.id;
        player.carryingEnemyId = target.id;
        this.transport.broadcast({ type: 'player_rescue_state', playerId: player.id, carryingEnemyId: target.id });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'prisoner_captured',
            message: `⛓ ${player.name} đã xốc tù binh ${target.name} — khiêng về Phòng Giam Cánh Tây!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'lock_prisoner_brig': {
        const player = this.players.get(senderId);
        if (!player || !player.carryingEnemyId) return;
        if (!isNearBrigZone(player.x, player.y, player.shipId ?? 'k8')) {
          if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Hãy khiêng tù binh vào Phòng Giam Cánh Tây!' });
          return;
        }
        const boarding = ensureBoardingState(this.hazards);
        const enemy = boarding.enemyShip?.crew.find((e) => e.id === player.carryingEnemyId);
        if (!enemy) return;
        enemy.inBrig = true;
        enemy.capturedByPlayerId = null;
        player.carryingEnemyId = null;
        const pris = addPrisonerToBrig(this.hazards, enemy, boarding.enemyShip?.name ?? 'Tàu địch', now);
        bumpCounterRaidThreat(this.hazards, 30);
        const rankRes = awardRankPoints(player, 28);
        this.transport.broadcast({ type: 'player_rescue_state', playerId: player.id, carryingEnemyId: null, rankPoints: rankRes.points });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: { ...this.hazards },
          event: {
            id: makeId(),
            kind: 'prisoner_captured',
            message: `🔒 Đã nhốt tù binh ${pris.name} vào Phòng Giam Cánh Tây! Có thể chuộc hoặc chiêu hàng!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'ransom_prisoner': {
        const player = this.players.get(senderId);
        if (!player) return;
        const list = this.hazards.prisoners ?? [];
        const idx = list.findIndex((p) => p.id === msg.prisonerId);
        if (idx < 0) return;
        const [pris] = list.splice(idx, 1);
        this.hazards.prisoners = [...list];
        if (msg.choice === 'recruit') {
          if ((player.credits ?? INITIAL_CREDITS) < PRISONER_RECRUIT_COST.credits) {
            if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: `Cần ${PRISONER_RECRUIT_COST.credits}🪙 để chiêu hàng tù binh!` });
            return;
          }
          player.credits = (player.credits ?? INITIAL_CREDITS) - PRISONER_RECRUIT_COST.credits;
          const softCap = getSoftAiCap(this.settings.perfMode);
          const { bots } = this.getCounts();
          let recruitedNote = `${pris.name} đã gia nhập Tàu K-8 làm đồng minh!`;
          if (bots < softCap) {
            const spawned = this.spawnBot(now, true);
            if (spawned) {
              spawned.name = pris.name;
              spawned.colorId = pris.colorId;
              spawned.job = pris.role === 'engineer' ? 'mechanic' : pris.role === 'medic' ? 'doctor' : 'patroller';
              this.transport.broadcast({ type: 'player_updated', playerId: spawned.id, name: spawned.name, colorId: spawned.colorId });
            }
          } else {
            this.hazards.ammoCount = Math.min(99, this.hazards.ammoCount + 6);
            recruitedNote = `${pris.name} đã đầu hàng & bàn giao +6 Đạn (giữ giới hạn AI chống lag)!`;
          }
          const rankRes = awardRankPoints(player, 30);
          this.transport.broadcast({ type: 'player_rescue_state', playerId: player.id, credits: player.credits, rankPoints: rankRes.points });
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: { ...this.hazards },
            event: { id: makeId(), kind: 'prisoner_recruited', message: `🤝 ${recruitedNote}`, timestamp: now },
          });
          break;
        }
        const opt = PRISONER_RANSOM_OPTIONS[msg.choice];
        if (msg.choice === 'credits') {
          player.credits = (player.credits ?? INITIAL_CREDITS) + opt.credits;
        } else if (msg.choice === 'supplies') {
          const r = this.hazards.resources;
          r.rawOre = Math.min(99, r.rawOre + 3);
          r.crystals = Math.min(99, r.crystals + 2);
          r.spareParts = Math.min(99, (r.spareParts ?? 0) + 2);
          r.medkits = Math.min(99, r.medkits + 2);
        } else {
          player.credits = (player.credits ?? INITIAL_CREDITS) + opt.credits;
          this.hazards.enemyIntelActive = true;
        }
        this.transport.broadcast({ type: 'player_rescue_state', playerId: player.id, credits: player.credits });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: { ...this.hazards },
          event: {
            id: makeId(),
            kind: 'prisoner_ransomed',
            message: `💰 Đã xử lý tù binh ${pris.name} (${opt.label})!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'upgrade_armory': {
        const player = this.players.get(senderId);
        if (!player || player.isDead) return;
        if (player.roomId !== 'armory') {
          if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Hãy vào Phòng vũ khí để nâng cấp súng & giáp!' });
          return;
        }
        const cur = player.armoryUpgrades ?? createInitialArmoryUpgrades();
        const cost = getArmoryUpgradeCost(cur, msg.key);
        if (cost.maxed) {
          if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Hạng mục này đã đạt cấp tối đa!' });
          return;
        }
        const credits = player.credits ?? INITIAL_CREDITS;
        if (credits < cost.credits || this.hazards.resources.rawOre < cost.rawOre || this.hazards.resources.crystals < cost.crystals) {
          if (!player.isBot) {
            this.transport.sendTo(player.id, {
              type: 'error',
              message: `Cần ${cost.credits}🪙 · ${cost.rawOre} Quặng · ${cost.crystals} Tinh thể.`,
            });
          }
          return;
        }
        player.credits = credits - cost.credits;
        this.hazards.resources.rawOre -= cost.rawOre;
        this.hazards.resources.crystals -= cost.crystals;
        player.armoryUpgrades = { ...cur, [msg.key]: cost.nextLv };
        const meta = ARMORY_UPGRADE_CATALOG[msg.key];
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: player.id,
          credits: player.credits,
          armoryUpgrades: player.armoryUpgrades,
        });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: { ...this.hazards },
          event: {
            id: makeId(),
            kind: 'armory_upgraded',
            message: `⚡ ${player.name} nâng cấp ${meta.name} lên Lv.${cost.nextLv}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'stabilize_weather': {
        const player = this.players.get(senderId);
        if (!player || player.isDead) return;
        const boarding = ensureBoardingState(this.hazards);
        if (!boarding.weather) return;
        const wTitle = boarding.weather.title;
        boarding.weather = null;
        boarding.nextWeatherAt = now + 30000;
        this.hazards = { ...this.hazards, crewScore: this.hazards.crewScore + 35, boarding: { ...boarding } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'weather_incident',
            message: `✅ ${player.name} đã ổn định sự cố ${wTitle}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'spawn_boss_battle': {
        const docked = dockEnemyShip(this.hazards, this.players.values(), now, 'ĐẠI CHIẾN HẠM HỦY DIỆT (BOSS)', 260, true);
        this.hazards = { ...this.hazards, boarding: { ...docked.boarding } };
        for (const p of this.players.values()) {
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: p.id,
            shipId: p.shipId,
            hp5: p.hp5,
            maxHp5: p.maxHp5,
            boardingRole: p.boardingRole,
            squadRole: p.squadRole,
          });
        }
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'boss_spawned',
            message: '☠ ĐẠI CHIẾN HẠM BOSS đã áp sát! Có cửa thép khóa & tháp pháo tự động bên trong!',
            timestamp: now,
          },
        });
        break;
      }

      case 'galaxy_move': {
        this.galaxyTargetX = clampGalaxyCoord(Number(msg.x));
        this.galaxyTargetY = clampGalaxyCoord(Number(msg.y));
        this.broadcastGalaxyState(now);
        break;
      }

      case 'galaxy_scan': {
        this.galaxyScanUntil = now + GALAXY_SCAN_DURATION_MS;
        this.broadcastGalaxyState(now);
        break;
      }

      case 'set_ship_name': {
        const player = this.players.get(senderId);
        this.customShipName = sanitizeShipName(msg.shipName, player?.name);
        this.broadcastGalaxyState(now);
        break;
      }

      case 'galaxy_chat': {
        const player = this.players.get(senderId);
        const text = sanitizeGalaxyChatText(msg.text);
        if (!player || !text) break;
        this.galaxyChatLog.push({
          id: makeId(),
          shipCode: this.code,
          shipName: sanitizeShipName(this.customShipName, player.name),
          senderName: player.name,
          colorHex: this.galaxyShipColorHex,
          allianceName: this.galaxyAllianceName,
          text,
          timestamp: now,
        });
        if (this.galaxyChatLog.length > GALAXY_CHAT_MAX_MESSAGES) {
          this.galaxyChatLog.splice(0, this.galaxyChatLog.length - GALAXY_CHAT_MAX_MESSAGES);
        }
        this.broadcastGalaxyState(now);
        break;
      }

      case 'galaxy_alliance_action': {
        if (msg.action === 'create') {
          this.galaxyAllianceName = sanitizeAllianceName(msg.name) || `HM-${this.code.slice(0, 3)}`;
          this.broadcastGalaxyState(now);
        } else if (msg.action === 'leave') {
          this.galaxyAllianceName = null;
          this.broadcastGalaxyState(now);
        } else {
          this.transport.sendTo(senderId, {
            type: 'error',
            message: 'Kết nối Vũ trụ chung (000) để lập liên minh với tàu người chơi khác!',
          });
        }
        break;
      }

      case 'galaxy_upgrade_ship': {
        const player = this.players.get(senderId);
        if (!player) break;
        const key = msg.upgradeKind === 'hull' ? 'hullLevel' : msg.upgradeKind === 'turret' ? 'turretLevel' : 'radarLevel';
        const curLevel = this.galaxyUpgrades[key] ?? 1;
        if (curLevel >= 5) {
          this.transport.sendTo(senderId, { type: 'error', message: 'Đã đạt cấp tối đa (Lv.5)!' });
          break;
        }
        const cost = getGalaxyUpgradeCost(curLevel);
        const curCredits = player.credits ?? INITIAL_CREDITS;
        if (
          curCredits < cost.credits ||
          this.hazards.resources.crystals < cost.crystals ||
          (this.hazards.resources.spareParts ?? 0) < cost.spareParts
        ) {
          this.transport.sendTo(senderId, {
            type: 'error',
            message: `Cần ${cost.credits}🪙, ${cost.spareParts} Linh kiện${cost.crystals > 0 ? `, ${cost.crystals} Tinh thể` : ''}!`,
          });
          break;
        }
        player.credits = curCredits - cost.credits;
        this.hazards.resources.crystals = Math.max(0, this.hazards.resources.crystals - cost.crystals);
        this.hazards.resources.spareParts = Math.max(0, (this.hazards.resources.spareParts ?? 0) - cost.spareParts);
        this.galaxyUpgrades[key] = curLevel + 1;
        if (msg.upgradeKind === 'hull') {
          this.hazards.shieldHitsLeft = Math.min(8, this.hazards.shieldHitsLeft + 2);
        }
        this.transport.sendTo(senderId, { type: 'player_rescue_state', playerId: player.id, credits: player.credits });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: { ...this.hazards },
          event: { id: makeId(), kind: 'voyage_event', message: `🔧 Đã nâng cấp tàu lên Lv.${curLevel + 1}!`, timestamp: now },
        });
        this.broadcastGalaxyState(now);
        break;
      }

      case 'galaxy_set_cosmetic': {
        if (msg.icon && SHIP_COSMETIC_ICONS.some((i) => i.id === msg.icon)) this.galaxyShipIcon = msg.icon;
        if (msg.colorHex && SHIP_COLOR_PRESETS.some((c) => c.hex === msg.colorHex)) this.galaxyShipColorHex = msg.colorHex;
        this.broadcastGalaxyState(now);
        break;
      }

      case 'galaxy_trade':
      case 'galaxy_assist_ally':
      case 'galaxy_spawn_world_boss': {
        this.transport.sendTo(senderId, {
          type: 'error',
          message: 'Tính năng này cần kết nối máy chủ Vũ trụ chung (000)!',
        });
        break;
      }

      case 'galaxy_attack': {
        if (this.hazards.boarding?.active) {
          this.transport.sendTo(senderId, { type: 'error', message: 'Tàu đang trong trận đổ bộ!' });
          return;
        }
        if (msg.targetKind !== 'enemy') {
          this.transport.sendTo(senderId, {
            type: 'error',
            message: 'Vào Vũ trụ chung (000) để gặp và đổ bộ tàu người chơi khác!',
          });
          return;
        }
        const enemyNode = this.galaxyEnemies.find((en) => en.id === msg.targetId && (en.respawnAt ?? 0) <= now);
        if (!enemyNode) {
          this.transport.sendTo(senderId, { type: 'error', message: 'Mục tiêu không còn ở tọa độ này.' });
          return;
        }
        const dist = Math.hypot(enemyNode.x - this.galaxyX, enemyNode.y - this.galaxyY);
        if (dist > GALAXY_DOCK_RANGE) {
          const ratio = (dist - GALAXY_DOCK_RANGE * 0.65) / Math.max(1, dist);
          this.galaxyX = clampGalaxyCoord(this.galaxyX + (enemyNode.x - this.galaxyX) * ratio);
          this.galaxyY = clampGalaxyCoord(this.galaxyY + (enemyNode.y - this.galaxyY) * ratio);
        }
        this.galaxyTargetX = this.galaxyX;
        this.galaxyTargetY = this.galaxyY;
        const docked = dockEnemyShip(
          this.hazards,
          this.players.values(),
          now,
          enemyNode.name,
          enemyNode.maxHullHp,
          Boolean(enemyNode.isBoss),
          false,
          false
        );
        enemyNode.respawnAt = now + GALAXY_ENEMY_RESPAWN_MS;
        this.hazards = { ...this.hazards, boarding: { ...docked.boarding } };
        for (const p of this.players.values()) {
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: p.id,
            shipId: p.shipId,
            hp5: p.hp5,
            maxHp5: p.maxHp5,
            boardingRole: p.boardingRole,
            squadRole: p.squadRole,
          });
        }
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: enemyNode.isBoss ? 'boss_spawned' : 'boarding_docked',
            message: `⚔ Đã tiếp cận và khóa cửa với ${enemyNode.name} tại (${Math.round(enemyNode.x)}, ${Math.round(enemyNode.y)})!`,
            timestamp: now,
          },
        });
        this.broadcastGalaxyState(now);
        break;
      }

      case 'set_escort_formation': {
        this.hazards = { ...this.hazards, escortFormation: msg.formation };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'escort_formation',
            message: `🛡 Đội hình Hộ tống chuyển sang: ${ESCORT_FORMATION_META[msg.formation].label}`,
            timestamp: now,
          },
        });
        break;
      }

      case 'upgrade_escort': {
        const player = this.players.get(senderId);
        if (!player) return;
        const fleet = this.hazards.escortFleet ?? [];
        const target = fleet.find((e) => e.id === msg.escortId);
        if (!target) return;
        const cost = getEscortUpgradeCost(target);
        if (!cost) {
          if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: 'Tàu hộ tống đã đạt cấp tối đa (Lv.3)!' });
          return;
        }
        const r = this.hazards.resources;
        if ((player.credits ?? INITIAL_CREDITS) < cost.credits || r.rawOre < cost.rawOre || r.crystals < cost.crystals) {
          if (!player.isBot) this.transport.sendTo(player.id, { type: 'error', message: `Cần ${cost.credits}🪙, ${cost.rawOre} Quặng, ${cost.crystals} TT!` });
          return;
        }
        player.credits = (player.credits ?? INITIAL_CREDITS) - cost.credits;
        r.rawOre -= cost.rawOre;
        r.crystals -= cost.crystals;
        target.level = (target.level ?? 1) + 1;
        target.power = Math.min(3, target.power + 1);
        this.transport.broadcast({ type: 'player_rescue_state', playerId: player.id, credits: player.credits });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: { ...this.hazards, escortFleet: [...fleet] },
          event: { id: makeId(), kind: 'escort_upgraded', message: `⬆ Đã nâng cấp ${target.name} lên Lv.${target.level}!`, timestamp: now },
        });
        break;
      }

      case 'helm_sos_rescued': {
        const player = this.players.get(senderId);
        if (!player) return;
        const r = this.hazards.resources;
        r.rawOre = Math.min(99, r.rawOre + 3);
        r.crystals = Math.min(99, r.crystals + 2);
        r.medkits = Math.min(99, r.medkits + 1);
        player.credits = (player.credits ?? INITIAL_CREDITS) + 75;
        const voyage = ensureVoyageState(this.hazards, now);
        voyage.rescuedCount = (voyage.rescuedCount ?? 0) + 1;
        const rankRes = awardRankPoints(player, 35);
        this.transport.broadcast({ type: 'player_rescue_state', playerId: player.id, credits: player.credits, rankPoints: rankRes.points });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: { ...this.hazards, crewScore: this.hazards.crewScore + 120, voyage: { ...voyage } },
          event: { id: makeId(), kind: 'sos_rescued', message: `🆘 Giải cứu thành công ${msg.shipName ?? 'tàu bị nạn'}! +75🪙 · +3 Quặng · +2 TT · +35 XP cấp bậc!`, timestamp: now },
        });
        break;
      }

      case 'trigger_counter_raid': {
        if (this.hazards.boarding?.active) {
          this.transport.sendTo(senderId, { type: 'error', message: 'Đang có giao tranh đổ bộ!' });
          return;
        }
        const name = COUNTER_RAID_NAMES[Math.floor(Math.random() * COUNTER_RAID_NAMES.length)];
        const docked = dockEnemyShip(this.hazards, this.players.values(), now, name, 130, false, true);
        this.hazards = { ...this.hazards, counterRaidThreat: 0, boarding: { ...docked.boarding } };
        for (const p of this.players.values()) {
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: p.id,
            shipId: p.shipId,
            hp5: p.hp5,
            maxHp5: p.maxHp5,
            boardingRole: p.boardingRole,
            squadRole: p.squadRole,
          });
        }
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind: 'counter_raid', message: `🚨 ${name} đang đột kích Tàu K-8 để giải cứu tù binh! Mau thủ Phòng Giam Cánh Tây!`, timestamp: now },
        });
        break;
      }

      case 'set_perf_mode': {
        const nextMode: 'normal' | 'eco' = msg.perfMode === 'eco' ? 'eco' : 'normal';
        const targetCrew =
          nextMode === 'eco'
            ? this.gameMode === 'zombie'
              ? ECO_TARGET_CREW_ZOMBIE
              : ECO_TARGET_CREW_CLASSIC
            : getTargetCrewCount(this.gameMode);
        this.settings = { ...this.settings, perfMode: nextMode, targetCrewCount: targetCrew };
        if (nextMode === 'eco') {
          const botIds = Array.from(this.players.values())
            .filter((p) => p.isBot && !p.isDead && !p.isDowned)
            .map((p) => p.id);
          const { humans } = this.getCounts();
          const maxBots = Math.max(2, targetCrew - humans);
          let toRemove = botIds.length - maxBots;
          for (const id of botIds) {
            if (toRemove <= 0) break;
            if (this.players.delete(id)) {
              this.botBrains.delete(id);
              this.roles.delete(id);
              this.transport.broadcast({ type: 'player_left', playerId: id });
              toRemove--;
            }
          }
        }
        this.hazards = { ...this.hazards, settings: { ...this.settings } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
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
        const boarding = ensureBoardingState(this.hazards);
        if (!boarding.active) return;
        const valid = new Set(['auto', 'rally_bridge', 'all_out', 'retreat_k8']);
        const tactic = valid.has(msg.tactic) ? msg.tactic : 'auto';
        boarding.tactic = tactic;
        if (tactic === 'retreat_k8') boarding.airlockOpen = true;
        this.hazards = { ...this.hazards, boarding: { ...boarding } };
        const label =
          tactic === 'rally_bridge'
            ? 'Tập hợp tại cầu đổ bộ'
            : tactic === 'all_out'
            ? 'Tổng tấn công tàu địch'
            : tactic === 'retreat_k8'
            ? 'Rút toàn bộ quân về Tàu K-8'
            : 'Tự động chiến đấu';
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'boarding_tactic',
            message: `🎯 Lệnh đội hình: ${label}!`,
            timestamp: now,
          },
        });
        break;
      }

      case 'extinguish_fire': {
        const player = this.players.get(senderId);
        if (!player || player.isDead || player.isDowned) return;
        const removed = extinguishCabinFire(this.hazards, {
          fireId: msg.fireId,
          roomId: msg.roomId ?? player.roomId ?? undefined,
          playerX: player.x,
          playerY: player.y,
          maxRange: 260,
        });
        if (!removed) {
          this.transport.sendTo(senderId, { type: 'error', message: 'Không có đám cháy nào đủ gần để dập.' });
          return;
        }
        player.credits = (player.credits ?? INITIAL_CREDITS) + 35;
        this.hazards = { ...this.hazards, crewScore: this.hazards.crewScore + 45, fires: [...(this.hazards.fires ?? [])] };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'fire_extinguished',
            message: `🧯 ${player.name} đã dập tắt đám cháy ở ${getRoomById(removed.roomId)?.shortName ?? removed.roomId}! (+35đ)`,
            timestamp: now,
          },
        });
        break;
      }

      case 'vent_room_fire': {
        const player = this.players.get(senderId);
        if (!player || player.isDead) return;
        const res = ventRoomToSuppressFire(this.hazards, msg.roomId);
        if (!res.ok) {
          this.transport.sendTo(senderId, { type: 'error', message: res.reason ?? 'Không thể xả khí dập lửa.' });
          return;
        }
        player.credits = (player.credits ?? INITIAL_CREDITS) + 25;
        this.hazards = { ...this.hazards, fires: [...(this.hazards.fires ?? [])] };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'fire_vented',
            message: `💨 ${player.name} đã xả khí dập lửa tại ${getRoomById(msg.roomId)?.shortName ?? msg.roomId}! (-${res.oxygenCost}% O₂)`,
            timestamp: now,
          },
        });
        break;
      }

      case 'start_wave_defense': {
        const wd = startWaveDefense(this.hazards, now);
        this.hazards = { ...this.hazards, waveDefense: { ...wd } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'wave_defense',
            message: '🛡️ Chế độ Thủ thành theo đợt đã kích hoạt! Chuẩn bị đón Đợt 1 sau 5 giây!',
            timestamp: now,
          },
        });
        break;
      }

      case 'stop_wave_defense': {
        stopWaveDefense(this.hazards);
        this.hazards = { ...this.hazards, waveDefense: this.hazards.waveDefense ? { ...this.hazards.waveDefense } : undefined };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'wave_defense',
            message: '⏹️ Đã tạm dừng chế độ Thủ thành theo đợt.',
            timestamp: now,
          },
        });
        break;
      }

      case 'set_cosmetic_loadout': {
        const player = this.players.get(senderId);
        if (!player) return;
        const allowedPets = new Set(['none', 'drone_orb', 'star_cat', 'nebula_jelly', 'mini_rocket']);
        const allowedTrails = new Set(['none', 'spark', 'frost', 'aurora']);
        const allowedSkins = new Set(['standard', 'gold', 'neon', 'starlight']);
        if (msg.petId && allowedPets.has(msg.petId)) {
          player.petId = msg.petId as typeof player.petId;
        }
        if (msg.trailId && allowedTrails.has(msg.trailId)) {
          player.trailId = msg.trailId as typeof player.trailId;
        }
        if (msg.suitSkinId && allowedSkins.has(msg.suitSkinId)) {
          player.suitSkinId = msg.suitSkinId as typeof player.suitSkinId;
        }
        this.transport.broadcast({
          type: 'player_updated',
          playerId: player.id,
          name: player.name,
          colorId: player.colorId,
          petId: player.petId,
          trailId: player.trailId,
          suitSkinId: player.suitSkinId,
        });
        break;
      }

      case 'transfer_credits': {
        const sender = this.players.get(senderId);
        const target = this.players.get(msg.targetId);
        if (!sender || !target || sender.id === target.id) {
          this.transport.sendTo(senderId, { type: 'error', message: 'Không tìm thấy người nhận hợp lệ.' });
          return;
        }
        if (sender.isDead || target.isDead) {
          this.transport.sendTo(senderId, { type: 'error', message: 'Chỉ có thể chuyển khoản cho thành viên còn sống.' });
          return;
        }
        const amount = Math.floor(Number(msg.amount));
        if (!Number.isFinite(amount) || amount < MIN_TRANSFER_AMOUNT || amount > MAX_TRANSFER_AMOUNT) {
          this.transport.sendTo(senderId, {
            type: 'error',
            message: `Số tiền chuyển phải từ ${MIN_TRANSFER_AMOUNT} đến ${MAX_TRANSFER_AMOUNT}🪙.`,
          });
          return;
        }
        const senderCredits = sender.credits ?? INITIAL_CREDITS;
        if (senderCredits < amount) {
          this.transport.sendTo(senderId, {
            type: 'error',
            message: `Không đủ tiền để chuyển (hiện có ${senderCredits}🪙).`,
          });
          return;
        }
        sender.credits = senderCredits - amount;
        target.credits = (target.credits ?? INITIAL_CREDITS) + amount;
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: sender.id,
          credits: sender.credits,
        });
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: target.id,
          credits: target.credits,
        });
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'morale_boosted',
            message: `💸 ${sender.name} đã chuyển ${amount}🪙 cho ${target.name}!`,
            timestamp: now,
          },
        });
        break;
      }
    }
  }

  private tickBots(now: number): void {
    const minStepMs = this.settings.perfMode === 'eco' ? 460 : 210;
    if (now - this.lastBotTickAt < minStepMs) return;
    const dtSec = Math.max(0.05, Math.min(0.45, (now - this.lastBotTickAt) / 1000));
    this.lastBotTickAt = now;
    if (this.repairs.status === 'failed' || this.matchEnd) return;

    const { humans, bots } = this.getCounts();
    if (humans === 0) return;

    if (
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

    // --- Smart AI rescue & BFS-guided solo/duo carrying across all modes ---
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
    if (!this.meeting?.active && !this.matchEnd) {
      const downedPlayers = Array.from(this.players.values())
        .filter((p) => !p.isDead && p.isDowned && (p.shipId ?? 'k8') === 'k8')
        .sort((a, b) => (a.isBot ? 1 : 0) - (b.isBot ? 1 : 0));
      const activeDownedIds = new Set(downedPlayers.map((p) => p.id));
      for (const bid of this.rescuePaths.keys()) {
        const b = this.players.get(bid);
        if (!b || b.isDead || b.isDowned) this.rescuePaths.delete(bid);
      }

      const moveRescueBot = (bot: PlayerState, goalX: number, goalY: number, speed: number) => {
        const allowBridge = Boolean(this.hazards.boarding?.airlockOpen);
        if (stepRescueBotMove(this.rescuePaths, bot, goalX, goalY, speed, dtSec, now, allowBridge)) {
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

      if (activeDownedIds.size === 0 && this.rescuePaths.size > 0) {
        this.rescuePaths.clear();
      }

      const o2Emergency = isOxygenEmergency(this.hazards);
      const o2Critical = isOxygenCritical(this.hazards);
      const activeBreachCount = this.hazards.hullBreaches?.length ?? 0;
      const oxygenProtectedBots = new Set<string>();
      if (o2Emergency) {
        for (const [bid, brain] of this.botBrains) {
          if (
            brain.goalKind === 'weld_breach' ||
            (brain.goalKind === 'mission' &&
              (brain.targetRoomId === 'zen_oxygen' || brain.targetRoomId === 'hydroponics'))
          ) {
            oxygenProtectedBots.add(bid);
          }
        }
      }
      const livingHealthyBotsCount = Array.from(this.players.values()).filter(
        (p) =>
          p.isBot &&
          !p.isDead &&
          !p.isDowned &&
          (p.shipId ?? 'k8') === 'k8' &&
          this.roles.get(p.id) !== 'impostor'
      ).length;
      const o2ReserveNeed = o2Emergency
        ? Math.min(livingHealthyBotsCount, (o2Critical ? 3 : 2) + Math.min(activeBreachCount, 1))
        : 0;

      for (const target of downedPlayers) {
        const validCarriers = (target.carrierIds ?? []).filter((cid) => {
          const c = this.players.get(cid);
          if (!c || c.isDead || c.isDowned || (c.shipId ?? 'k8') !== (target.shipId ?? 'k8')) {
            return false;
          }
          if (o2Emergency && c.isBot) {
            const hp = c.vitals?.hp ?? 100;
            if (oxygenProtectedBots.has(cid) || (o2Critical && hp < 45)) {
              return false;
            }
          }
          return true;
        });
        if (validCarriers.length !== (target.carrierIds ?? []).length) {
          target.carrierIds = validCarriers;
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: target.id,
            isDowned: true,
            carrierIds: validCarriers,
          });
        }

        const alreadyInMedbay = isInsideMedbayForTreatment(target);
        const assignedBots: PlayerState[] = [];
        if (alreadyInMedbay) {
          const k8Bots = Array.from(this.players.values()).filter(
            (p) =>
              p.isBot &&
              !p.isDead &&
              !p.isDowned &&
              (p.shipId ?? 'k8') === 'k8' &&
              !busyRescueBots.has(p.id) &&
              !oxygenProtectedBots.has(p.id) &&
              this.roles.get(p.id) !== 'impostor'
          );
          const doctorBot = k8Bots
            .sort((a, b) => {
              const aDoc = a.job === 'doctor' ? -500 : 0;
              const bDoc = b.job === 'doctor' ? -500 : 0;
              return Math.hypot(a.x - target.x, a.y - target.y) + aDoc - (Math.hypot(b.x - target.x, b.y - target.y) + bDoc);
            })[0];
          if (doctorBot) {
            assignedBots.push(doctorBot);
            busyRescueBots.add(doctorBot.id);
          }
        } else {
          for (const cid of validCarriers) {
            const c = this.players.get(cid);
            if (c && c.isBot && (c.shipId ?? 'k8') === 'k8') {
              assignedBots.push(c);
              busyRescueBots.add(c.id);
            }
          }
          const maxCarriersNow = o2Emergency ? 1 : REQUIRED_CARRIERS;
          const canSpareMoreRescuers = !o2Emergency || livingHealthyBotsCount - busyRescueBots.size > o2ReserveNeed;
          const needCount = canSpareMoreRescuers ? Math.max(0, maxCarriersNow - validCarriers.length) : 0;
          if (needCount > 0) {
            // Prefer non-doctor bots closest to patient on K-8 so Doctor can stay free to treat at medbay
            const candidates = Array.from(this.players.values())
              .filter(
                (p) =>
                  p.isBot &&
                  !p.isDead &&
                  !p.isDowned &&
                  (p.shipId ?? 'k8') === 'k8' &&
                  !busyRescueBots.has(p.id) &&
                  !oxygenProtectedBots.has(p.id) &&
                  (!o2Emergency || (p.vitals?.hp ?? 100) >= 50) &&
                  !validCarriers.includes(p.id) &&
                  this.roles.get(p.id) !== 'impostor'
              )
              .sort((a, b) => {
                const aScore =
                  Math.hypot(a.x - target.x, a.y - target.y) +
                  (a.job === 'doctor' ? 90 : 0);
                const bScore =
                  Math.hypot(b.x - target.x, b.y - target.y) +
                  (b.job === 'doctor' ? 90 : 0);
                return aScore - bScore;
              })
              .slice(0, needCount);
            for (const cand of candidates) {
              assignedBots.push(cand);
              busyRescueBots.add(cand.id);
            }
          }
        }

        const humanCarrier = validCarriers
          .map((cid) => this.players.get(cid))
          .find((p): p is PlayerState => Boolean(p && !p.isBot && !p.isDead && !p.isDowned));

        for (let bi = 0; bi < assignedBots.length; bi++) {
          const bot = assignedBots[bi];
          const isAttached = (target.carrierIds ?? []).includes(bot.id);
          const targetDist = Math.hypot(target.x - bot.x, target.y - bot.y);
          let goalX = target.x;
          let goalY = target.y;
          let moveSpeed = 215;

          if (alreadyInMedbay) {
            if (targetDist <= CARRY_RANGE + 30) {
              const medRes = getShipResources(this.hazards);
              const usedMedkit = medRes.medkits >= 1;
              if (usedMedkit) {
                this.hazards = {
                  ...this.hazards,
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
              const tv = target.vitals ?? createInitialVitals();
              target.vitals = {
                ...tv,
                hp: reviveHp,
                hunger: Math.max(tv.hunger, 55),
                stamina: Math.max(tv.stamina, 65),
                morale: Math.min(100, (tv.morale ?? 80) + 10),
              };
              this.rescuePaths.delete(bot.id);
              this.transport.broadcast({
                type: 'player_rescue_state',
                playerId: target.id,
                isDowned: false,
                carrierIds: [],
                treatmentProgress: 0,
                hp5: target.hp5,
                maxHp5: target.maxHp5,
              });
              this.transport.broadcast({
                type: 'player_vitals',
                playerId: target.id,
                vitals: target.vitals,
              });
              this.transport.broadcast({
                type: 'hazard_state',
                hazards: this.hazards,
                event: {
                  id: makeId(),
                  kind: 'player_revived',
                  message: usedMedkit
                    ? `🩺 AI ${bot.name} đã dùng 1 Bộ y tế cứu sống ${target.name} tại Phòng Y tế (${reviveHp5}/${MAX_BOARDING_HP} HP)!`
                    : `🩺 AI ${bot.name} đã sơ cứu khẩn cấp cho ${target.name} tại Phòng Y tế (${reviveHp5}/${MAX_BOARDING_HP} HP)!`,
                  timestamp: now,
                },
              });
              break;
            }
          } else if (!isAttached) {
            if (targetDist <= CARRY_RANGE - 15) {
              const nextC = [...(target.carrierIds ?? []), bot.id].slice(0, REQUIRED_CARRIERS);
              target.carrierIds = nextC;
              this.rescuePaths.delete(bot.id);
              this.transport.broadcast({
                type: 'player_rescue_state',
                playerId: target.id,
                isDowned: true,
                carrierIds: nextC,
              });
              this.transport.broadcast({
                type: 'hazard_state',
                hazards: this.hazards,
                event: {
                  id: makeId(),
                  kind: 'player_carried',
                  message:
                    nextC.length >= REQUIRED_CARRIERS
                      ? `AI ${bot.name} đã phụ khiêng nhanh ${target.name} (2/2) về Phòng Y tế!`
                      : `AI ${bot.name} đang khiêng chậm ${target.name} (1/2) về Phòng Y tế!`,
                  timestamp: now,
                },
              });
            }
          } else if ((target.carrierIds?.length ?? 0) >= 1) {
            const cCount = target.carrierIds?.length ?? 1;
            moveSpeed = 195 * getCarrySpeedMultiplier(cCount);
            if (humanCarrier) {
              // Cooperate with human carrier: pick a clear open spot beside them instead of aiming into a wall!
              const prefAng = Math.atan2(bot.y - humanCarrier.y, bot.x - humanCarrier.x);
              const coSpot = findClearFollowPoint(humanCarrier.x, humanCarrier.y, prefAng, 34);
              goalX = coSpot.x;
              goalY = coSpot.y;
            } else {
              // Solo AI carries slowly right away; duo AI carries fast in formation!
              const offsetX = cCount >= 2 ? (bi % 2 === 0 ? -14 : 14) : 0;
              goalX = MEDBAY_RESPAWN_POINT.x + offsetX;
              goalY = MEDBAY_RESPAWN_POINT.y;
            }
            if (isInsideMedbayForTreatment(target)) {
              const medRes = getShipResources(this.hazards);
              if (bot.job === 'doctor' && medRes.medkits >= 1) {
                this.hazards = {
                  ...this.hazards,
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
                const tv = target.vitals ?? createInitialVitals();
                target.vitals = {
                  ...tv,
                  hp: reviveHp,
                  hunger: Math.max(tv.hunger, 55),
                  stamina: Math.max(tv.stamina, 65),
                  morale: Math.min(100, (tv.morale ?? 80) + 10),
                };
                this.rescuePaths.delete(bot.id);
                this.transport.broadcast({
                  type: 'player_rescue_state',
                  playerId: target.id,
                  isDowned: false,
                  carrierIds: [],
                  treatmentProgress: 0,
                  hp5: target.hp5,
                  maxHp5: target.maxHp5,
                });
                this.transport.broadcast({
                  type: 'player_vitals',
                  playerId: target.id,
                  vitals: target.vitals,
                });
                this.transport.broadcast({
                  type: 'hazard_state',
                  hazards: this.hazards,
                  event: {
                    id: makeId(),
                    kind: 'player_revived',
                    message: `🩺 Bác sĩ AI ${bot.name} đã dùng 1 Bộ y tế chữa trị cho ${target.name} tại Phòng Y tế (+${reviveHp} HP)!`,
                    timestamp: now,
                  },
                });
              } else {
                target.carrierIds = [];
                this.rescuePaths.delete(bot.id);
                this.transport.broadcast({
                  type: 'player_rescue_state',
                  playerId: target.id,
                  isDowned: true,
                  carrierIds: [],
                });
                this.transport.broadcast({
                  type: 'hazard_state',
                  hazards: this.hazards,
                  event: {
                    id: makeId(),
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
          }

          moveRescueBot(bot, goalX, goalY, moveSpeed);
        }

        if (target.isDowned && (target.carrierIds?.length ?? 0) >= 1) {
          const carriers = (target.carrierIds ?? [])
            .map((cid) => this.players.get(cid))
            .filter((s): s is PlayerState => Boolean(s && !s.isDead && !s.isDowned));
          const pos = computeCarriedPosition(carriers);
          if (pos) {
            const cPos = clampToWalkable(pos.x, pos.y, target.x, target.y, Boolean(this.hazards.boarding?.airlockOpen));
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
    for (const docBot of this.players.values()) {
      if (!docBot.isBot || docBot.job !== 'doctor' || docBot.isDead || docBot.isDowned || (docBot.shipId ?? 'k8') !== 'k8') continue;
      if (busyRescueBots.has(docBot.id)) continue;
      const lastHealAt = (docBot as PlayerState & { _lastInjuredHealAt?: number })._lastInjuredHealAt ?? 0;
      if (now - lastHealAt < 2400) continue;
      const patient = Array.from(this.players.values()).find((p) => {
        if (p.id === docBot.id || p.isDead || p.isDowned || (p.shipId ?? 'k8') !== 'k8') return false;
        const pv = p.vitals ?? createInitialVitals();
        const injured = pv.hp < 95 || getUnitHp5(p) < MAX_BOARDING_HP;
        if (!injured) return false;
        const nearDoc = Math.hypot(p.x - docBot.x, p.y - docBot.y) <= CHECKUP_RANGE + 30;
        const bothMed = docBot.roomId === 'medbay' && p.roomId === 'medbay';
        return nearDoc || bothMed;
      });
      if (!patient) continue;
      (docBot as PlayerState & { _lastInjuredHealAt?: number })._lastInjuredHealAt = now;
      const pv = patient.vitals ?? createInitialVitals();
      const nextHp = Math.min(100, pv.hp + 25);
      const nextHp5 = Math.min(MAX_BOARDING_HP, Math.max(getUnitHp5(patient) + 2, Math.ceil(nextHp / 10)));
      patient.vitals = { ...pv, hp: nextHp, morale: Math.min(100, (pv.morale ?? 80) + 6) };
      syncVitalsFromHp5(patient, nextHp5);
      this.transport.broadcast({
        type: 'player_vitals',
        playerId: patient.id,
        vitals: patient.vitals,
      });
      this.transport.broadcast({
        type: 'player_rescue_state',
        playerId: patient.id,
        hp5: patient.hp5,
        maxHp5: patient.maxHp5,
      });
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'medical_checkup',
          message: `🩺 BS ${docBot.name} đã băng bó hồi máu cho ${patient.name} (${patient.hp5}/${MAX_BOARDING_HP} HP)!`,
          timestamp: now,
        },
      });
    }

    const boardingRef = this.hazards.boarding;
    const boardingActiveNow = Boolean(boardingRef?.active && boardingRef.enemyShip);
    const allyOnEnemyNow =
      boardingActiveNow &&
      Array.from(this.players.values()).some((p) => !p.isBot && !p.isDead && p.shipId === 'enemy');
    const enemyOnK8Now =
      boardingActiveNow &&
      Boolean(boardingRef?.enemyShip?.crew.some((en) => !en.isDowned && !en.inBrig && en.shipId === 'k8'));
    const boardingRetreatingNow = boardingRef?.phase === 'retreating';
    const boardingBusyBots = new Set<string>();
    if (boardingActiveNow) {
      for (const p of this.players.values()) {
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
      const botPlayer = this.players.get(action.botId);
      if (!botPlayer || botPlayer.isDead || botPlayer.isDowned || busyRescueBots.has(action.botId) || boardingBusyBots.has(action.botId)) continue;
      if (action.type === 'move') {
        const clamped = clampToWalkable(action.x, action.y, botPlayer.x, botPlayer.y);
        const roomId = getRoomAtPoint(clamped.x, clamped.y);
        const moved = Math.hypot(clamped.x - botPlayer.x, clamped.y - botPlayer.y);
        const wasMoving = botPlayer.isMoving;
        botPlayer.x = clamped.x;
        botPlayer.y = clamped.y;
        botPlayer.vx = action.vx;
        botPlayer.vy = action.vy;
        botPlayer.facing = action.facing;
        botPlayer.isMoving = action.isMoving;
        botPlayer.roomId = roomId;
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
        if (botPlayer.job !== 'radar_scanner') continue;
        this.handleMessage(action.botId, { type: 'scan_map' }, now);
      } else if (action.type === 'sleep') {
        this.handleMessage(action.botId, { type: 'toggle_sleep', sleeping: action.sleeping }, now);
      } else if (action.type === 'buy_food') {
        this.handleMessage(action.botId, { type: 'buy_food', itemId: action.itemId }, now);
      } else if (action.type === 'use_restroom') {
        this.handleMessage(action.botId, { type: 'use_restroom' }, now);
      }
    }

    if (this.hazards.boarding?.active && !this.meeting?.active && !this.matchEnd) {
      const prevShipIds = new Map<string, 'k8' | 'enemy'>();
      for (const p of this.players.values()) {
        prevShipIds.set(p.id, p.shipId ?? 'k8');
      }
      const bTick = tickBoardingSimulation(this.hazards, this.players, now, dtSec, makeId, busyRescueBots);

      if (this.hazards.fires && this.hazards.fires.length > 0) {
        const fTick = tickCabinFires(this.hazards, this.players.values(), now, dtSec);
        if (fTick.spreadFires.length > 0) {
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: { ...this.hazards, fires: [...this.hazards.fires] },
            event: {
              id: makeId(),
              kind: 'fire_started',
              message: `🔥 Đám cháy đã lan sang ${getRoomById(fTick.spreadFires[0].roomId)?.shortName ?? fTick.spreadFires[0].roomId}!`,
              timestamp: now,
            },
          });
        }
        for (const burnedId of fTick.burnedPlayerIds) {
          const bp = this.players.get(burnedId);
          if (bp?.vitals) {
            this.transport.broadcast({ type: 'player_vitals', playerId: burnedId, vitals: bp.vitals });
          }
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
          this.transport.broadcast({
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
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: dp.id,
          hp5: dp.hp5,
          maxHp5: dp.maxHp5,
          isDowned: dp.isDowned,
          downedAt: dp.downedAt,
          carrierIds: dp.carrierIds,
        });
        if (dp.vitals) {
          this.transport.broadcast({
            type: 'player_vitals',
            playerId: dp.id,
            vitals: dp.vitals,
          });
        }
      }
      for (const pb of bTick.prisonerBotUpdates ?? []) {
        this.transport.broadcast({
          type: 'player_rescue_state',
          playerId: pb.id,
          carryingEnemyId: pb.carryingEnemyId ?? null,
          rankPoints: pb.rankPoints,
        });
      }
      if ((bTick.bonusCredits ?? 0) > 0 || (bTick.bonusMorale ?? 0) > 0) {
        for (const p of this.players.values()) {
          if (p.isDead) continue;
          if (!p.isBot && (bTick.bonusCredits ?? 0) > 0) {
            p.credits = (p.credits ?? INITIAL_CREDITS) + (bTick.bonusCredits ?? 0);
            this.transport.sendTo(p.id, {
              type: 'player_rescue_state',
              playerId: p.id,
              credits: p.credits,
            });
          }
          if ((bTick.bonusMorale ?? 0) > 0 && p.vitals) {
            p.vitals.morale = Math.min(100, (p.vitals.morale ?? 80) + (bTick.bonusMorale ?? 0));
            this.transport.broadcast({
              type: 'player_vitals',
              playerId: p.id,
              vitals: p.vitals,
            });
          }
        }
      }
      if (bTick.retreatCompleted) {
        const ret = bTick.retreatCompleted;
        this.hazards = {
          ...this.hazards,
          crewScore: this.hazards.crewScore + (ret.victory ? 120 : 25),
          boardingWins: (this.hazards.boardingWins ?? 0) + (ret.victory ? 1 : 0),
          boarding: { ...this.hazards.boarding },
        };
        for (const p of this.players.values()) {
          p.carryingEnemyId = null;
          this.transport.broadcast({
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
            this.transport.broadcast({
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
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'boarding_retreated',
            message: this.hazards.boarding?.lastSummary ?? `Đã rút lui về Tàu K-8! Thu ${ret.extractedDowned.length} đồng đội bị thương về Y tế.`,
            timestamp: now,
          },
        });
      } else {
        this.hazards = { ...this.hazards, boarding: { ...this.hazards.boarding } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event:
            bTick.events.length > 0
              ? {
                  id: makeId(),
                  kind: bTick.downedPlayers.length > 0 ? 'player_downed' : 'boarding_sabotage',
                  message: bTick.events[0],
                  timestamp: now,
                }
              : undefined,
        });
      }
    } else if (
      !this.hazards.boarding?.active &&
      !this.meeting?.active &&
      !this.matchEnd &&
      this.gameMode !== 'classic' &&
      !this.hazards.outbreak?.active &&
      now >= this.nextSurpriseAmbushAt &&
      Array.from(this.players.values()).some((p) => !p.isBot && !p.isDead)
    ) {
      const shipName =
        SURPRISE_AMBUSH_SHIP_NAMES[Math.floor(Math.random() * SURPRISE_AMBUSH_SHIP_NAMES.length)];
      const docked = dockEnemyShip(
        this.hazards,
        this.players.values(),
        now,
        shipName,
        125,
        false,
        true,
        true
      );
      this.hazards = { ...this.hazards, counterRaidThreat: 0, boarding: { ...docked.boarding } };
      this.nextSurpriseAmbushAt = now + getNextSurpriseAmbushDelayMs(0, false);
      for (const p of this.players.values()) {
        this.transport.broadcast({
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
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
          kind: 'counter_raid',
          message: `🚨 BÁO ĐỘNG ĐỎ! ${shipName} vừa ĐÁNH ÚP bất thình lình, chọc thủng cửa gió và lao vào ${targetDesc}! Đánh trả hoặc tràn ngược sang tàu địch!`,
          timestamp: now,
        },
      });
    }

    // Smart player-like AI reactions: stabilize solar flare / meteor shower / storms, rescue SOS, boost morale & strike boss!
    if (!this.meeting?.active && !this.matchEnd) {
      const livingBots = Array.from(this.players.values()).filter((p) => p.isBot && !p.isDead && !p.isDowned);
      const pickReactorBot = () =>
        livingBots.find((b) => b.boardingRole === 'stay_behind' || b.job === 'comms_officer') ?? livingBots[0] ?? null;

      if (this.hazards.boarding?.active && this.hazards.boarding.weather) {
        if (this.aiWeatherReactAt === 0) {
          this.aiWeatherReactAt = now + 3500 + Math.floor(Math.random() * 2000);
        } else if (now >= this.aiWeatherReactAt) {
          const actor = pickReactorBot();
          if (actor) {
            const wTitle = this.hazards.boarding.weather.title;
            this.hazards.boarding.weather = null;
            this.hazards.boarding.nextWeatherAt = now + 30000;
            this.aiWeatherReactAt = 0;
            this.hazards = { ...this.hazards, crewScore: this.hazards.crewScore + 35, boarding: { ...this.hazards.boarding } };
            this.transport.broadcast({
              type: 'hazard_state',
              hazards: this.hazards,
              event: {
                id: makeId(),
                kind: 'weather_incident',
                message: `✅ [AI] ${actor.name} đã bấm ổn định sự cố ${wTitle}!`,
                timestamp: now,
              },
            });
          }
        }
      } else if (this.aiWeatherReactAt !== 0) {
        this.aiWeatherReactAt = 0;
      }

      const voyage = this.hazards.voyage;
      if (voyage?.activeEvent && !voyage.activeEvent.resolved) {
        if (voyage.activeEvent.kind === 'magnetic_storm') {
          if (this.aiStormReactAt === 0) {
            this.aiStormReactAt = now + 4000 + Math.floor(Math.random() * 2000);
          } else if (now >= this.aiStormReactAt) {
            const actor = pickReactorBot();
            if (actor) {
              voyage.activeEvent = { ...voyage.activeEvent, resolved: true, outcomeText: `${actor.name} đã ổn định sóng liên lạc!` };
              this.aiStormReactAt = 0;
              this.hazards = { ...this.hazards, crewScore: this.hazards.crewScore + 45, voyage: { ...voyage } };
              this.transport.broadcast({
                type: 'hazard_state',
                hazards: this.hazards,
                event: {
                  id: makeId(),
                  kind: 'voyage_event',
                  message: `✅ [AI] ${actor.name} đã ổn định lại Bão từ tại Phòng Liên lạc!`,
                  timestamp: now,
                },
              });
            }
          }
        } else if (voyage.activeEvent.kind === 'sos_ship') {
          if (this.aiSosReactAt === 0) {
            this.aiSosReactAt = now + 6500 + Math.floor(Math.random() * 2500);
          } else if (now >= this.aiSosReactAt) {
            const actor = pickReactorBot();
            if (actor) {
              const wanted = Math.max(1, Math.min(3, voyage.activeEvent.survivorCount ?? 1));
              const openSlots = canRescuedCrewJoin(this.players.size, MAX_PLAYERS_PER_ROOM);
              const actualRescued = Math.min(wanted, openSlots);
              for (let i = 0; i < actualRescued; i++) {
                this.spawnBot(now, true, true);
              }
              voyage.rescuedCount += actualRescued;
              this.hazards.resources.rawOre = Math.min(99, this.hazards.resources.rawOre + 3);
              this.hazards.resources.crystals = Math.min(99, this.hazards.resources.crystals + 2);
              this.hazards.resources.supplyCrates = Math.min(99, this.hazards.resources.supplyCrates + 2);
              voyage.activeEvent = {
                ...voyage.activeEvent,
                resolved: true,
                outcomeText: `${actor.name} đã giải cứu ${actualRescued}/${wanted} người sống sót!`,
              };
              this.aiSosReactAt = 0;
              this.hazards = { ...this.hazards, crewScore: this.hazards.crewScore + 50, voyage: { ...voyage } };
              this.transport.broadcast({
                type: 'hazard_state',
                hazards: this.hazards,
                event: {
                  id: makeId(),
                  kind: 'voyage_event',
                  message: `🆘 [AI] ${actor.name} đã ấn giải cứu tàu SOS (+${actualRescued} người, +3 Quặng, +2 TT)!`,
                  timestamp: now,
                },
              });
            }
          }
        }
      } else {
        this.aiStormReactAt = 0;
        this.aiSosReactAt = 0;
      }

      if (livingBots.length > 0 && now >= this.aiNextMoraleBoostAt) {
        const avgMorale = livingBots.reduce((acc, b) => acc + (b.vitals?.morale ?? 80), 0) / livingBots.length;
        if (avgMorale < 45) {
          const actor = pickReactorBot();
          if (actor) {
            this.aiNextMoraleBoostAt = now + 28000;
            for (const p of this.players.values()) {
              if (p.isDead || !p.vitals) continue;
              p.vitals.morale = Math.min(100, (p.vitals.morale ?? 80) + 18);
              this.transport.broadcast({ type: 'player_vitals', playerId: p.id, vitals: p.vitals });
            }
            this.emitSystemChat(`🎵 [AI] ${actor.name} đã phát nhạc động viên tinh thần cả tàu (+18 Tinh thần)!`, now);
          }
        }
      }

      if (voyage?.campaign.bossActive && livingBots.length > 0 && now >= this.aiNextBossStrikeAt) {
        const actor = livingBots.find((b) => b.boardingRole === 'boarder') ?? livingBots[0];
        if (actor) {
          this.aiNextBossStrikeAt = now + 9000;
          const targetName = voyage.campaign.bossName ?? 'Trùm Khu Vực';
          const dmgRes = damageCampaignBoss(voyage, 18 + (this.galaxyUpgrades.turretLevel - 1) * 5);
          this.hazards = { ...this.hazards, voyage: { ...voyage } };
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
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
      this.transport.broadcast({ type: 'player_moved', ...batchedMoves[0] });
    } else if (batchedMoves.length > 1) {
      this.transport.broadcast({ type: 'player_moved_batch', moves: batchedMoves });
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

    if (this.repairs.status === 'failed') {
      if (this.gameMode === 'survival' && this.survivalSaboteurIds.size > 0 && !this.matchEnd) {
        const sabIds = Array.from(this.survivalSaboteurIds);
        const sabNames = sabIds.map((id) => this.players.get(id)?.name ?? 'Ẩn danh');
        this.matchEnd = this.attachLeaderboard({
          winner: 'impostors',
          reason: 'ship_sabotaged',
          impostorIds: sabIds,
          impostorNames: sabNames,
          endedAt: now,
        });
        this.broadcastSocialState();
      }
      return;
    }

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
      const ignitedFire = Math.random() < 0.45 ? spawnCabinFire(this.hazards, now) : null;
      this.transport.broadcast({ type: 'repair_state', repairs: this.repairs });
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: this.hazards,
        event: {
          id: makeId(),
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

    if (this.hazards.fires && this.hazards.fires.length > 0 && !this.hazards.boarding?.active) {
      const fTick = tickCabinFires(this.hazards, this.players.values(), now, 1);
      if (fTick.spreadFires.length > 0) {
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: { ...this.hazards, fires: [...this.hazards.fires] },
          event: {
            id: makeId(),
            kind: 'fire_started',
            message: `🔥 Đám cháy đã lan sang ${getRoomById(fTick.spreadFires[0].roomId)?.shortName ?? fTick.spreadFires[0].roomId}!`,
            timestamp: now,
          },
        });
      }
      for (const burnedId of fTick.burnedPlayerIds) {
        const bp = this.players.get(burnedId);
        if (bp?.vitals) {
          this.transport.broadcast({ type: 'player_vitals', playerId: burnedId, vitals: bp.vitals });
        }
      }
    }

    if (this.hazards.waveDefense?.active && !this.meeting?.active && !this.matchEnd) {
      const wd = this.hazards.waveDefense;
      if (wd.phase === 'prep' && now >= wd.nextWaveAt && !this.hazards.boarding?.active) {
        const spec = getWaveEnemySpec(wd.wave);
        wd.phase = 'combat';
        const docked = dockEnemyShip(
          this.hazards,
          Array.from(this.players.values()),
          now,
          spec.shipName,
          spec.maxHullHp,
          spec.isBoss
        );
        docked.boarding.airlockOpen = true;
        this.hazards = { ...this.hazards, boarding: { ...docked.boarding }, waveDefense: { ...wd } };
        if (spec.spawnZombieNest && !this.hazards.fires?.length) {
          spawnCabinFire(this.hazards, now);
        }
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'wave_defense',
            message: `🌊 Đợt ${wd.wave}: ${spec.shipName} đang áp sát! Cửa cầu đổ bộ đã mở!`,
            timestamp: now,
          },
        });
      } else if (wd.phase === 'combat' && !this.hazards.boarding?.active) {
        const cleared = markWaveCleared(this.hazards, now);
        for (const p of this.players.values()) {
          if (!p.isDead) {
            p.credits = (p.credits ?? INITIAL_CREDITS) + cleared.rewardCredits;
          }
        }
        this.hazards = {
          ...this.hazards,
          crewScore: this.hazards.crewScore + cleared.rewardScore,
          waveDefense: { ...this.hazards.waveDefense! },
        };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: {
            id: makeId(),
            kind: 'wave_defense',
            message: `✅ Vượt qua Đợt ${cleared.clearedWave}! Thưởng +${cleared.rewardCredits}đ · Đợt ${cleared.nextWave} tới sau 18s!`,
            timestamp: now,
          },
        });
      }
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
        if (!player.isDowned) {
          player.isDowned = true;
          player.downedAt = now;
          player.carrierIds = [];
          player.treatmentProgress = 0;
          player.vx = 0;
          player.vy = 0;
          player.isMoving = false;
          player.vitals = { ...curV, hp: 0, isSleeping: false };
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: player.id,
            isDowned: true,
            downedAt: now,
            carrierIds: [],
            treatmentProgress: 0,
            x: player.x,
            y: player.y,
            roomId: player.roomId,
          });
          this.transport.broadcast({
            type: 'player_vitals',
            playerId: player.id,
            vitals: player.vitals,
          });
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'player_downed',
              message: `🆘 ${player.name} đã hết máu! Chờ đồng đội/AI khiêng về Phòng Y tế (1 người khiêng chậm, 2 người nhanh)!`,
              timestamp: now,
            },
          });
          hzChanged = false;
        }
        continue;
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

    const nearBodySet = new Set<string>();
    for (const b of this.deadBodies) {
      for (const p of livingPlayers) {
        if (Math.hypot(p.x - b.x, p.y - b.y) < 280) nearBodySet.add(p.id);
      }
    }
    for (const player of livingPlayers) {
      const curV = player.vitals ?? createInitialVitals();
      const bladderMul = getPersonalBladderDrainMul(player.personalUpgrades);
      const dr = tickPlayerVitals(curV, this.hazards.oxygenLevel, player.isMoving, 1, bladderMul);
      const sleptVitals = tickPlayerSleep(
        dr.vitals,
        isSleepRoom(player.roomId),
        1,
        dayTick.clock,
        dayTick.dayRolledOver
      );
      const moraleVitals = tickPlayerMorale(sleptVitals, player.roomId, 1, {
        powerOutage: Boolean(this.hazards.powerOutage),
        dayClock: dayTick.clock,
        nearDeadBody: nearBodySet.has(player.id),
      });
      player.vitals = moraleVitals;
      if (dr.needsRespawn) {
        if (!player.isDowned) {
          player.isDowned = true;
          player.downedAt = now;
          player.carrierIds = [];
          player.treatmentProgress = 0;
          player.vx = 0;
          player.vy = 0;
          player.isMoving = false;
          player.vitals = { ...moraleVitals, hp: 0, isSleeping: false };
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: player.id,
            isDowned: true,
            downedAt: now,
            carrierIds: [],
            treatmentProgress: 0,
            x: player.x,
            y: player.y,
            roomId: player.roomId,
          });
          this.transport.broadcast({
            type: 'player_vitals',
            playerId: player.id,
            vitals: player.vitals,
          });
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'player_downed',
              message: `🆘 ${player.name} đã hết máu! Chờ đồng đội/AI khiêng về Phòng Y tế (1 người khiêng chậm, 2 người nhanh)!`,
              timestamp: now,
            },
          });
        } else {
          player.vitals = { ...moraleVitals, hp: 0, isSleeping: false };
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
        this.transport.broadcast({
          type: 'player_vitals',
          playerId: player.id,
          vitals: moraleVitals,
        });
      }
    }

    // Tick Voyage random events, campaign progression & autonomous drones
    const voyage = ensureVoyageState(this.hazards, now);
    if (voyage.activeEvent && now >= voyage.activeEvent.expiresAt) {
      voyage.activeEvent = null;
      hzChanged = true;
    } else if (!voyage.activeEvent && now >= voyage.nextEventAt && !this.meeting?.active) {
      const evt = spawnRandomVoyageEvent(voyage, now);
      this.transport.broadcast({
        type: 'hazard_state',
        hazards: { ...this.hazards, voyage: { ...voyage } },
        event: { id: makeId(), kind: 'voyage_event', message: `${evt.title}: ${evt.description}`, timestamp: now },
      });
      hzChanged = false;
    }
    if (!this.meeting?.active && !this.matchEnd) {
      const prog = advanceCampaignProgress(voyage, 0.55);
      if (prog.bossSpawned) {
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: { ...this.hazards, voyage: { ...voyage } },
          event: { id: makeId(), kind: 'voyage_event', message: `CẢNH BÁO TRÙM: ${prog.bossSpawned} đang chặn đường tàu K-8!`, timestamp: now },
        });
        hzChanged = false;
      }
      const playerStates = Array.from(this.players.values());
      const droneTick = tickShipDrones(voyage, this.hazards, this.repairs, now, 1, playerStates);
      if (voyage.drones.length > 0) hzChanged = true;
      const repStations = droneTick.repairedStationIds ?? (droneTick.repairedStationId ? [droneTick.repairedStationId] : []);
      for (const sid of repStations) {
        const repRes = markStationRepaired(this.repairs, sid, 'Drone Sửa chữa', now);
        if (repRes.changed) {
          this.repairs = repRes.round;
          this.transport.broadcast({ type: 'repair_state', repairs: this.repairs, lastFixed: { stationId: sid, playerName: 'Drone' } });
        }
      }
      const weldedIds = droneTick.weldedBreachIds ?? (droneTick.weldedBreachId ? [droneTick.weldedBreachId] : []);
      for (const bid of weldedIds) {
        const targetBreach = (this.hazards.hullBreaches ?? []).find((b) => b.id === bid);
        if (targetBreach) {
          const wb = weldHullBreach(this.hazards, targetBreach.x, targetBreach.y, targetBreach.id, 9999);
          if (wb.ok) this.hazards = { ...wb.state, voyage: { ...voyage } };
        }
      }
      if (droneTick.collectedOre) {
        this.hazards = {
          ...this.hazards,
          resources: { ...this.hazards.resources, rawOre: Math.min(99, this.hazards.resources.rawOre + droneTick.collectedOre) },
          voyage: { ...voyage },
        };
        hzChanged = true;
      }
      if (droneTick.scoutAlert) {
        const p = createMapPing('zombie', droneTick.scoutAlert.roomId, { id: 'drone', name: 'Drone Trinh sát', colorId: 'jade' }, now, makeId());
        this.hazards = { ...this.hazards, pings: [...pruneExpiredPings(this.hazards.pings, now).slice(-4), p], voyage: { ...voyage } };
        this.transport.broadcast({
          type: 'hazard_state',
          hazards: this.hazards,
          event: { id: makeId(), kind: 'ping_sent', message: droneTick.scoutAlert.label, timestamp: now },
        });
        hzChanged = false;
      }
      const healTicks = droneTick.medicHealTicks ?? (droneTick.medicHealTick ? [droneTick.medicHealTick] : []);
      if (healTicks.length > 0) {
        for (const ht of healTicks) {
          if (ht.playerId) {
            const target = this.players.get(ht.playerId);
            if (target && !target.isDead && !target.isDowned && (target.shipId ?? 'k8') === 'k8') {
              const curHp = target.vitals?.hp ?? 100;
              const nextHp = Math.min(100, curHp + ht.amount);
              target.vitals = { ...(target.vitals ?? { hp: 100, hunger: 100, stamina: 100, antivirusCharges: 3 }), hp: nextHp };
              if (typeof target.hp5 === 'number') target.hp5 = Math.min(target.maxHp5 ?? MAX_BOARDING_HP, Math.ceil(nextHp / 10));
            }
          } else {
            for (const p of this.players.values()) {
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
      if (now >= this.nextJobRebalanceAt) {
        this.nextJobRebalanceAt = now + 6000;
        const activeFaultCount = this.repairs.status === 'active' ? this.repairs.tasks.filter((t) => !t.fixed).length : 0;
        const breachCount = this.hazards.hullBreaches?.length ?? 0;
        const injuredCount = playerStates.filter((p) => !p.isDead && !p.isDowned && (p.vitals?.hp ?? 100) < 75).length;
        const downedCount = playerStates.filter((p) => !p.isDead && p.isDowned).length;
        const changes = computeDynamicBotJobReassignments(
          playerStates,
          {
            activeFaultCount,
            breachCount,
            powerLevel: this.hazards.powerLevel ?? 100,
            powerOutage: Boolean(this.hazards.powerOutage),
            oxygenLevel: this.hazards.oxygenLevel,
            injuredCount,
            downedCount,
            cookedMeals: this.hazards.resources.cookedMeals ?? 0,
            rations: this.hazards.resources.rations,
            rawOre: this.hazards.resources.rawOre,
            engineOil: this.hazards.resources.engineOil,
            zombieCount: this.hazards.outbreak?.zombies?.length ?? 0,
            boardingActive: Boolean(this.hazards.boarding?.active),
          },
          this.lastJobSwitchAt,
          now
        );
        for (const ch of changes) {
          const bot = this.players.get(ch.botId);
          if (!bot) continue;
          bot.job = ch.newJob;
          const meta = getJobMeta(ch.newJob);
          bot.currentTask = meta ? `Chuyển nghề: ${meta.shortName}` : bot.currentTask;
          const brain = this.botBrains.get(ch.botId);
          if (brain) {
            brain.specialty = getBrainSpecialtyForJob(ch.newJob);
          }
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: bot.id,
            job: ch.newJob,
          });
        }

        // AI mutual-aid credit transfers to broke/hungry humans & fellow AI teammates!
        const aiTransfers = computeAiCreditTransfers(playerStates, this.lastAiTransferAt, now, 2);
        for (const tr of aiTransfers) {
          const fromP = this.players.get(tr.fromId);
          const toP = this.players.get(tr.toId);
          if (!fromP || !toP) continue;
          const fromCredits = fromP.credits ?? INITIAL_CREDITS;
          if (fromCredits < tr.amount) continue;
          fromP.credits = fromCredits - tr.amount;
          toP.credits = (toP.credits ?? INITIAL_CREDITS) + tr.amount;
          this.lastAiTransferAt.set(tr.fromId, now);
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: fromP.id,
            credits: fromP.credits,
          });
          this.transport.broadcast({
            type: 'player_rescue_state',
            playerId: toP.id,
            credits: toP.credits,
          });
          this.transport.broadcast({
            type: 'hazard_state',
            hazards: this.hazards,
            event: {
              id: makeId(),
              kind: 'morale_boosted',
              message: `🤝 AI ${fromP.name} đã chuyển ${tr.amount}🪙 hỗ trợ ${toP.name}${tr.reason.startsWith('hungry') ? ' mua đồ ăn' : ''}!`,
              timestamp: now,
            },
          });
        }
      }
    }

    if (hzChanged) {
      this.transport.broadcast({ type: 'hazard_state', hazards: this.hazards });
    }

    const gDt = Math.max(0.2, Math.min(2.0, (now - this.lastGalaxyTickAt) / 1000));
    this.lastGalaxyTickAt = now;
    const prevGX = this.galaxyX;
    const prevGY = this.galaxyY;
    const nextG = stepGalaxyShipPosition(this.galaxyX, this.galaxyY, this.galaxyTargetX, this.galaxyTargetY, gDt);
    this.galaxyX = nextG.x;
    this.galaxyY = nextG.y;
    if (Math.hypot(nextG.x - prevGX, nextG.y - prevGY) > 0.05 || now % 3000 < 1050) {
      this.broadcastGalaxyState(now);
    }
  }
}
