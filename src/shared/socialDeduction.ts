import { REPAIR_STATIONS, shuffleWithRng } from './repairs';
import { getRoomById } from './shipLayout';
import type {
  DeadBody,
  DoorLockEntry,
  EjectionResult,
  EmergencySabotageState,
  GameMode,
  MatchEndState,
  MeetingState,
  OutbreakState,
  PlayerRole,
  PlayerState,
  RoomId,
  SocialState,
} from './types';

export const KILL_RANGE = 115;
export const KILL_COOLDOWN_SEC = 18;
export const REPORT_RANGE = 115;
export const DOOR_COOLDOWN_SEC = 20;
export const DOOR_AUTO_OPEN_SEC = 12;
export const EMERGENCY_DURATION_SEC = 60;
export const EMERGENCY_COOLDOWN_SEC = 90;
export const MEETING_DURATION_SEC = 35;
export const EJECTION_DISPLAY_MS = 5000;
/** After 5 minutes from match start, no new AI bots or human players join until match ends. */
export const ROSTER_LOCK_DURATION_MS = 5 * 60 * 1000;

/** Initial cooldown before impostors can make their very first kill. */
export const INITIAL_KILL_COOLDOWN_SEC = 12;
/** Initial cooldown before impostors can trigger their first emergency sabotage. */
export const INITIAL_EMERGENCY_COOLDOWN_SEC = 15;

/**
 * Picks 1 or 2 impostors per room depending on player count.
 * - 1..6 players: 1 impostor (unless total === 1 -> 0 so solo testing stays safe? No, keep 1 when >= 2)
 * - 7..16 players: 2 impostors
 */
export function chooseImpostorCount(totalPlayers: number): number {
  if (totalPlayers < 2) return 0;
  if (totalPlayers >= 7) return 2;
  return 1;
}

/** Weight multiplier favoring real human players over AI bots for impostor role. */
export const HUMAN_IMPOSTOR_WEIGHT = 8;

/**
 * Randomly assigns 'impostor' role to 1–2 players and 'crew' to everyone else.
 * When `humanIds` is provided, real human players receive a higher selection
 * weight (`humanWeight`, default `HUMAN_IMPOSTOR_WEIGHT`) than AI bots.
 */
export function assignRoles(
  playerIds: string[],
  rng: () => number = Math.random,
  humanIds?: ReadonlySet<string>,
  humanWeight = HUMAN_IMPOSTOR_WEIGHT,
  gameMode: GameMode = 'classic'
): Map<string, PlayerRole> {
  const roles = new Map<string, PlayerRole>();
  const shuffled = shuffleWithRng(playerIds, rng);

  for (const id of shuffled) {
    roles.set(id, 'crew');
  }

  // Survival & Zombie modes are pure co-op — ZERO impostors!
  if (gameMode === 'survival' || gameMode === 'zombie') {
    return roles;
  }

  const impostorCount = chooseImpostorCount(shuffled.length);
  const pool = [...shuffled];
  const safeHumanWeight = Math.max(1, humanWeight);
  for (let picked = 0; picked < impostorCount && pool.length > 0; picked++) {
    let totalWeight = 0;
    for (const id of pool) {
      totalWeight += humanIds?.has(id) ? safeHumanWeight : 1;
    }
    let roll = rng() * totalWeight;
    let chosenIdx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      const w = humanIds?.has(pool[i]) ? safeHumanWeight : 1;
      roll -= w;
      if (roll < 0) {
        chosenIdx = i;
        break;
      }
    }
    const [chosenId] = pool.splice(chosenIdx, 1);
    roles.set(chosenId, 'impostor');
  }

  return roles;
}

export function createInitialSocialState(): SocialState {
  return {
    deadIds: [],
    deadBodies: [],
    doorLocks: {},
    emergency: null,
    emergencyCooldownUntil: 0,
    meeting: null,
    lastEjection: null,
    matchEnd: null,
    totalImpostors: 0,
    livingImpostorCount: 0,
    livingCrewCount: 0,
    killCooldowns: {},
  };
}

export function getClosedRoomSet(
  doorLocks: Partial<Record<RoomId, DoorLockEntry>> | undefined,
  now: number
): Set<RoomId> {
  const set = new Set<RoomId>();
  if (!doorLocks) return set;
  for (const [roomId, entry] of Object.entries(doorLocks) as [RoomId, DoorLockEntry | undefined][]) {
    if (entry && entry.closed && now < entry.closedUntil) {
      set.add(roomId);
    }
  }
  return set;
}

export function countLivingByRole(
  players: Iterable<PlayerState>,
  roles: Map<string, PlayerRole>
): { totalImpostors: number; livingImpostors: number; livingCrew: number } {
  let totalImpostors = 0;
  let livingImpostors = 0;
  let livingCrew = 0;
  for (const p of players) {
    const role = roles.get(p.id) ?? 'crew';
    if (role === 'impostor') {
      totalImpostors++;
      if (!p.isDead) livingImpostors++;
    } else if (!p.isDead) {
      livingCrew++;
    }
  }
  return { totalImpostors, livingImpostors, livingCrew };
}

export function canKillTarget(
  killer: PlayerState,
  target: PlayerState,
  roles: Map<string, PlayerRole>,
  killCooldownUntil: number,
  now: number,
  meetingActive: boolean,
  matchEnded: boolean
): boolean {
  if (meetingActive || matchEnded) return false;
  if (killer.isDead || target.isDead) return false;
  if (killer.id === target.id) return false;
  if ((roles.get(killer.id) ?? 'crew') !== 'impostor') return false;
  if ((roles.get(target.id) ?? 'crew') === 'impostor') return false;
  if (now < killCooldownUntil) return false;
  const dist = Math.hypot(killer.x - target.x, killer.y - target.y);
  return dist <= KILL_RANGE;
}

export function findNearestKillTarget(
  killer: PlayerState,
  players: Iterable<PlayerState>,
  fellowImpostorIds: Set<string>,
  maxDist = KILL_RANGE
): PlayerState | null {
  if (killer.isDead) return null;
  let best: PlayerState | null = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.id === killer.id || p.isDead) continue;
    if (fellowImpostorIds.has(p.id)) continue;
    const d = Math.hypot(p.x - killer.x, p.y - killer.y);
    if (d <= maxDist && d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function findNearestReportableBody(
  player: PlayerState,
  bodies: DeadBody[],
  maxDist = REPORT_RANGE
): DeadBody | null {
  if (player.isDead) return null;
  let best: DeadBody | null = null;
  let bestDist = Infinity;
  for (const b of bodies) {
    const d = Math.hypot(b.x - player.x, b.y - player.y);
    if (d <= maxDist && d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

export function createDeadBody(victim: PlayerState, now: number, idSuffix: string): DeadBody {
  return {
    id: `body_${now}_${idSuffix}`,
    victimId: victim.id,
    victimName: victim.name,
    colorId: victim.colorId,
    x: victim.x,
    y: victim.y,
    roomId: victim.roomId,
    killedAt: now,
  };
}

/**
 * Toggles a room's doors. Closing requires the room's 20s cooldown to have elapsed
 * and sets both auto-open (12s) and cooldownUntil (20s). Opening is allowed anytime.
 */
export function applyDoorToggle(
  doorLocks: Partial<Record<RoomId, DoorLockEntry>>,
  roomId: RoomId,
  closed: boolean,
  now: number
): { ok: boolean; reason?: string; entry?: DoorLockEntry } {
  const existing = doorLocks[roomId];
  if (closed) {
    if (existing?.closed && now < existing.closedUntil) {
      return { ok: false, reason: 'Cửa phòng này đang đóng sẵn.' };
    }
    if (existing && now < existing.cooldownUntil) {
      const wait = Math.ceil((existing.cooldownUntil - now) / 1000);
      return { ok: false, reason: `Cửa phòng này đang hồi chiêu (${wait}s).` };
    }
    const entry: DoorLockEntry = {
      roomId,
      closed: true,
      closedUntil: now + DOOR_AUTO_OPEN_SEC * 1000,
      cooldownUntil: now + DOOR_COOLDOWN_SEC * 1000,
    };
    doorLocks[roomId] = entry;
    return { ok: true, entry };
  }

  // Opening a closed door preserves its remaining 20s close cooldown
  if (!existing || !existing.closed) {
    return { ok: false, reason: 'Cửa phòng này đã mở.' };
  }
  const entry: DoorLockEntry = {
    ...existing,
    closed: false,
    closedUntil: now,
  };
  doorLocks[roomId] = entry;
  return { ok: true, entry };
}

/**
 * Auto-reopens expired closed doors. Returns true if any state changed.
 */
export function tickDoorLocks(
  doorLocks: Partial<Record<RoomId, DoorLockEntry>>,
  now: number
): boolean {
  let changed = false;
  for (const [roomId, entry] of Object.entries(doorLocks) as [RoomId, DoorLockEntry | undefined][]) {
    if (!entry) continue;
    if (entry.closed && now >= entry.closedUntil) {
      entry.closed = false;
      changed = true;
    }
  }
  return changed;
}

/**
 * Creates a 60s emergency sabotage on a station (prefers an unbroken station).
 */
export function createEmergencySabotage(
  now: number,
  brokenStationIds: Set<string>,
  rng: () => number = Math.random
): EmergencySabotageState {
  const priorityRooms: RoomId[] = [
    'main_engine',
    'electrical',
    'zen_oxygen',
    'helm',
    'shields',
    'comms',
  ];
  const preferred = REPAIR_STATIONS.filter(
    (s) => priorityRooms.includes(s.roomId) && !brokenStationIds.has(s.id)
  );
  const fallback = REPAIR_STATIONS.filter((s) => !brokenStationIds.has(s.id));
  const pool = preferred.length > 0 ? preferred : fallback.length > 0 ? fallback : REPAIR_STATIONS;
  const station = pool[Math.floor(rng() * pool.length)];
  const roomName = getRoomById(station.roomId)?.name ?? station.roomId;

  return {
    active: true,
    stationId: station.id,
    roomId: station.roomId,
    startedAt: now,
    endsAt: now + EMERGENCY_DURATION_SEC * 1000,
    label: `Lỗi khẩn cấp tại ${roomName} (${station.label})`,
  };
}

export function startMeetingFromBody(
  reporter: PlayerState,
  body: DeadBody,
  now: number
): MeetingState {
  return {
    active: true,
    reporterId: reporter.id,
    reporterName: reporter.name,
    victimName: body.victimName,
    bodyRoomId: body.roomId,
    startedAt: now,
    endsAt: now + MEETING_DURATION_SEC * 1000,
    votes: {},
  };
}

export function allLivingPlayersVoted(
  meeting: MeetingState,
  players: Iterable<PlayerState>
): boolean {
  let livingCount = 0;
  let votedCount = 0;
  for (const p of players) {
    if (p.isDead) continue;
    livingCount++;
    if (meeting.votes[p.id]) votedCount++;
  }
  return livingCount > 0 && votedCount >= livingCount;
}

/**
 * Resolves a meeting vote. ALWAYS ejects the top-voted living player
 * (whether they are an impostor or innocent!). Only skips ejection if
 * literally zero valid votes were cast.
 */
export function resolveMeetingVotes(
  meeting: MeetingState,
  players: Map<string, PlayerState>,
  roles: Map<string, PlayerRole>,
  now: number,
  rng: () => number = Math.random
): EjectionResult {
  const tally = new Map<string, number>();
  for (const [voterId, targetId] of Object.entries(meeting.votes)) {
    const voter = players.get(voterId);
    const target = players.get(targetId);
    if (!voter || voter.isDead) continue;
    if (!target || target.isDead) continue;
    tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
  }

  let maxVotes = 0;
  for (const count of tally.values()) {
    if (count > maxVotes) maxVotes = count;
  }

  const countRemainingImpostors = (excludedId?: string | null) => {
    let left = 0;
    for (const p of players.values()) {
      if (p.isDead || p.id === excludedId) continue;
      if ((roles.get(p.id) ?? 'crew') === 'impostor') left++;
    }
    return left;
  };

  if (maxVotes <= 0) {
    return {
      ejectedId: null,
      ejectedName: null,
      wasImpostor: false,
      remainingImpostors: countRemainingImpostors(null),
      reason: 'no_votes',
      timestamp: now,
      displayUntil: now + EJECTION_DISPLAY_MS,
    };
  }

  const topIds: string[] = [];
  for (const [id, count] of tally.entries()) {
    if (count === maxVotes) topIds.push(id);
  }
  // Always eject even on tie (pick one of the tied leaders)
  const chosenId = topIds[Math.floor(rng() * topIds.length)];
  const ejected = players.get(chosenId);
  const wasImpostor = (roles.get(chosenId) ?? 'crew') === 'impostor';

  return {
    ejectedId: chosenId,
    ejectedName: ejected?.name ?? 'Phi hành gia',
    wasImpostor,
    remainingImpostors: countRemainingImpostors(chosenId),
    reason: 'voted',
    timestamp: now,
    displayUntil: now + EJECTION_DISPLAY_MS,
  };
}

/**
 * Checks whether a faction has won:
 * - Crew wins if ALL impostors are eliminated (0 living impostors, with >= 1 total impostor)
 * - Impostors win if emergency sabotage timer expired OR ALL crewmates are eliminated (0 living crew)
 */
export function evaluateMatchWinner(
  players: Iterable<PlayerState>,
  roles: Map<string, PlayerRole>,
  emergencyExpired: boolean,
  now: number,
  gameMode: GameMode = 'classic',
  outbreak?: OutbreakState
): MatchEndState | null {
  const { totalImpostors, livingImpostors, livingCrew } = countLivingByRole(players, roles);

  if (gameMode === 'zombie') {
    const allPlayers = [...players];
    const livingTotal = allPlayers.filter((p) => !p.isDead).length;
    if (allPlayers.length > 0 && livingTotal === 0) {
      return {
        winner: 'zombies',
        reason: 'zombie_wiped',
        impostorIds: [],
        impostorNames: [],
        endedAt: now,
      };
    }
    if (outbreak?.started && outbreak.nests.length === 0 && outbreak.zombies.length === 0) {
      return {
        winner: 'crew',
        reason: 'zombies_eradicated',
        impostorIds: [],
        impostorNames: [],
        endedAt: now,
      };
    }
    return null;
  }

  if (gameMode === 'survival') {
    return null;
  }

  if (totalImpostors === 0) return null;

  const impostorIds: string[] = [];
  const impostorNames: string[] = [];
  for (const p of players) {
    if ((roles.get(p.id) ?? 'crew') === 'impostor') {
      impostorIds.push(p.id);
      impostorNames.push(p.name);
    }
  }

  if (emergencyExpired) {
    return {
      winner: 'impostors',
      reason: 'emergency_expired',
      impostorIds,
      impostorNames,
      endedAt: now,
    };
  }
  if (livingImpostors === 0) {
    return {
      winner: 'crew',
      reason: 'impostors_eliminated',
      impostorIds,
      impostorNames,
      endedAt: now,
    };
  }
  if (livingCrew === 0) {
    return {
      winner: 'impostors',
      reason: 'crew_eliminated',
      impostorIds,
      impostorNames,
      endedAt: now,
    };
  }
  return null;
}

/**
 * Builds a sanitized public SocialState safe to send to ALL clients without
 * leaking secret roles or other players' kill cooldowns.
 */
export function buildPublicSocialState(
  raw: {
    deadBodies: DeadBody[];
    doorLocks: Partial<Record<RoomId, DoorLockEntry>>;
    emergency: EmergencySabotageState | null;
    emergencyCooldownUntil: number;
    meeting: MeetingState | null;
    lastEjection: EjectionResult | null;
    matchEnd: MatchEndState | null;
    rosterLocked?: boolean;
    rosterLockAt?: number;
    gameMode?: GameMode;
  },
  players: Iterable<PlayerState>,
  roles: Map<string, PlayerRole>,
  recipientKillCooldowns: Record<string, number>
): SocialState {
  const counts = countLivingByRole(players, roles);
  const deadIds: string[] = [];
  for (const p of players) {
    if (p.isDead) deadIds.push(p.id);
  }
  return {
    deadIds,
    deadBodies: raw.deadBodies,
    doorLocks: raw.doorLocks,
    emergency: raw.emergency,
    emergencyCooldownUntil: raw.emergencyCooldownUntil,
    meeting: raw.meeting,
    lastEjection: raw.lastEjection,
    matchEnd: raw.matchEnd,
    totalImpostors: counts.totalImpostors,
    livingImpostorCount: counts.livingImpostors,
    livingCrewCount: counts.livingCrew,
    killCooldowns: recipientKillCooldowns,
    ...(typeof raw.rosterLocked === 'boolean' ? { rosterLocked: raw.rosterLocked } : {}),
    ...(typeof raw.rosterLockAt === 'number' ? { rosterLockAt: raw.rosterLockAt } : {}),
    ...(raw.gameMode ? { gameMode: raw.gameMode } : {}),
  };
}
