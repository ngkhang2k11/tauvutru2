import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_CREW_WITH_BOTS,
  ZOMBIE_MIN_CREW_WITH_BOTS,
  createBotBrain,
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
import type { MeetingState, PlayerRole, PlayerState, RoomId } from './types';

function makePlayer(id: string, name: string, colorId: string, x: number, y: number, isBot: boolean): PlayerState {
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
  assert.equal(MIN_CREW_WITH_BOTS, 12);
  // 1 human -> 11 bots fill room to 12/16
  assert.equal(howManyBotsToAdd(1, 0), 11);
  assert.equal(howManyBotsToAdd(1, 11), 0);
  // 0 humans -> never add bots
  assert.equal(howManyBotsToAdd(0, 0), 0);

  // Human #2 joining 1 human + 11 bots -> 1 bot yields so total stays 12/16
  assert.equal(howManyBotsShouldYield(1, 11), 1);
  // Human #12 joining 11 humans + 1 bot -> last bot yields (12 real humans)
  assert.equal(howManyBotsShouldYield(11, 1), 1);
  // Edge case: 15 humans + 1 bot (16/16 full) -> human #16 joins, 1 bot yields!
  assert.equal(howManyBotsShouldYield(15, 1), 1);
  // 12 humans + 0 bots -> 0 bots to yield
  assert.equal(howManyBotsShouldYield(12, 0), 0);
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
    ['b1', makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true)],
    ['b2', makePlayer('b2', 'Linh', 'coral', lounge.waypointX + 40, lounge.waypointY, true)],
  ]);
  const brains = new Map([
    ['b1', { ...createBotBrain('b1', lounge.waypointX, lounge.waypointY, now, createSeededRng(1)), nextThinkAt: now }],
    ['b2', { ...createBotBrain('b2', lounge.waypointX + 40, lounge.waypointY, now, createSeededRng(2)), nextThinkAt: now }],
  ]);
  const repairs = createRepairRound(now, { roundNumber: 1, count: 4, rng: createSeededRng(3) });
  const hazards = createInitialHazards(now);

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
    ['b1', makePlayer('b1', 'Minh', 'sky', 2150, 1450, true)],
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

  // Start at 0 resources -> bot should pick collect_asteroid or receive_supply mission
  const players1 = new Map<string, PlayerState>([
    ['b1', makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true)],
  ]);
  const brains1 = new Map([
    ['b1', createBotBrain('b1', lounge.waypointX, lounge.waypointY, now, createSeededRng(2), true)],
  ]);
  const hzEmpty = createInitialHazards(now);
  tickCrewBots(brains1, players1, noRepairs, hzEmpty, now, 0.14, createSeededRng(3));
  assert.equal(brains1.get('b1')!.goalKind, 'mission');
  assert.ok(
    brains1.get('b1')!.targetRoomId === 'supply_dock' ||
      brains1.get('b1')!.targetRoomId === 'asteroid_collector',
    `Expected supply_dock or asteroid_collector, got ${brains1.get('b1')!.targetRoomId}`
  );

  // With rawOre >= 1 and 0 crystals/oil -> bot should route to ore_refinery
  const players2 = new Map<string, PlayerState>([
    ['b2', makePlayer('b2', 'Linh', 'coral', lounge.waypointX, lounge.waypointY, true)],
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
  const bot1 = makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true);
  bot1.inventory = [];
  const brains1 = new Map([['b1', createBotBrain('b1', bot1.x, bot1.y, now, createSeededRng(2), true)]]);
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
  const armedBot = makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true);
  armedBot.inventory = addOrRefillInventoryItem([], 'laser_rifle', now).inventory;
  const brains2 = new Map([['b1', createBotBrain('b1', armedBot.x, armedBot.y, now, createSeededRng(4), true)]]);
  let hzOutbreak = spawnZombieOutbreakNest(hzPrep, now, 2, { rng: createSeededRng(5), revealed: true }).state;
  const bigSpawn = spawnZombieOutbreakNest(hzOutbreak, now, 8, { rng: createSeededRng(9), revealed: true });
  hzOutbreak = bigSpawn.state;
  assert.ok(ZOMBIE_INITIAL_NEST_LEVEL === 5 && bigSpawn.spawnedNest);

  tickCrewBots(brains2, new Map([['b1', armedBot]]), noRepairs, hzOutbreak, now, 0.14, createSeededRng(6), zombieCtx);
  assert.equal(brains2.get('b1')!.goalKind, 'spray_nest');
  assert.equal(brains2.get('b1')!.targetId, bigSpawn.spawnedNest.id);
});

test('zombie mode targets 14 players and spreads bots without dogpiling asteroid_collector', () => {
  assert.equal(ZOMBIE_MIN_CREW_WITH_BOTS, 14);
  assert.equal(getTargetCrewCount('zombie'), 14);
  assert.equal(getTargetCrewCount('classic'), 12);
  assert.equal(howManyBotsToAdd(1, 0, getTargetCrewCount('zombie')), 13);
  assert.equal(howManyBotsShouldYield(1, 13, getTargetCrewCount('zombie')), 1);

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
    players.set(id, makePlayer(id, `Bot${i}`, 'sky', lounge.waypointX + (i % 5) * 12, lounge.waypointY, true));
    brains.set(id, createBotBrain(id, lounge.waypointX, lounge.waypointY, now, createSeededRng(10 + i), true, pickBalancedSpecialty(i)));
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
    ['b1', makePlayer('b1', 'Minh', 'sky', lounge.waypointX, lounge.waypointY, true)],
  ]);
  const brain = createBotBrain('b1', lounge.waypointX, lounge.waypointY, now, createSeededRng(1), true, 'defense');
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
  const hz = createInitialHazards(now, 'zombie');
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
    ['b1', makePlayer('b1', 'Bot 1', 'cyan', lounge.waypointX, lounge.waypointY, true)],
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





