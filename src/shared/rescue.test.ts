import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CANTEEN_MENU,
  CREW_JOB_LIST,
  INITIAL_CREDITS,
  canBuyCanteenItem,
  canJobDoMission,
  canJobRepair,
  canJobWeldBreach,
  computeWorkSalary,
  getJobAsteroidOreBonus,
  getJobPowerDrainMul,
  getJobRepairBonusSec,
  getJobSpeedMul,
  getJobVisionMul,
  isValidJobId,
} from './jobs';
import {
  CARRY_RANGE,
  DOCTOR_REVIVE_HP,
  DOCTOR_TREAT_DURATION_SEC,
  DOWNED_REVIVE_HP,
  DUO_CARRY_SPEED_MUL,
  REQUIRED_CARRIERS,
  SOLO_CARRY_SPEED_MUL,
  TREAT_DURATION_SEC,
  canJoinCarry,
  canTreatDowned,
  computeCarriedPosition,
  getCarrySpeedMultiplier,
  getReviveHp,
  getTreatDurationSec,
  shouldEnterDownedInsteadOfTeleport,
} from './rescue';
import { ROOMS } from './shipLayout';

test('non-classic modes enter downed state instead of teleporting to medbay', () => {
  assert.equal(shouldEnterDownedInsteadOfTeleport('classic'), false);
  assert.equal(shouldEnterDownedInsteadOfTeleport('survival'), true);
  assert.equal(shouldEnterDownedInsteadOfTeleport('zombie'), true);
});

test('carrying a downed player enforces 2 distinct nearby living carriers', () => {
  assert.equal(REQUIRED_CARRIERS, 2);
  const downed = { id: 'p0', isDead: false, isDowned: true, x: 500, y: 500, carrierIds: [] as string[] };
  const r1 = { id: 'p1', isDead: false, isDowned: false, x: 520, y: 510 };
  const r2 = { id: 'p2', isDead: false, isDowned: false, x: 480, y: 505 };
  const r3 = { id: 'p3', isDead: false, isDowned: false, x: 500, y: 510 };
  const far = { id: 'p4', isDead: false, isDowned: false, x: 500 + CARRY_RANGE + 60, y: 500 };

  assert.equal(canJoinCarry(downed, downed).ok, false);
  assert.equal(canJoinCarry(far, downed).ok, false);
  assert.equal(canJoinCarry(r1, downed).ok, true);

  downed.carrierIds = ['p1'];
  assert.equal(canJoinCarry(r1, downed).ok, false);
  assert.equal(canJoinCarry(r2, downed).ok, true);
  assert.deepEqual(computeCarriedPosition([r1]), { x: 520, y: 510 });
  assert.equal(getCarrySpeedMultiplier(1), SOLO_CARRY_SPEED_MUL);
  assert.equal(getCarrySpeedMultiplier(2), DUO_CARRY_SPEED_MUL);
  assert.ok(SOLO_CARRY_SPEED_MUL < DUO_CARRY_SPEED_MUL);

  downed.carrierIds = ['p1', 'p2'];
  assert.equal(canJoinCarry(r3, downed).ok, false);
  assert.deepEqual(computeCarriedPosition([r1, r2]), { x: 500, y: 507.5 });
});

test('downed player can only be treated inside medbay and doctor boosts recovery', () => {
  const rescuer = { id: 'p1', isDead: false, isDowned: false, roomId: 'lounge' as const, x: 100, y: 100 };
  const downedOutside = { id: 'p2', isDead: false, isDowned: true, roomId: 'lounge' as const, x: 110, y: 100 };
  assert.equal(canTreatDowned(rescuer, downedOutside).ok, false);

  const rescuerMed = { ...rescuer, roomId: 'medbay' as const };
  const downedMed = { ...downedOutside, roomId: 'medbay' as const };
  assert.equal(canTreatDowned(rescuerMed, downedMed).ok, true);

  assert.equal(getReviveHp('doctor'), DOCTOR_REVIVE_HP);
  assert.equal(getReviveHp('patroller'), DOWNED_REVIVE_HP);
  assert.equal(getTreatDurationSec('doctor'), DOCTOR_TREAT_DURATION_SEC);
  assert.equal(getTreatDurationSec('electrician'), TREAT_DURATION_SEC);
});

test('career_hall room exists with 26 jobs (0-1 per room), salary economy, and canteen menu', () => {
  assert.equal(ROOMS.some((r) => r.id === 'career_hall'), true);
  assert.equal(CREW_JOB_LIST.length, 26);
  const usedRooms = new Set<string>();
  const roomIds = new Set(ROOMS.map((r) => r.id));
  for (const job of CREW_JOB_LIST) {
    assert.equal(isValidJobId(job.id), true);
    assert.equal(roomIds.has(job.homeRoomId), true, `Unknown homeRoomId: ${job.homeRoomId}`);
    assert.equal(usedRooms.has(job.homeRoomId), false, `Duplicate homeRoomId: ${job.homeRoomId}`);
    usedRooms.add(job.homeRoomId);
    assert.ok(job.baseSalary > 0);
  }
  assert.equal(isValidJobId('invalid_job'), false);
  assert.ok(getJobSpeedMul('patroller') > 1);
  assert.ok(getJobVisionMul('radar_scanner') > 1.2);
  assert.ok(getJobPowerDrainMul('electrician') < 1);
  assert.ok(getJobRepairBonusSec('mechanic') >= 4);
  assert.equal(getJobAsteroidOreBonus('asteroid_breaker'), 1);

  // Salary pays more when working inside assigned home room
  const homePay = computeWorkSalary('doctor', 'medbay', 18);
  const awayPay = computeWorkSalary('doctor', 'dining', 18);
  assert.ok(homePay > awayPay, `Expected homePay (${homePay}) > awayPay (${awayPay})`);

  // Canteen purchase validation (requires cookedMeals / medkits stock too)
  assert.ok(CANTEEN_MENU.length >= 6);
  const cheap = CANTEEN_MENU[0]!;
  assert.equal(canBuyCanteenItem(INITIAL_CREDITS, cheap.id, { cookedMeals: 0, medkits: 0 }).ok, false);
  assert.equal(canBuyCanteenItem(INITIAL_CREDITS, cheap.id, { cookedMeals: 0, medkits: 0 }).missingStock, 'cookedMeals');
  assert.equal(canBuyCanteenItem(INITIAL_CREDITS, cheap.id, { cookedMeals: 1, medkits: 0 }).ok, true);
  assert.equal(canBuyCanteenItem(INITIAL_CREDITS, 'med_tonic', { cookedMeals: 5, medkits: 0 }).ok, false);
  assert.equal(canBuyCanteenItem(INITIAL_CREDITS, 'med_tonic', { cookedMeals: 5, medkits: 0 }).missingStock, 'medkits');
  assert.equal(canBuyCanteenItem(INITIAL_CREDITS, 'med_tonic', { cookedMeals: 5, medkits: 1 }).ok, true);
  assert.equal(canBuyCanteenItem(0, cheap.id, { cookedMeals: 5, medkits: 5 }).ok, false);
  assert.equal(canBuyCanteenItem(999, 'missing_item').ok, false);
});

test('strict job specialty locks block unqualified jobs from repairing, welding, missions, and medical treatment', () => {
  // Repairs: technicians allowed; non-technicians blocked outside their home room
  assert.equal(canJobRepair('electrician', 'lounge').ok, true);
  assert.equal(canJobRepair('mechanic', 'dining').ok, true);
  assert.equal(canJobRepair('chef', 'dining').ok, true); // room specialist
  assert.equal(canJobRepair('chef', 'lounge').ok, false);
  assert.equal(canJobRepair(undefined, 'lounge').ok, false);

  // Welding: only structural/electrical technicians
  assert.equal(canJobWeldBreach('mechanic').ok, true);
  assert.equal(canJobWeldBreach('electrician').ok, true);
  assert.equal(canJobWeldBreach('doctor').ok, false);
  assert.equal(canJobWeldBreach(undefined).ok, false);

  // Missions: 0-job rooms open to all; work rooms require exact matching job
  assert.equal(canJobDoMission(undefined, 'restroom').ok, true);
  assert.equal(canJobDoMission('chef', 'lounge').ok, true);
  assert.equal(canJobDoMission('chef', 'dining').ok, true);
  assert.equal(canJobDoMission('doctor', 'dining').ok, false);
  assert.equal(canJobDoMission('patroller', 'bio_lab').ok, false);
  assert.equal(canJobDoMission('biologist', 'bio_lab').ok, true);

  // Doctor-only treatment when requireDoctor = true, plus medkit requirement
  const nonDoc = { id: 'p1', isDead: false, isDowned: false, roomId: 'medbay' as const, x: 100, y: 100, job: 'chef' as const };
  const doc = { ...nonDoc, job: 'doctor' as const };
  const downed = { id: 'p2', isDead: false, isDowned: true, roomId: 'medbay' as const, x: 110, y: 100 };
  assert.equal(canTreatDowned(nonDoc, downed, undefined, true, 1).ok, false);
  assert.equal(canTreatDowned(doc, downed, undefined, true, 0).ok, false);
  assert.equal(canTreatDowned(doc, downed, undefined, true, 1).ok, true);
});
