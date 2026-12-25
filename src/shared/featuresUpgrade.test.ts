import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canEmergencyOverrideDefense,
  createBotBrain,
  isAsteroidEmergency,
  isShieldBelowFull,
  tickCrewBots,
} from './crewAi';
import {
  extinguishCabinFire,
  spawnCabinFire,
  tickCabinFires,
  ventRoomToSuppressFire,
} from './cabinFire';
import {
  awardCareerProgress,
  createDefaultCareerProfile,
  purchaseOrEquipCosmetic,
} from './careerAndCosmetics';
import { getWaveEnemySpec, markWaveCleared, startWaveDefense, stopWaveDefense } from './waveDefense';
import { createInitialHazards, createInitialVitals } from './shipHazards';
import { createRepairRound } from './repairs';
import { getRoomById } from './shipLayout';
import type { PlayerState } from './types';

function makeBot(id: string, job: PlayerState['job']): PlayerState {
  const lounge = getRoomById('lounge')!;
  return {
    id,
    name: id,
    colorId: 'sky',
    x: lounge.waypointX,
    y: lounge.waypointY,
    vx: 0,
    vy: 0,
    facing: 0,
    isMoving: false,
    roomId: 'lounge',
    emote: null,
    emoteUntil: 0,
    isBot: true,
    job,
    credits: 100,
    vitals: createInitialVitals(),
    inventory: [],
    shipId: 'k8',
  };
}

test('AI recognizes asteroid emergency and overrides job lock to charge shields, shoot turret, or dodge at helm', () => {
  const now = 10_000;
  const hazards = createInitialHazards(now);
  hazards.oxygenLevel = 95;
  hazards.shieldHitsLeft = 0;
  hazards.resources = { ...hazards.resources, crystals: 3, rawOre: 3, spareParts: 3 };
  hazards.ammoCount = 8;
  hazards.asteroids = [
    {
      id: 'ast_1',
      label: 'Thiên thạch lớn',
      spawnedAt: now - 5000,
      impactAt: now + 12_000,
      lane: 0,
      size: 'large',
    },
  ];

  assert.equal(isShieldBelowFull(hazards), true);
  assert.equal(isAsteroidEmergency(hazards, now), true);

  const botChef = makeBot('bot_chef', 'chef');
  const botBotanist = makeBot('bot_bot', 'botanist');
  const botGuard = makeBot('bot_guard', 'patroller');

  assert.equal(canEmergencyOverrideDefense(botChef, hazards, 'shields', now), true);
  assert.equal(canEmergencyOverrideDefense(botChef, hazards, 'turret', now), true);
  assert.equal(canEmergencyOverrideDefense(botChef, hazards, 'helm', now), true);

  const brains = new Map([
    [botChef.id, createBotBrain(botChef.id, botChef.x, botChef.y, now, () => 0.1, true, 'support')],
    [botBotanist.id, createBotBrain(botBotanist.id, botBotanist.x, botBotanist.y, now, () => 0.2, true, 'medical')],
    [botGuard.id, createBotBrain(botGuard.id, botGuard.x, botGuard.y, now, () => 0.3, true, 'defense')],
  ]);
  const players = new Map([
    [botChef.id, botChef],
    [botBotanist.id, botBotanist],
    [botGuard.id, botGuard],
  ]);
  const repairs = createRepairRound(now, { roundNumber: 1 });
  repairs.status = 'completed';

  tickCrewBots(brains, players, repairs, hazards, now, 0.2, () => 0.5);
  const chosenRooms = new Set([...brains.values()].map((b) => b.targetRoomId));
  assert.ok(
    chosenRooms.has('shields') || chosenRooms.has('turret') || chosenRooms.has('helm'),
    `expected bots to rush to shields/turret/helm during asteroid emergency, got ${[...chosenRooms].join(', ')}`
  );
  assert.ok(chosenRooms.has('shields'), `expected at least one bot charging shields when depleted, got ${[...chosenRooms].join(', ')}`);
});

test('cabin fires drain O2, escalate/spread, and can be extinguished or vented', () => {
  const now = 5000;
  const hazards = createInitialHazards(now);
  hazards.oxygenLevel = 80;
  const fire = spawnCabinFire(hazards, now, 'main_engine', () => 0.5);
  assert.ok(fire);
  assert.equal(hazards.fires?.length, 1);

  const victim = makeBot('p_victim', 'mechanic');
  victim.x = fire.x;
  victim.y = fire.y;

  const tick = tickCabinFires(hazards, [victim], now + 1000, 1);
  assert.ok(tick.o2Drained > 0);
  assert.ok(hazards.oxygenLevel < 80);
  assert.ok(tick.burnedPlayerIds.includes('p_victim'));

  const ext = extinguishCabinFire(hazards, { fireId: fire.id });
  assert.ok(ext);
  assert.equal(hazards.fires?.length, 0);

  const fire2 = spawnCabinFire(hazards, now + 2000, 'electrical', () => 0.5);
  assert.ok(fire2);
  const prevO2 = hazards.oxygenLevel;
  const ventRes = ventRoomToSuppressFire(hazards, 'electrical');
  assert.equal(ventRes.ok, true);
  assert.equal(ventRes.clearedCount, 1);
  assert.equal(hazards.fires?.length, 0);
  assert.ok(hazards.oxygenLevel < prevO2);
});

test('wave defense escalates enemy hulls, marks boss waves, and tracks cleared waves', () => {
  const hazards = createInitialHazards(0);
  const wd = startWaveDefense(hazards, 1000);
  assert.equal(wd.active, true);
  assert.equal(wd.wave, 1);

  const wave1 = getWaveEnemySpec(1);
  const wave3 = getWaveEnemySpec(3);
  assert.equal(wave1.isBoss, false);
  assert.equal(wave3.isBoss, true);
  assert.ok(wave3.maxHullHp > wave1.maxHullHp);

  const cleared = markWaveCleared(hazards, 10_000);
  assert.equal(cleared.clearedWave, 1);
  assert.equal(cleared.nextWave, 2);
  assert.equal(hazards.waveDefense?.bestWave, 1);

  stopWaveDefense(hazards);
  assert.equal(hazards.waveDefense?.active, false);
});

test('career profile awards progress and purchases/equips mini pets cleanly', () => {
  let profile = createDefaultCareerProfile();
  profile = awardCareerProgress(profile, { asteroidsCleared: 5, firesExtinguished: 2, bestWave: 4 }, 100);
  assert.equal(profile.stats.asteroidsCleared, 5);
  assert.equal(profile.stats.firesExtinguished, 2);
  assert.equal(profile.stats.bestWave, 4);
  assert.equal(profile.coins, 250);

  const buy = purchaseOrEquipCosmetic(profile, 'pet', 'drone_orb');
  assert.equal(buy.ok, true);
  assert.equal(buy.profile.equippedPet, 'drone_orb');
  assert.equal(buy.profile.coins, 130);

  const tooExpensive = purchaseOrEquipCosmetic(buy.profile, 'pet', 'mini_rocket');
  assert.equal(tooExpensive.ok, false);
});
