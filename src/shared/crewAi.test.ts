import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_CREW_WITH_BOTS,
  createBotBrain,
  findShipPath,
  howManyBotsShouldYield,
  howManyBotsToAdd,
  pickBotIdentity,
  tickBotMeetingVotes,
  tickCrewBots,
} from './crewAi';
import { isPositionClear } from './physics';
import { createRepairRound, createSeededRng } from './repairs';
import { createInitialHazards, createInitialVitals } from './shipHazards';
import { getRoomById } from './shipLayout';
import type { MeetingState, PlayerRole, PlayerState } from './types';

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
  const imp = makePlayer('imp1', 'Minh', 'coral', 1920, 1230, true);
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

