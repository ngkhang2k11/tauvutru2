import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_CREW_WITH_BOTS,
  ZOMBIE_MIN_CREW_WITH_BOTS,
  createBotBrain,
  findClearFollowPoint,
  findShipPath,
  getTargetCrewCount,
  howManyBotsShouldYield,
  howManyBotsToAdd,
  pickBalancedSpecialty,
  pickBotIdentity,
  tickBotMeetingVotes,
  tickCrewBots,
} from './crewAi';
import { addOrRefillInventoryItem } from './inventory';
import { isPositionClear } from './physics';
import { createRepairRound, createSeededRng } from './repairs';
import {
  ZOMBIE_INITIAL_NEST_LEVEL,
  createInitialHazards,
  createInitialVitals,
  spawnZombieOutbreakNest,
} from './shipHazards';
import { getRoomById } from './shipLayout';
import { getVentById } from './vents';
import { getBrainSpecialtyForJob, pickBalancedBotJob } from './jobs';
import type { CrewJobId, MeetingState, PlayerRole, PlayerState, RoomId } from './types';

function makePlayer(
  id: string,
  name: string,
  colorId: string,
  x: number,
  y: number,
  isBot: boolean,
  job?: CrewJobId
): PlayerState {
  return {
    id,
    name,
    colorId,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 0,
    roomId: null,
    emote: null,
    emoteUntil: 0,
    isMoving: false,
    isBot,
    ...(job ? { job } : {}),
    credits: 60,
    vitals: createInitialVitals(),
  };
}

test('findShipPath finds valid collision-free paths across the ship', () => {
  const lounge = getRoomById('lounge')!;
  const helm = getRoomById('helm')!;
  const mainEngine = getRoomById('main_engine')!;

  const toHelm = findShipPath(lounge.waypointX, lounge.waypointY, helm.waypointX, helm.waypointY);
  assert.ok(toHelm.length >= 2, 'Expected valid path from lounge to helm');
  for (const pt of toHelm) {
    assert.equal(isPositionClear(pt.x, pt.y, 12), true, `Waypoint (${pt.x},${pt.y}) overlaps obstacle`);
  }

  const toEngine = findShipPath(lounge.waypointX, lounge.waypointY, mainEngine.waypointX, mainEngine.waypointY);
  assert.ok(toEngine.length >= 2, 'Expected valid path from lounge to main_engine');
});

test('howManyBotsShouldYield and howManyBotsToAdd keep bots yielding to real humans', () => {
  assert.equal(MIN_CREW_WITH_BOTS, 9);
  // 1 human -> 8 bots fill room to 9
  assert.equal(howManyBotsToAdd(1, 0), 8);
  assert.equal(howManyBotsToAdd(1, 8), 0);
  // 0 humans -> never add bots
  assert.equal(howManyBotsToAdd(0, 0), 0);

  // Human #2 joining 1 human + 8 bots -> 1 bot yields so total stays 9
  assert.equal(howManyBotsShouldYield(1, 8), 1);
  // Human #9 joining 8 humans + 1 bot -> last bot yields (9 real humans)
  assert.equal(howManyBotsShouldYield(8, 1), 1);
  // Edge case: 15 humans + 1 bot -> 1 bot yields!
  assert.equal(howManyBotsShouldYield(15, 1), 1);
  // 9 humans + 0 bots -> 0 bots to yield
  assert.equal(howManyBotsShouldYield(9, 0), 0);
});

test('pickBotIdentity chooses unique names and colors when available', () => {
  const existing = [
    makePlayer('h1', 'Minh', 'sky', 2150, 1750, false),
    makePlayer('b1', 'Linh', 'coral', 2150, 1750, true),
  ];
  const picked = pickBotIdentity(existing, createSeededRng(7));
  assert.notEqual(picked.name, 'Minh');
  assert.notEqual(picked.name, 'Linh');
  assert.notEqual(picked.colorId, 'sky');
  assert.notEqual(picked.colorId, 'coral');
});

test('tickCrewBots spreads multiple AI bots across distinct repair faults and moves them', () => {
  const now = 10000;
  const lounge = getRoomById('lounge')!;
  const players = new Map<string, PlayerState>([
    ['b1', makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true, 'electrician')],
    ['b2', makePlayer('b2', 'Linh', 'coral', lounge.waypointX + 40, lounge.waypointY, true, 'mechanic')],
  ]);
  const brains = new Map([
    ['b1', { ...createBotBrain('b1', lounge.waypointX, lounge.waypointY, now, createSeededRng(1), true, 'repair'), nextThinkAt: now }],
    ['b2', { ...createBotBrain('b2', lounge.waypointX + 40, lounge.waypointY, now, createSeededRng(2), true, 'repair'), nextThinkAt: now }],
  ]);
  const repairs = createRepairRound(now, { roundNumber: 1, count: 4, rng: createSeededRng(3) });
  const baseHz = createInitialHazards(now);
  const hazards = { ...baseHz, resources: { ...baseHz.resources, spareParts: 4 } };

  const actions = tickCrewBots(brains, players, repairs, hazards, now + 50, 0.14, createSeededRng(4));
  const b1 = brains.get('b1')!;
  const b2 = brains.get('b2')!;

  assert.equal(b1.goalKind, 'repair');
  assert.equal(b2.goalKind, 'repair');
  assert.notEqual(b1.targetId, b2.targetId, 'Bots should coordinate on different repair stations');
  assert.ok(actions.some((a) => a.type === 'move' && a.botId === 'b1'));
  assert.ok(actions.some((a) => a.type === 'move' && a.botId === 'b2'));
});

test('tickBotMeetingVotes stops impostor bots from voting fellow impostors', () => {
  const players = new Map<string, PlayerState>([
    ['imp1', makePlayer('imp1', 'Minh', 'sky', 2150, 1450, true)],
    ['imp2', makePlayer('imp2', 'Linh', 'coral', 2190, 1450, true)],
    ['crew1', makePlayer('crew1', 'Huy', 'amber', 2230, 1450, false)],
  ]);
  const brains = new Map([
    ['imp1', createBotBrain('imp1', 2150, 1450, 0, createSeededRng(1))],
  ]);
  const roles = new Map<string, PlayerRole>([
    ['imp1', 'impostor'],
    ['imp2', 'impostor'],
    ['crew1', 'crew'],
  ]);
  const meeting: MeetingState = {
    active: true,
    reporterId: 'crew1',
    reporterName: 'Huy',
    victimName: 'Trang',
    bodyRoomId: 'lounge',
    startedAt: 0,
    endsAt: 35000,
    votes: {},
  };

  // Run with rng always returning 0 so vote fires immediately after 3.5s
  const actions = tickBotMeetingVotes(brains, players, meeting, roles, 10000, () => 0);
  const vote = actions.find((a) => a.type === 'cast_vote');
  assert.ok(vote && vote.type === 'cast_vote');
  assert.equal(vote.targetId, 'crew1');
});

test('createBotBrain with immediateThink disperses bots right after voting ends', () => {
  const now = 50000;
  const players = new Map<string, PlayerState>([
    ['b1', makePlayer('b1', 'Minh', 'sky', 2150, 1450, true, 'electrician')],
  ]);
  const brain = createBotBrain('b1', 2150, 1450, now, createSeededRng(10), true);
  assert.equal(brain.nextThinkAt, now);
  const brains = new Map([['b1', brain]]);
  const repairs = createRepairRound(now, { roundNumber: 1, count: 3, rng: createSeededRng(11) });
  const hazards = createInitialHazards(now);

  const actions = tickCrewBots(brains, players, repairs, hazards, now, 0.16, createSeededRng(12));
  assert.notEqual(brain.goalKind, 'idle');
  assert.ok(actions.some((a) => a.type === 'move' && a.botId === 'b1'));
});

test('impostor AI trapped in a locked room emits vent_travel', () => {
  const now = 60000;
  const diningVent = getVentById('vent_dining')!;
  const imp = makePlayer('imp1', 'Minh', 'coral', diningVent.x, diningVent.y, true);
  imp.roomId = 'dining';
  const players = new Map<string, PlayerState>([['imp1', imp]]);
  const brains = new Map([
    ['imp1', createBotBrain('imp1', imp.x, imp.y, now, createSeededRng(3), true)],
  ]);
  const repairs = createRepairRound(now, { roundNumber: 1, count: 2, rng: createSeededRng(4) });
  const hazards = createInitialHazards(now);
  const actions = tickCrewBots(brains, players, repairs, hazards, now, 0.14, createSeededRng(5), {
    roles: new Map<string, PlayerRole>([['imp1', 'impostor']]),
    deadBodies: [],
    doorLocks: {
      dining: { roomId: 'dining', closed: true, closedUntil: now + 10000, cooldownUntil: now + 20000 },
    },
    closedRooms: new Set(['dining']),
    emergency: null,
    emergencyCooldownUntil: now + 30000,
    killCooldowns: new Map([['imp1', now + 20000]]),
    lastVentAt: new Map(),
    meeting: null,
    matchEnded: false,
  });

  const ventAction = actions.find((a) => a.type === 'vent_travel');
  assert.ok(ventAction && ventAction.type === 'vent_travel');
  assert.equal(ventAction.fromVentId, 'vent_dining');
});

test('crew AI gathers raw resources from supply_dock / asteroid_collector and refines ore', () => {
  const now = 70000;
  const lounge = getRoomById('lounge')!;
  const noRepairs = {
    ...createRepairRound(now, { roundNumber: 1, count: 1, rng: createSeededRng(1) }),
    tasks: [],
    status: 'completed' as const,
  };

  // Start at 0 resources -> miner bot should pick collect_asteroid mission
  const players1 = new Map<string, PlayerState>([
    ['b1', makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true, 'miner')],
  ]);
  const brains1 = new Map([
    ['b1', createBotBrain('b1', lounge.waypointX, lounge.waypointY, now, createSeededRng(2), true)],
  ]);
  const hzEmpty = createInitialHazards(now);
  tickCrewBots(brains1, players1, noRepairs, hzEmpty, now, 0.14, createSeededRng(3));
  assert.equal(brains1.get('b1')!.goalKind, 'mission');
  assert.equal(brains1.get('b1')!.targetRoomId, 'asteroid_collector');

  // With rawOre >= 1 and 0 crystals/oil -> refinery_worker bot should route to ore_refinery
  const players2 = new Map<string, PlayerState>([
    ['b2', makePlayer('b2', 'Linh', 'coral', lounge.waypointX, lounge.waypointY, true, 'refinery_worker')],
  ]);
  const brains2 = new Map([
    ['b2', createBotBrain('b2', lounge.waypointX, lounge.waypointY, now, createSeededRng(4), true)],
  ]);
  const hzWithOre = {
    ...hzEmpty,
    supplyShipReadyAt: now + 60000,
    resources: { ...hzEmpty.resources, rawOre: 2 },
  };
  tickCrewBots(brains2, players2, noRepairs, hzWithOre, now, 0.14, createSeededRng(5));
  assert.equal(brains2.get('b2')!.goalKind, 'mission');
  assert.equal(brains2.get('b2')!.targetRoomId, 'ore_refinery');
});

test('zombie mode AI prepares gear during prep and targets highest-level nest during outbreak', () => {
  const now = 100000;
  const lounge = getRoomById('lounge')!;
  const noRepairs = {
    ...createRepairRound(now, { roundNumber: 1, count: 1, rng: createSeededRng(1) }),
    tasks: [],
    status: 'completed' as const,
  };
  const zombieCtx = {
    roles: new Map<string, PlayerRole>([['b1', 'crew']]),
    deadBodies: [],
    doorLocks: {},
    closedRooms: new Set<RoomId>(),
    emergency: null,
    emergencyCooldownUntil: 0,
    killCooldowns: new Map(),
    lastVentAt: new Map(),
    meeting: null,
    matchEnded: false,
    gameMode: 'zombie' as const,
  };

  // During 3-min prep with refined resources -> bot crafts a weapon (laser_rifle or plasma_sprayer)
  const bot1 = makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true, 'patroller');
  bot1.inventory = [];
  const brains1 = new Map([['b1', createBotBrain('b1', bot1.x, bot1.y, now, createSeededRng(2), true, 'defense')]]);
  let hzPrep = createInitialHazards(now, 'zombie');
  hzPrep = {
    ...hzPrep,
    ammoCount: 6,
    resources: { rawOre: 2, crystals: 3, engineOil: 2, supplyCrates: 2, rations: 2, medkits: 2 },
  };
  const prepActions = tickCrewBots(brains1, new Map([['b1', bot1]]), noRepairs, hzPrep, now, 0.14, createSeededRng(3), zombieCtx);
  assert.ok(
    prepActions.some((a) => a.type === 'craft_item' && (a.itemType === 'laser_rifle' || a.itemType === 'plasma_sprayer')),
    'Expected zombie prep bot to craft an anti-zombie weapon'
  );

  // During active outbreak with Lv.2 and Lv.8 nests while armed -> bot prioritizes highest-level nest (Lv.8)
  const armedBot = makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true, 'patroller');
  armedBot.inventory = addOrRefillInventoryItem([], 'laser_rifle', now).inventory;
  const brains2 = new Map([['b1', createBotBrain('b1', armedBot.x, armedBot.y, now, createSeededRng(4), true, 'defense')]]);
  let hzOutbreak = spawnZombieOutbreakNest(hzPrep, now, 2, { rng: createSeededRng(5), revealed: true }).state;
  const bigSpawn = spawnZombieOutbreakNest(hzOutbreak, now, 8, { rng: createSeededRng(9), revealed: true });
  hzOutbreak = bigSpawn.state;
  assert.ok(ZOMBIE_INITIAL_NEST_LEVEL === 5 && bigSpawn.spawnedNest);

  tickCrewBots(brains2, new Map([['b1', armedBot]]), noRepairs, hzOutbreak, now, 0.14, createSeededRng(6), zombieCtx);
  assert.equal(brains2.get('b1')!.goalKind, 'spray_nest');
  assert.equal(brains2.get('b1')!.targetId, bigSpawn.spawnedNest.id);
});

test('zombie mode targets 11 players and spreads bots without dogpiling asteroid_collector', () => {
  assert.equal(ZOMBIE_MIN_CREW_WITH_BOTS, 11);
  assert.equal(getTargetCrewCount('zombie'), 11);
  assert.equal(getTargetCrewCount('classic'), 9);
  assert.equal(howManyBotsToAdd(1, 0, getTargetCrewCount('zombie')), 10);
  assert.equal(howManyBotsShouldYield(1, 10, getTargetCrewCount('zombie')), 1);

  const now = 200000;
  const lounge = getRoomById('lounge')!;
  const noRepairs = {
    ...createRepairRound(now, { roundNumber: 1, count: 1, rng: createSeededRng(1) }),
    tasks: [],
    status: 'completed' as const,
  };
  const hzEmpty = createInitialHazards(now, 'zombie');
  const players = new Map<string, PlayerState>();
  const brains = new Map();
  const roles = new Map<string, PlayerRole>();
  for (let i = 0; i < 10; i++) {
    const id = `b${i}`;
    const job = pickBalancedBotJob(players.values());
    players.set(id, makePlayer(id, `Bot${i}`, 'sky', lounge.waypointX + (i % 5) * 12, lounge.waypointY, true, job));
    brains.set(id, createBotBrain(id, lounge.waypointX, lounge.waypointY, now, createSeededRng(10 + i), true, getBrainSpecialtyForJob(job) ?? pickBalancedSpecialty(i)));
    roles.set(id, 'crew');
  }

  tickCrewBots(brains, players, noRepairs, hzEmpty, now, 0.14, createSeededRng(7), {
    roles,
    deadBodies: [],
    doorLocks: {},
    closedRooms: new Set<RoomId>(),
    emergency: null,
    emergencyCooldownUntil: 0,
    killCooldowns: new Map(),
    lastVentAt: new Map(),
    meeting: null,
    matchEnded: false,
    gameMode: 'zombie',
  });

  let asteroidCount = 0;
  const distinctRooms = new Set<string>();
  for (const b of brains.values()) {
    if (b.targetRoomId === 'asteroid_collector') asteroidCount++;
    if (b.targetRoomId) distinctRooms.add(b.targetRoomId);
  }
  assert.ok(asteroidCount <= 2, `Too many bots dogpiled asteroid_collector: ${asteroidCount}`);
  assert.ok(distinctRooms.size >= 4, `Bots should spread across at least 4 rooms, got ${distinctRooms.size}`);
});

test('bots drop non-essential missions to repair broken stations when repair timer is critical', () => {
  const now = 300000;
  const lounge = getRoomById('lounge')!;
  const players = new Map<string, PlayerState>([
    ['b1', makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true, 'electrician')],
  ]);
  const brain = createBotBrain('b1', lounge.waypointX, lounge.waypointY, now, createSeededRng(1), true, 'repair');
  // Simulate bot currently doing a gathering mission
  brain.goalKind = 'mission';
  brain.targetRoomId = 'asteroid_collector';
  brain.targetId = 'mis_asteroid_collector';
  const brains = new Map([['b1', brain]]);

  // Active repair round with only 20 seconds left!
  const urgentRepairs = {
    ...createRepairRound(now - 220000, { roundNumber: 1, count: 2, rng: createSeededRng(5) }),
    endsAt: now + 20_000,
    status: 'active' as const,
  };
  const baseHz = createInitialHazards(now, 'zombie');
  const hz = { ...baseHz, resources: { ...baseHz.resources, spareParts: 2 } };
  tickCrewBots(brains, players, urgentRepairs, hz, now, 0.14, createSeededRng(2), {
    roles: new Map<string, PlayerRole>([['b1', 'crew']]),
    deadBodies: [],
    doorLocks: {},
    closedRooms: new Set<RoomId>(),
    emergency: null,
    emergencyCooldownUntil: 0,
    killCooldowns: new Map(),
    lastVentAt: new Map(),
    meeting: null,
    matchEnded: false,
    gameMode: 'zombie',
  });

  assert.equal(brain.goalKind, 'repair');
  assert.ok(brain.targetId && urgentRepairs.tasks.some((t) => t.stationId === brain.targetId));
});

test('bots never report dead bodies in zombie or survival modes', () => {
  const lounge = getRoomById('lounge')!;
  const now = 50_000;
  const players = new Map<string, PlayerState>([
    ['b1', makePlayer('b1', 'Bot 1', 'cyan', lounge.waypointX, lounge.waypointY, true)],
  ]);
  const deadBody = {
    id: 'body_1',
    victimId: 'victim_1',
    victimName: 'Nạn nhân',
    colorId: 'rose',
    x: lounge.waypointX + 12,
    y: lounge.waypointY,
    roomId: 'lounge' as RoomId,
    killedAt: now - 2000,
  };
  const repairs = createRepairRound(now, { roundNumber: 1, count: 0, rng: createSeededRng(1) });
  for (const mode of ['zombie', 'survival'] as const) {
    const brain = createBotBrain('b1', lounge.waypointX, lounge.waypointY, now - 5000, createSeededRng(1), true, 'support');
    brain.nextThinkAt = 0;
    const hz = createInitialHazards(now, mode);
    const actions = tickCrewBots(
      new Map([['b1', brain]]),
      players,
      repairs,
      hz,
      now,
      0.14,
      createSeededRng(1),
      {
        roles: new Map<string, PlayerRole>([['b1', 'crew']]),
        deadBodies: [deadBody],
        doorLocks: {},
        closedRooms: new Set<RoomId>(),
        emergency: null,
        emergencyCooldownUntil: 0,
        killCooldowns: new Map(),
        lastVentAt: new Map(),
        meeting: null,
        matchEnded: false,
        gameMode: mode,
      }
    );
    assert.equal(actions.some((a) => a.type === 'report_body'), false);
  }
});

test('bots prioritize ore_refinery or asteroid_collector when ship suffers powerOutage with no engineOil', () => {
  const lounge = getRoomById('lounge')!;
  const now = 60_000;
  const players = new Map<string, PlayerState>([
    ['b1', makePlayer('b1', 'Bot 1', 'cyan', lounge.waypointX, lounge.waypointY, true, 'refinery_worker')],
  ]);
  const brain = createBotBrain('b1', lounge.waypointX, lounge.waypointY, now - 5000, createSeededRng(3), true, 'support');
  brain.nextThinkAt = 0;
  const repairs = { ...createRepairRound(now, { roundNumber: 1, count: 0, rng: createSeededRng(1) }), status: 'completed' as const };
  const hz = {
    ...createInitialHazards(now, 'survival'),
    powerLevel: 0,
    powerOutage: true,
    resources: { rawOre: 2, crystals: 0, engineOil: 0, supplyCrates: 0, rations: 0, medkits: 0 },
  };
  tickCrewBots(new Map([['b1', brain]]), players, repairs, hz, now, 0.14, createSeededRng(3), {
    roles: new Map<string, PlayerRole>([['b1', 'crew']]),
    deadBodies: [],
    doorLocks: {},
    closedRooms: new Set<RoomId>(),
    emergency: null,
    emergencyCooldownUntil: 0,
    killCooldowns: new Map(),
    lastVentAt: new Map(),
    meeting: null,
    matchEnded: false,
    gameMode: 'survival',
  });
  assert.equal(brain.goalKind, 'mission');
  assert.equal(brain.targetRoomId, 'ore_refinery');
});

test('pickBalancedBotJob distributes core specialist roles before duplicating', () => {
  const roster: PlayerState[] = [];
  const assigned: CrewJobId[] = [];
  for (let i = 0; i < 8; i++) {
    const job = pickBalancedBotJob(roster);
    assigned.push(job);
    roster.push(makePlayer(`b${i}`, `Bot${i}`, 'sky', 0, 0, true, job));
  }
  assert.equal(new Set(assigned).size, 8);
  assert.ok(assigned.includes('doctor'));
  assert.ok(assigned.includes('electrician'));
  assert.ok(assigned.includes('mechanic'));
  assert.ok(assigned.includes('chef'));
  assert.ok(assigned.includes('miner'));
  assert.ok(assigned.includes('refinery_worker'));
});

test('non-specialist AI bots cannot repair unrelated stations, weld hull breaches, or run other jobs missions', () => {
  const now = 500_000;
  const lounge = getRoomById('lounge')!;
  const chef = makePlayer('chef1', 'Chef', 'amber', lounge.waypointX, lounge.waypointY, true, 'chef');
  const chefBrain = createBotBrain('chef1', chef.x, chef.y, now, createSeededRng(1), true, 'support');
  const repairs = {
    ...createRepairRound(now, { roundNumber: 1, count: 1, rng: createSeededRng(2) }),
    tasks: [
      {
        stationId: 'st_main_engine',
        roomId: 'main_engine' as RoomId,
        type: 'wires' as const,
        title: 'Lò phản ứng',
        seed: 1,
        fixed: false,
      },
    ],
    status: 'active' as const,
  };
  const hzWithBreach = {
    ...createInitialHazards(now, 'survival'),
    hullBreaches: [
      {
        id: 'br_1',
        roomId: 'cargo_bay' as RoomId,
        x: lounge.waypointX + 10,
        y: lounge.waypointY,
        createdAt: now,
        source: 'asteroid' as const,
      },
    ],
  };

  tickCrewBots(new Map([['chef1', chefBrain]]), new Map([['chef1', chef]]), repairs, hzWithBreach, now, 0.14, createSeededRng(3), {
    roles: new Map<string, PlayerRole>([['chef1', 'crew']]),
    deadBodies: [],
    doorLocks: {},
    closedRooms: new Set<RoomId>(),
    emergency: { active: true, stationId: 'st_main_engine', roomId: 'main_engine' as RoomId, startedAt: now, endsAt: now + 60_000, label: 'Lò phản ứng' },
    emergencyCooldownUntil: 0,
    killCooldowns: new Map(),
    lastVentAt: new Map(),
    meeting: null,
    matchEnded: false,
    gameMode: 'survival',
  });

  assert.notEqual(chefBrain.goalKind, 'repair', 'Chef bot must NOT be sent to repair main_engine');
  assert.notEqual(chefBrain.goalKind, 'weld_breach', 'Chef bot must NOT weld hull breaches');
  assert.notEqual(chefBrain.goalKind, 'scan_map', 'Chef bot must NOT scan map_room');
  if (chefBrain.goalKind === 'mission') {
    const allowedCommonRooms = new Set<RoomId>(['lounge', 'restroom', 'dorm', 'sleep_bay', 'career_hall']);
    assert.ok(
      chefBrain.targetRoomId === 'dining' ||
        (chefBrain.targetRoomId !== null && allowedCommonRooms.has(chefBrain.targetRoomId)),
      `Chef bot may only run dining or 0-job common room mission, got ${chefBrain.targetRoomId}`
    );
  }
});

test('hungry non-chef bot buys food at dining instead of cooking, and urgent bladder bot uses restroom', () => {
  const now = 600_000;
  const lounge = getRoomById('lounge')!;
  const noRepairs = {
    ...createRepairRound(now, { roundNumber: 1, count: 0, rng: createSeededRng(1) }),
    tasks: [],
    status: 'completed' as const,
  };
  const baseHz = createInitialHazards(now, 'survival');
  const hz = { ...baseHz, resources: { ...baseHz.resources, cookedMeals: 3 } };

  const hungryBot = makePlayer('doc1', 'Doc', 'mint', lounge.waypointX, lounge.waypointY, true, 'doctor');
  hungryBot.credits = 60;
  hungryBot.vitals = { ...createInitialVitals(), hunger: 20, bladder: 90 };
  const docBrain = createBotBrain('doc1', hungryBot.x, hungryBot.y, now, createSeededRng(2), true, 'medical');
  tickCrewBots(new Map([['doc1', docBrain]]), new Map([['doc1', hungryBot]]), noRepairs, hz, now, 0.14, createSeededRng(3));
  assert.equal(docBrain.goalKind, 'buy_food');
  assert.equal(docBrain.targetRoomId, 'dining');

  // With 0 cookedMeals, hungry non-chef must NOT route to buy_food at an empty canteen
  const hungryNoFoodBrain = createBotBrain('doc1', hungryBot.x, hungryBot.y, now, createSeededRng(2), true, 'medical');
  tickCrewBots(new Map([['doc1', hungryNoFoodBrain]]), new Map([['doc1', hungryBot]]), noRepairs, baseHz, now, 0.14, createSeededRng(3));
  assert.notEqual(hungryNoFoodBrain.goalKind, 'buy_food');

  // With 0 spareParts, electrician must NOT route to repair
  const elec = makePlayer('eng0', 'Eng0', 'sky', lounge.waypointX, lounge.waypointY, true, 'electrician');
  const elecBrain = createBotBrain('eng0', elec.x, elec.y, now, createSeededRng(6), true, 'repair');
  const brokenRound = createRepairRound(now, { roundNumber: 1, count: 2, rng: createSeededRng(7) });
  tickCrewBots(new Map([['eng0', elecBrain]]), new Map([['eng0', elec]]), brokenRound, baseHz, now, 0.14, createSeededRng(8));
  assert.notEqual(elecBrain.goalKind, 'repair');

  const wcBot = makePlayer('eng1', 'Eng', 'sky', lounge.waypointX, lounge.waypointY, true, 'electrician');
  wcBot.vitals = { ...createInitialVitals(), hunger: 90, bladder: 12 };
  const wcBrain = createBotBrain('eng1', wcBot.x, wcBot.y, now, createSeededRng(4), true, 'repair');
  tickCrewBots(new Map([['eng1', wcBrain]]), new Map([['eng1', wcBot]]), noRepairs, hz, now, 0.14, createSeededRng(5));
  assert.equal(wcBrain.goalKind, 'restroom');
  assert.equal(wcBrain.targetRoomId, 'restroom');
});

test('AI doctor never self-examines at medbay or crafts med_injector to preserve medkits for patients', () => {
  const now = 700_000;
  const medbay = getRoomById('medbay')!;
  const noRepairs = {
    ...createRepairRound(now, { roundNumber: 1, count: 0, rng: createSeededRng(10) }),
    tasks: [],
    status: 'completed' as const,
  };
  const baseHz = createInitialHazards(now, 'survival');
  const hz = { ...baseHz, resources: { ...baseHz.resources, medkits: 5, supplyCrates: 2, rations: 5 } };

  const doc = makePlayer('doc_self', 'BS Minh', 'mint', medbay.waypointX, medbay.waypointY, true, 'doctor');
  doc.vitals = { ...createInitialVitals(), hp: 30, hunger: 90, stamina: 90, bladder: 90 };

  for (let i = 0; i < 12; i++) {
    const brain = createBotBrain('doc_self', doc.x, doc.y, now + i * 1000, createSeededRng(20 + i), true, 'medical');
    const actions = tickCrewBots(
      new Map([['doc_self', brain]]),
      new Map([['doc_self', doc]]),
      noRepairs,
      hz,
      now + i * 1000,
      0.14,
      createSeededRng(30 + i)
    );
    assert.notEqual(brain.targetRoomId, 'medbay', 'AI doctor must not queue self-heal medbay mission');
    assert.notEqual(brain.targetId, 'mis_medbay_heal', 'AI doctor must not pick mis_medbay_heal');
    assert.equal(
      actions.some((a) => a.type === 'craft_item' && a.itemType === 'med_injector'),
      false,
      'AI doctor must not craft med_injector using ship medkits for itself'
    );
  }
});

test('during oxygen crisis, bots prioritize welding breaches and refilling O2 ahead of sleeping or medbay healing', () => {
  const now = 800_000;
  const lounge = getRoomById('lounge')!;
  const noRepairs = {
    ...createRepairRound(now, { roundNumber: 1, count: 0, rng: createSeededRng(1) }),
    tasks: [],
    status: 'completed' as const,
  };
  const chef = makePlayer('c1', 'Chef', 'amber', lounge.waypointX, lounge.waypointY, true, 'chef');
  chef.vitals = { ...createInitialVitals(), hp: 30, hunger: 90, stamina: 90, bladder: 90, isSleeping: true };
  const doc = makePlayer('d1', 'Doc', 'mint', lounge.waypointX + 20, lounge.waypointY, true, 'patroller');
  doc.vitals = { ...createInitialVitals(), hp: 32, hunger: 90, stamina: 90, bladder: 90 };

  const brains = new Map<string, ReturnType<typeof createBotBrain>>([
    ['c1', { ...createBotBrain('c1', chef.x, chef.y, now, createSeededRng(2), true, 'support'), goalKind: 'sleep' }],
    ['d1', { ...createBotBrain('d1', doc.x, doc.y, now, createSeededRng(3), true, 'defense'), goalKind: 'patrol' }],
  ]);

  const baseHz = createInitialHazards(now, 'survival');
  const lowO2Hz = {
    ...baseHz,
    oxygenLevel: 24,
    hullBreaches: [
      { id: 'br_o2', roomId: 'cargo_bay' as RoomId, x: lounge.waypointX + 30, y: lounge.waypointY, createdAt: now, source: 'asteroid' as const },
    ],
    resources: { ...baseHz.resources, spareParts: 0 },
  };

  const actions = tickCrewBots(
    brains,
    new Map([
      ['c1', chef],
      ['d1', doc],
    ]),
    noRepairs,
    lowO2Hz,
    now,
    0.14,
    createSeededRng(4)
  );

  assert.ok(actions.some((a) => a.type === 'sleep' && a.botId === 'c1' && a.sleeping === false), 'sleeping bot must wake during low O2');
  const goals = [brains.get('c1')!.goalKind, brains.get('d1')!.goalKind];
  const rooms = [brains.get('c1')!.targetRoomId, brains.get('d1')!.targetRoomId];
  assert.ok(goals.includes('weld_breach'), `expected one bot to seal the hull breach draining O2, got ${goals.join(',')}`);
  assert.ok(
    rooms.includes('zen_oxygen') || rooms.includes('hydroponics'),
    `expected one bot to refill O2 at zen_oxygen or hydroponics, got ${rooms.join(',')}`
  );
});

test('findClearFollowPoint returns a walkable spot outside corners when player hugs a room wall', () => {
  const lounge = getRoomById('lounge')!;
  const cornerX = lounge.x + 24;
  const cornerY = lounge.y + 24;
  // Prefer an angle aiming directly into the top-left corner wall
  const spot = findClearFollowPoint(cornerX, cornerY, (-3 * Math.PI) / 4, 72);
  assert.ok(
    isPositionClear(spot.x, spot.y),
    `expected clear follow spot outside corner wall, got (${spot.x}, ${spot.y})`
  );
});
