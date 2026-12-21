import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeededRng } from './repairs';
import {
  DOOR_AUTO_OPEN_SEC,
  DOOR_COOLDOWN_SEC,
  EMERGENCY_DURATION_SEC,
  ROSTER_LOCK_DURATION_MS,
  applyDoorToggle,
  assignRoles,
  buildPublicSocialState,
  canKillTarget,
  chooseImpostorCount,
  createDeadBody,
  createEmergencySabotage,
  evaluateMatchWinner,
  resolveMeetingVotes,
  startMeetingFromBody,
  tickDoorLocks,
} from './socialDeduction';
import type { DoorLockEntry, PlayerRole, PlayerState, RoomId } from './types';

function makePlayer(id: string, name: string, x: number, y: number, isDead = false): PlayerState {
  return {
    id,
    name,
    colorId: 'sky',
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 0,
    roomId: 'lounge',
    emote: null,
    emoteUntil: 0,
    isMoving: false,
    isDead,
  };
}

test('chooseImpostorCount and assignRoles assign 1-2 impostors based on room size', () => {
  assert.equal(chooseImpostorCount(1), 0);
  assert.equal(chooseImpostorCount(2), 1);
  assert.equal(chooseImpostorCount(6), 1);
  assert.equal(chooseImpostorCount(7), 2);
  assert.equal(chooseImpostorCount(16), 2);

  const ids = Array.from({ length: 12 }, (_, i) => `p${i}`);
  const roles = assignRoles(ids, createSeededRng(42));
  assert.equal(roles.size, 12);
  const imps = [...roles.values()].filter((r) => r === 'impostor').length;
  assert.equal(imps, 2);

  // With 1 human and 11 bots in a 12-player room, human should be impostor far more often than ~16.7%
  const humanSet = new Set(['p0']);
  let humanImpostorCount = 0;
  const trials = 400;
  const rng = createSeededRng(1234);
  for (let t = 0; t < trials; t++) {
    const r = assignRoles(ids, rng, humanSet);
    if (r.get('p0') === 'impostor') humanImpostorCount++;
  }
  const rate = humanImpostorCount / trials;
  assert.ok(rate > 0.5 && rate < 0.85, `Expected weighted human impostor rate ~0.68, got ${rate}`);
});

test('canKillTarget enforces role, range, cooldown, ghost, and fellow-impostor rules', () => {
  const imp1 = makePlayer('i1', 'Sát nhân 1', 100, 100);
  const imp2 = makePlayer('i2', 'Sát nhân 2', 120, 100);
  const crewNear = makePlayer('c1', 'Phi hành gia gần', 160, 100);
  const crewFar = makePlayer('c2', 'Phi hành gia xa', 500, 100);
  const deadCrew = makePlayer('c3', 'Linh hồn', 110, 100, true);
  const roles = new Map<string, PlayerRole>([
    ['i1', 'impostor'],
    ['i2', 'impostor'],
    ['c1', 'crew'],
    ['c2', 'crew'],
    ['c3', 'crew'],
  ]);

  assert.equal(canKillTarget(imp1, crewNear, roles, 0, 1000, false, false), true);
  assert.equal(canKillTarget(imp1, crewFar, roles, 0, 1000, false, false), false);
  assert.equal(canKillTarget(imp1, imp2, roles, 0, 1000, false, false), false);
  assert.equal(canKillTarget(imp1, deadCrew, roles, 0, 1000, false, false), false);
  assert.equal(canKillTarget(crewNear, imp1, roles, 0, 1000, false, false), false);
  assert.equal(canKillTarget(imp1, crewNear, roles, 5000, 1000, false, false), false);
  assert.equal(canKillTarget(imp1, crewNear, roles, 0, 1000, true, false), false);
  assert.equal(canKillTarget(imp1, crewNear, roles, 0, 1000, false, true), false);
});

test('applyDoorToggle and tickDoorLocks enforce 20s per-room cooldown and 12s auto-open', () => {
  const locks: Partial<Record<RoomId, DoorLockEntry>> = {};
  const t0 = 100_000;

  const closeRes = applyDoorToggle(locks, 'medbay', true, t0);
  assert.equal(closeRes.ok, true);
  assert.equal(locks.medbay?.closed, true);
  assert.equal(locks.medbay?.closedUntil, t0 + DOOR_AUTO_OPEN_SEC * 1000);
  assert.equal(locks.medbay?.cooldownUntil, t0 + DOOR_COOLDOWN_SEC * 1000);

  // Other room can be closed independently
  assert.equal(applyDoorToggle(locks, 'helm', true, t0 + 1000).ok, true);

  // Opening medbay early succeeds but preserves 20s close cooldown
  assert.equal(applyDoorToggle(locks, 'medbay', false, t0 + 3000).ok, true);
  assert.equal(locks.medbay?.closed, false);
  assert.equal(applyDoorToggle(locks, 'medbay', true, t0 + 10_000).ok, false);
  assert.equal(applyDoorToggle(locks, 'medbay', true, t0 + DOOR_COOLDOWN_SEC * 1000).ok, true);

  // Auto-open triggers once 12s elapses
  assert.equal(tickDoorLocks(locks, t0 + DOOR_AUTO_OPEN_SEC * 1000 + 1000), true);
  assert.equal(locks.helm?.closed, false);
});

test('createEmergencySabotage creates a 60s urgent sabotage on a clear station', () => {
  const now = 50_000;
  const em = createEmergencySabotage(now, new Set(), createSeededRng(7));
  assert.equal(em.active, true);
  assert.equal(em.endsAt, now + EMERGENCY_DURATION_SEC * 1000);
  assert.ok(em.stationId.length > 0);
});

test('resolveMeetingVotes always ejects top-voted player whether right or wrong', () => {
  const p1 = makePlayer('p1', 'Minh', 0, 0);
  const p2 = makePlayer('p2', 'Linh', 0, 0);
  const p3 = makePlayer('p3', 'Huy', 0, 0);
  const players = new Map<string, PlayerState>([
    ['p1', p1],
    ['p2', p2],
    ['p3', p3],
  ]);
  const roles = new Map<string, PlayerRole>([
    ['p1', 'impostor'],
    ['p2', 'crew'],
    ['p3', 'crew'],
  ]);
  const body = createDeadBody(makePlayer('v1', 'An', 0, 0), 1000, 'a');

  // Wrong vote: majority ejects innocent crewmate p2
  const mWrong = startMeetingFromBody(p3, body, 2000);
  mWrong.votes = { p1: 'p2', p3: 'p2' };
  const resWrong = resolveMeetingVotes(mWrong, players, roles, 10_000);
  assert.equal(resWrong.ejectedId, 'p2');
  assert.equal(resWrong.wasImpostor, false);
  assert.equal(resWrong.remainingImpostors, 1);

  // Right vote: majority ejects impostor p1
  const mRight = startMeetingFromBody(p3, body, 2000);
  mRight.votes = { p2: 'p1', p3: 'p1' };
  const resRight = resolveMeetingVotes(mRight, players, roles, 10_000);
  assert.equal(resRight.ejectedId, 'p1');
  assert.equal(resRight.wasImpostor, true);
  assert.equal(resRight.remainingImpostors, 0);

  // Zero votes skips ejection
  const mEmpty = startMeetingFromBody(p3, body, 2000);
  const resEmpty = resolveMeetingVotes(mEmpty, players, roles, 10_000);
  assert.equal(resEmpty.ejectedId, null);
  assert.equal(resEmpty.reason, 'no_votes');
});

test('evaluateMatchWinner detects crew win, impostor kill win, and emergency expiry win', () => {
  const roles = new Map<string, PlayerRole>([
    ['i1', 'impostor'],
    ['c1', 'crew'],
  ]);

  // Ongoing
  assert.equal(
    evaluateMatchWinner([makePlayer('i1', 'I', 0, 0), makePlayer('c1', 'C', 0, 0)], roles, false, 1000),
    null
  );

  // Crew wins when all impostors dead
  const crewWin = evaluateMatchWinner(
    [makePlayer('i1', 'I', 0, 0, true), makePlayer('c1', 'C', 0, 0, false)],
    roles,
    false,
    1000
  );
  assert.equal(crewWin?.winner, 'crew');
  assert.equal(crewWin?.reason, 'impostors_eliminated');

  // Impostors win when all crew dead
  const impWin = evaluateMatchWinner(
    [makePlayer('i1', 'I', 0, 0, false), makePlayer('c1', 'C', 0, 0, true)],
    roles,
    false,
    1000
  );
  assert.equal(impWin?.winner, 'impostors');
  assert.equal(impWin?.reason, 'crew_eliminated');

  // Impostors win when emergency expires
  const emWin = evaluateMatchWinner(
    [makePlayer('i1', 'I', 0, 0, false), makePlayer('c1', 'C', 0, 0, false)],
    roles,
    true,
    1000
  );
  assert.equal(emWin?.winner, 'impostors');
  assert.equal(emWin?.reason, 'emergency_expired');
});

test('buildPublicSocialState tracks deadIds without exposing secret roles', () => {
  const p1 = makePlayer('i1', 'Minh', 0, 0, false);
  const p2 = makePlayer('c1', 'Linh', 0, 0, true);
  const roles = new Map<string, PlayerRole>([
    ['i1', 'impostor'],
    ['c1', 'crew'],
  ]);
  const pub = buildPublicSocialState(
    {
      deadBodies: [],
      doorLocks: {},
      emergency: null,
      emergencyCooldownUntil: 0,
      meeting: null,
      lastEjection: null,
      matchEnd: null,
    },
    [p1, p2],
    roles,
    {}
  );
  assert.deepEqual(pub.deadIds, ['c1']);
  assert.equal(pub.livingImpostorCount, 1);
  assert.equal(pub.livingCrewCount, 0);
  assert.equal('roles' in pub, false);
});

test('roster lock constant is 5 minutes and public social state exposes rosterLocked fields', () => {
  assert.equal(ROSTER_LOCK_DURATION_MS, 5 * 60 * 1000);
  const p1 = makePlayer('i1', 'Minh', 0, 0, false);
  const roles = new Map<string, PlayerRole>([['i1', 'impostor']]);
  const pub = buildPublicSocialState(
    {
      deadBodies: [],
      doorLocks: {},
      emergency: null,
      emergencyCooldownUntil: 0,
      meeting: null,
      lastEjection: null,
      matchEnd: null,
      rosterLocked: true,
      rosterLockAt: 123456,
    },
    [p1],
    roles,
    {}
  );
  assert.equal(pub.rosterLocked, true);
  assert.equal(pub.rosterLockAt, 123456);
});

import { createInitialHazards, spawnZombieOutbreakNest } from './shipHazards';

test('survival and zombie modes assign zero impostors and evaluate zombie win/loss properly', () => {
  const ids = Array.from({ length: 8 }, (_, i) => `p${i}`);
  const survivalRoles = assignRoles(ids, createSeededRng(1), undefined, undefined, 'survival');
  const zombieRoles = assignRoles(ids, createSeededRng(2), undefined, undefined, 'zombie');
  assert.equal([...survivalRoles.values()].filter((r) => r === 'impostor').length, 0);
  assert.equal([...zombieRoles.values()].filter((r) => r === 'impostor').length, 0);

  // Survival mode never ends with impostors_eliminated even when 0 impostors exist
  const players = [makePlayer('p0', 'An', 0, 0, false), makePlayer('p1', 'Bình', 0, 0, false)];
  const zRoles = new Map<string, PlayerRole>([
    ['p0', 'crew'],
    ['p1', 'crew'],
  ]);
  assert.equal(
    evaluateMatchWinner(players, zRoles, false, 1000, 'survival'),
    null
  );

  // Zombie mode: ongoing during prep & while nests/zombies exist
  const hzPrep = createInitialHazards(1000, 'zombie');
  assert.equal(
    evaluateMatchWinner(players, zRoles, false, 2000, 'zombie', hzPrep.outbreak),
    null
  );

  // Active outbreak with living crew -> ongoing
  const hzActive = spawnZombieOutbreakNest(hzPrep, 2000, 5, { rng: createSeededRng(3) }).state;
  assert.equal(
    evaluateMatchWinner(players, zRoles, false, 3000, 'zombie', hzActive.outbreak),
    null
  );

  // Active outbreak cleared (started=true, 0 nests, 0 zombies) -> crew wins!
  const hzCleared = {
    ...hzActive,
    outbreak: { ...hzActive.outbreak, active: false, started: true, nests: [], zombies: [] },
  };
  const win = evaluateMatchWinner(players, zRoles, false, 4000, 'zombie', hzCleared.outbreak);
  assert.equal(win?.winner, 'crew');
  assert.equal(win?.reason, 'zombies_eradicated');

  // All players dead in zombie mode -> zombies win!
  const allDead = players.map((p) => ({ ...p, isDead: true }));
  const loss = evaluateMatchWinner(allDead, zRoles, false, 5000, 'zombie', hzActive.outbreak);
  assert.equal(loss?.winner, 'zombies');
  assert.equal(loss?.reason, 'zombie_wiped');
});


