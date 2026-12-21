import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GAME_HOUR_DURATION_SEC,
  MIN_SLEEP_HOURS_PER_DAY,
  createInitialDayClock,
  formatDayClock,
  getDayNightPhase,
  isBotSleepShift,
  isPlayerFatigued,
  isSleepRoom,
  tickDayClock,
  tickPlayerSleep,
} from './dayNight';
import { createInitialVitals, tickPlayerVitals } from './shipHazards';

import type { PlayerVitals } from './types';

test('day/night clock advances 24h cycle and rolls over cleanly', () => {
  const start = createInitialDayClock();
  assert.equal(start.dayNumber, 1);
  assert.equal(start.phase, 'day');
  assert.equal(formatDayClock(start), '07:00');

  assert.equal(getDayNightPhase(7), 'day');
  assert.equal(getDayNightPhase(18.5), 'dusk');
  assert.equal(getDayNightPhase(22), 'night');
  assert.equal(getDayNightPhase(2), 'night');
  assert.equal(getDayNightPhase(5.5), 'dawn');

  const nearMidnight = { dayNumber: 1, hour: 23.5, phase: 'night' as const };
  const rolled = tickDayClock(nearMidnight, GAME_HOUR_DURATION_SEC);
  assert.equal(rolled.dayRolledOver, true);
  assert.equal(rolled.clock.dayNumber, 2);
  assert.ok(rolled.clock.hour >= 0 && rolled.clock.hour < 1);
});

test('players accumulate 6h sleep quickly in bunk rooms and accrue sleep debt if skipped', () => {
  assert.equal(isSleepRoom('dorm'), true);
  assert.equal(isSleepRoom('sleep_bay'), true);
  assert.equal(isSleepRoom('helm'), false);

  let v: PlayerVitals = { ...createInitialVitals(), isSleeping: true, hp: 70, stamina: 40 };
  const nightClock = { dayNumber: 1, hour: 22, phase: 'night' as const };
  for (let i = 0; i < 14; i++) {
    v = tickPlayerSleep(v, true, 1, nightClock, false);
  }
  assert.ok((v.sleepHoursToday ?? 0) >= MIN_SLEEP_HOURS_PER_DAY);
  assert.ok(v.hp > 70 && v.stamina > 40);
  assert.equal(isPlayerFatigued(v, nightClock), false);

  // Skipping sleep triggers debt on rollover
  const awake = { ...createInitialVitals(), sleepHoursToday: 1, sleepDebtHours: 0, isSleeping: false };
  const nextDay = tickPlayerSleep(awake, false, 1, { dayNumber: 2, hour: 0.1, phase: 'night' }, true);
  assert.equal(nextDay.sleepHoursToday, 0);
  assert.equal(nextDay.sleepDebtHours, 5);
  assert.equal(isPlayerFatigued(nextDay, { dayNumber: 2, hour: 8, phase: 'day' }), true);
});

test('AI sleep shifts are staggered across early and late night', () => {
  assert.equal(isBotSleepShift('bot_0', 21) || isBotSleepShift('bot_1', 21), true);
  assert.equal(isBotSleepShift('bot_0', 3) || isBotSleepShift('bot_1', 3), true);
});

test('tickPlayerVitals preserves sleep state, hours, and debt', () => {
  const initial: PlayerVitals = {
    ...createInitialVitals(),
    isSleeping: true,
    sleepHoursToday: 2.5,
    sleepDebtHours: 1,
  };
  const ticked = tickPlayerVitals(initial, 95, false, 1);
  assert.equal(ticked.needsRespawn, false);
  assert.equal(ticked.vitals.isSleeping, true);
  assert.equal(ticked.vitals.sleepHoursToday, 2.5);
  assert.equal(ticked.vitals.sleepDebtHours, 1);
});
