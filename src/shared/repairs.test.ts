import assert from 'node:assert/strict';
import test from 'node:test';
import { getRoomAtPoint, isPositionClear } from './physics';
import {
  ALL_FAULT_TYPES,
  NEXT_ROUND_DELAY_SEC,
  REPAIR_STATIONS,
  ROUND_CLEAR_BONUS_SEC,
  createNextRepairRound,
  createRepairRound,
  createSeededRng,
  formatCountdown,
  generateBreakerPuzzle,
  generateFrequencyTarget,
  generateFuseSlots,
  generateKeypadCode,
  generateMemorySequence,
  generateSequenceGrid,
  generateValvePuzzle,
  generateWeldPoints,
  generateWireColors,
  getNearestRepairableTask,
  getNextRoundCountdownMs,
  getNextRoundTotalMs,
  markStationRepaired,
  resolveRoundStatus,
  shouldAutoStartNextRound,
  spawnImpactFaults,
} from './repairs';
import { ROOM_MISSIONS } from './missions';
import { ROOMS } from './shipLayout';
import { PLAYER_RADIUS } from './types';

test('every one of the 24 rooms has 3 to 4 clear walkable repair stations', () => {
  for (const r of ROOMS) {
    const stations = REPAIR_STATIONS.filter((s) => s.roomId === r.id);
    assert.ok(
      stations.length >= 3 && stations.length <= 4,
      `Room ${r.id} (${r.name}) has ${stations.length} stations, expected 3–4`
    );
    for (const st of stations) {
      assert.equal(
        getRoomAtPoint(st.x, st.y),
        st.roomId,
        `Station ${st.id} (${st.x},${st.y}) is outside room ${st.roomId}`
      );
      assert.equal(
        isPositionClear(st.x, st.y, PLAYER_RADIUS),
        true,
        `Station ${st.id} (${st.x},${st.y}) overlaps a solid prop or wall`
      );
    }
    // Check stations in same room aren't stacked right on top of each other
    for (let i = 0; i < stations.length; i++) {
      for (let j = i + 1; j < stations.length; j++) {
        const d = Math.hypot(stations[i].x - stations[j].x, stations[i].y - stations[j].y);
        assert.ok(
          d >= 68,
          `Stations ${stations[i].id} and ${stations[j].id} too close (${Math.round(d)}px)`
        );
      }
    }
  }
});

test('every room has a clear walkable infinite themed mission station inside it', () => {
  assert.equal(ROOM_MISSIONS.length, 24);
  const roomIds = new Set(ROOM_MISSIONS.map((m) => m.roomId));
  assert.equal(roomIds.size, 24);
  for (const m of ROOM_MISSIONS) {
    assert.equal(m.cooldownSec, 0, `Mission ${m.id} should be infinite (cooldownSec = 0)`);
    assert.equal(
      getRoomAtPoint(m.x, m.y),
      m.roomId,
      `Mission ${m.id} (${m.x},${m.y}) is outside room ${m.roomId}`
    );
    assert.equal(
      isPositionClear(m.x, m.y, PLAYER_RADIUS),
      true,
      `Mission ${m.id} (${m.x},${m.y}) overlaps a solid prop or wall`
    );
  }
});

test('createRepairRound generates diverse faults across 10 repair types with starter task in lounge', () => {
  assert.equal(ALL_FAULT_TYPES.length, 10);
  const now = 100000;
  const round = createRepairRound(now, {
    roundNumber: 1,
    durationSec: 180,
    count: 8,
    rng: createSeededRng(42),
  });
  assert.equal(round.status, 'active');
  assert.equal(round.tasks.length, 8);
  assert.equal(round.endsAt, now + 180000);
  assert.equal(round.tasks[0].roomId, 'lounge');
  assert.equal(round.tasks[0].type, 'wires');

  const uniqueTypes = new Set(round.tasks.map((t) => t.type));
  assert.ok(uniqueTypes.size >= 5, `Expected >= 5 distinct fault types, got ${uniqueTypes.size}`);
});

test('spawnImpactFaults adds 5-6 new unbroken faults when asteroid impacts hull', () => {
  const start = 1000;
  const initial = createRepairRound(start, { count: 4, durationSec: 180, rng: createSeededRng(5) });
  const impact5 = spawnImpactFaults(initial, start + 10000, { count: 5, rng: createSeededRng(11) });
  assert.equal(impact5.added.length, 5);
  assert.equal(impact5.round.tasks.filter((t) => !t.fixed).length, 9);
  assert.equal(impact5.added.every((t) => t.fromAsteroid === true), true);

  const impact6 = spawnImpactFaults(impact5.round, start + 20000, { count: 6, rng: createSeededRng(19) });
  assert.equal(impact6.added.length, 6);
  assert.equal(impact6.round.tasks.filter((t) => !t.fixed).length, 15);
});

test('markStationRepaired is idempotent and completes round when all tasks fixed', () => {
  const now = 1000;
  const round = createRepairRound(now, { roundNumber: 1, count: 3, durationSec: 120, rng: createSeededRng(9) });
  const ids = round.tasks.map((t) => t.stationId);

  const r1 = markStationRepaired(round, ids[0], 'An', now + 5000);
  assert.equal(r1.changed, true);
  assert.equal(r1.round.status, 'active');
  assert.equal(r1.round.tasks[0].fixedBy, 'An');

  const dup = markStationRepaired(r1.round, ids[0], 'Bình', now + 6000);
  assert.equal(dup.changed, false);
  assert.equal(dup.round.tasks[0].fixedBy, 'An');

  const r2 = markStationRepaired(r1.round, ids[1], 'Bình', now + 8000);
  const r3 = markStationRepaired(r2.round, ids[2], 'Chi', now + 10000);
  assert.equal(r3.round.status, 'completed');
  assert.equal(r3.round.completedAt, now + 10000);
  assert.equal(r3.round.nextRoundAt, now + 10000 + NEXT_ROUND_DELAY_SEC * 1000);
  assert.equal(r3.round.savedRemainingMs, 110000);
  assert.equal(getNextRoundTotalMs(r3.round), 110000 + ROUND_CLEAR_BONUS_SEC * 1000);
  assert.equal(getNextRoundCountdownMs(r3.round, now + 14000), 6000);
  assert.equal(shouldAutoStartNextRound(r3.round, now + 19999), false);
  assert.equal(shouldAutoStartNextRound(r3.round, now + 20000), true);

  const next = createNextRepairRound(r3.round, now + 20000, { count: 3, rng: createSeededRng(10) });
  assert.equal(next.roundNumber, 2);
  assert.equal(next.status, 'active');
  assert.equal(next.endsAt, now + 20000 + 230000);
  assert.equal(next.durationSec, 230);

  // Verify very low leftover time (<45s) and large accumulated time (>600s) carry over without clamping
  const shortCompleted = { ...r3.round, savedRemainingMs: 5000 };
  const shortNext = createNextRepairRound(shortCompleted, now + 30000, { count: 3, rng: createSeededRng(11) });
  assert.equal(shortNext.endsAt, now + 30000 + 125000);
  assert.equal(shortNext.durationSec, 125);

  const longCompleted = { ...r3.round, savedRemainingMs: 700000 };
  const longNext = createNextRepairRound(longCompleted, now + 40000, { count: 3, rng: createSeededRng(12) });
  assert.equal(longNext.endsAt, now + 40000 + 820000);
  assert.equal(longNext.durationSec, 820);
});

test('resolveRoundStatus fails active round after deadline expires', () => {
  const start = 50000;
  const round = createRepairRound(start, { durationSec: 60, count: 3, rng: createSeededRng(3) });
  assert.equal(resolveRoundStatus(round, start + 59999).status, 'active');
  assert.equal(resolveRoundStatus(round, start + 60000).status, 'failed');
  assert.equal(resolveRoundStatus(round, start + 90000).status, 'failed');
});

test('formatCountdown formats mm:ss accurately', () => {
  assert.equal(formatCountdown(180000), '03:00');
  assert.equal(formatCountdown(59000), '00:59');
  assert.equal(formatCountdown(0), '00:00');
});

test('getNearestRepairableTask finds closest unbroken station in radius', () => {
  const round = createRepairRound(1000, { roundNumber: 1, count: 3, rng: createSeededRng(7) });
  const st = REPAIR_STATIONS.find((s) => s.id === 'rep_lounge_a')!;
  const near = getNearestRepairableTask(st.x + 20, st.y - 10, round);
  assert.ok(near);
  assert.equal(near.station.id, 'rep_lounge_a');
  assert.equal(getNearestRepairableTask(0, 0, round), null);
});

test('all 10 puzzle generators produce valid non-trivial solvable outputs', () => {
  const wires = generateWireColors(123);
  assert.equal(wires.left.length, 4);
  assert.equal(wires.right.every((w, i) => w.id === wires.left[i].id), false);

  const seq = generateSequenceGrid(456);
  assert.deepEqual([...seq].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);

  const brk = generateBreakerPuzzle(789);
  assert.ok(brk.initial.filter((v, i) => v !== brk.target[i]).length >= 3);

  assert.match(generateKeypadCode(321), /^\d{4}$/);

  const freq = generateFrequencyTarget(654);
  assert.ok(freq.startFreq !== freq.targetFreq || freq.startAmp !== freq.targetAmp);

  const valves = generateValvePuzzle(111);
  assert.equal(valves.length, 4);
  assert.equal(valves.every((ang) => ang === 90 || ang === 180 || ang === 270), true);

  const mem = generateMemorySequence(222);
  assert.equal(mem.length, 4);
  assert.equal(mem.every((v) => v >= 0 && v <= 3), true);

  const weld = generateWeldPoints(333);
  assert.equal(weld.length, 4);

  const fuses = generateFuseSlots(444);
  assert.equal(fuses.length, 5);
  assert.equal(fuses.filter((healthy) => !healthy).length, 3);
});
