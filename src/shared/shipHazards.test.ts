import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HITS_PER_SHIELD_LAYER,
  INITIAL_ANTIVIRUS_CHARGES,
  SUPPLY_SHIP_COOLDOWN_MS,
  advanceShipHazards,
  applyMissionResourceDelta,
  checkMissionResourceCost,
  computeShieldLayers,
  createInitialHazards,
  defeatNearestAsteroid,
  getBladderSpeedMultiplier,
  rechargeShieldLayer,
  spawnIncomingAsteroid,
} from './shipHazards';

test('each shield layer absorbs exactly 2 asteroid hits before breaking', () => {
  assert.equal(HITS_PER_SHIELD_LAYER, 2);
  const now = 10000;
  let hz = createInitialHazards(now);
  assert.equal(hz.shieldLayers, 0);
  assert.equal(hz.shieldHitsLeft, 0);
  assert.equal(hz.ammoCount, 0);
  assert.equal(hz.resources.rawOre, 0);
  assert.equal(hz.resources.crystals, 0);
  assert.equal(hz.resources.engineOil, 0);
  assert.equal(hz.resources.supplyCrates, 0);
  assert.equal(hz.resources.rations, 0);
  assert.equal(hz.resources.cookedMeals, 0);
  assert.equal(hz.resources.spareParts, 0);
  assert.equal(hz.resources.medkits, 0);
  assert.equal(INITIAL_ANTIVIRUS_CHARGES, 0);

  // Drop down to 1 full layer (= 2 hits left)
  hz = { ...hz, shieldHitsLeft: 2, shieldLayers: computeShieldLayers(2), nextAsteroidAt: now + 999999 };

  // Asteroid 1 hits shield -> blocked, still 1 layer active with 1 hit remaining!
  hz = spawnIncomingAsteroid(hz, now).state;
  let tick = advanceShipHazards(hz, hz.asteroids[0].impactAt);
  assert.equal(tick.blocked.length, 1);
  assert.equal(tick.impacted.length, 0);
  assert.equal(tick.state.shieldHitsLeft, 1);
  assert.equal(tick.state.shieldLayers, 1);

  // Asteroid 2 hits same shield -> blocked, layer now shattered (0 layers, 0 hits left)!
  hz = { ...tick.state, nextAsteroidAt: now + 999999 };
  hz = spawnIncomingAsteroid(hz, now + 20000).state;
  tick = advanceShipHazards(hz, hz.asteroids[0].impactAt);
  assert.equal(tick.blocked.length, 1);
  assert.equal(tick.impacted.length, 0);
  assert.equal(tick.state.shieldHitsLeft, 0);
  assert.equal(tick.state.shieldLayers, 0);

  // Asteroid 3 arrives with NO shield -> impacts hull!
  hz = { ...tick.state, nextAsteroidAt: now + 999999 };
  hz = spawnIncomingAsteroid(hz, now + 40000).state;
  tick = advanceShipHazards(hz, hz.asteroids[0].impactAt);
  assert.equal(tick.blocked.length, 0);
  assert.equal(tick.impacted.length, 1);
  assert.equal(tick.state.impactCount, 1);
});

test('rechargeShieldLayer adds 1 full layer (2 blocks) up to max cap', () => {
  let hz = createInitialHazards(0);
  hz = { ...hz, shieldHitsLeft: 0, shieldLayers: 0 };
  hz = rechargeShieldLayer(hz);
  assert.equal(hz.shieldHitsLeft, 2);
  assert.equal(hz.shieldLayers, 1);

  hz = rechargeShieldLayer(hz);
  hz = rechargeShieldLayer(hz);
  hz = rechargeShieldLayer(hz); // capped at maxShieldLayers (3) * 2 = 6
  assert.equal(hz.shieldHitsLeft, 6);
  assert.equal(hz.shieldLayers, 3);
});

test('defeatNearestAsteroid removes closest threat and rewards score', () => {
  let hz = createInitialHazards(0);
  hz = spawnIncomingAsteroid(hz, 1000).state;
  hz = spawnIncomingAsteroid(hz, 5000).state;
  const closestId = hz.asteroids[0].id;
  const res = defeatNearestAsteroid(hz);
  assert.ok(res.defeated);
  assert.equal(res.defeated.id, closestId);
  assert.equal(res.state.asteroids.length, 1);
  assert.equal(res.state.defeatedCount, 1);
  assert.equal(res.state.crewScore, 80);
});

import {
  applyAntivirusSpray,
  applyMissionRewardsToVitals,
  createInitialVitals,
  maybeSpawnOutbreakNest,
  revealAllNests,
  tickOutbreakAndZombies,
  tickPlayerVitals,
} from './shipHazards';
import { createSeededRng } from './repairs';
import { isPositionClear } from './physics';
import { PLAYER_RADIUS } from './types';

test('maybeSpawnOutbreakNest spawns a clear walkable nest + zombie and reveals cleanly', () => {
  const now = 5000;
  let hz = createInitialHazards(now);
  const spawned = maybeSpawnOutbreakNest(hz, now, { force: true, rng: createSeededRng(42) });
  assert.ok(spawned.spawnedNest);
  hz = spawned.state;
  assert.equal(hz.outbreak.active, true);
  assert.equal(hz.outbreak.nests.length, 1);
  assert.equal(hz.outbreak.zombies.length, 1);
  assert.equal(hz.outbreak.nests[0].revealed, false);
  assert.equal(isPositionClear(spawned.spawnedNest.x, spawned.spawnedNest.y, PLAYER_RADIUS), true);

  const rev = revealAllNests(hz);
  assert.equal(rev.revealedCount, 1);
  assert.equal(rev.state.outbreak.nests[0].revealed, true);
});

test('applyAntivirusSpray damages & destroys nests (removing child zombies) and kills zombies', () => {
  const now = 1000;
  let hz = maybeSpawnOutbreakNest(createInitialHazards(now), now, {
    force: true,
    rng: createSeededRng(17),
  }).state;
  const nest = hz.outbreak.nests[0];
  const zombie = hz.outbreak.zombies[0];

  // Out of range check
  const far = applyAntivirusSpray(hz, 0, 0, 'nest', nest.id);
  assert.equal(far.ok, false);

  // Kill zombie first
  const zk = applyAntivirusSpray(hz, zombie.x + 10, zombie.y, 'zombie', zombie.id);
  assert.equal(zk.ok, true);
  if (zk.ok) {
    assert.equal(zk.outcome, 'zombie_killed');
    hz = zk.state;
    assert.equal(hz.outbreak.zombies.length, 0);
    assert.equal(hz.outbreak.active, true); // nest still alive
  }

  // Spray nest 3 times to destroy it and clear outbreak
  for (let i = 0; i < 3; i++) {
    const res = applyAntivirusSpray(hz, nest.x + 10, nest.y, 'nest', nest.id);
    assert.equal(res.ok, true);
    if (res.ok) {
      hz = res.state;
      if (i < 2) {
        assert.equal(res.outcome, 'nest_damaged');
        assert.equal(res.outbreakCleared, false);
      } else {
        assert.equal(res.outcome, 'nest_destroyed');
        assert.equal(res.outbreakCleared, true);
      }
    }
  }
  assert.equal(hz.outbreak.active, false);
  assert.equal(hz.outbreak.eradicatedNests, 1);
});

test('zombies chase and bite nearby players while respecting walkability', () => {
  const now = 1000;
  let hz = maybeSpawnOutbreakNest(createInitialHazards(now), now, {
    force: true,
    rng: createSeededRng(99),
  }).state;
  const z = hz.outbreak.zombies[0];
  const player = {
    id: 'p1',
    name: 'An',
    colorId: 'sky',
    x: z.x + 25,
    y: z.y,
    vx: 0,
    vy: 0,
    facing: 0,
    roomId: z.roomId,
    emote: null,
    emoteUntil: 0,
    isMoving: false,
    vitals: createInitialVitals(),
  };

  const tick = tickOutbreakAndZombies(hz, [player], now + 2000, 1, createSeededRng(5));
  assert.equal(tick.attacks.length, 1);
  assert.equal(tick.attacks[0].playerId, 'p1');
  assert.ok(tick.attacks[0].damage > 0);
});

test('vitals drift under starvation/low O2, trigger respawn at 0 HP, and refill from missions', () => {
  let v = { hp: 100, hunger: 10, stamina: 50, antivirusCharges: 1 };
  v = applyMissionRewardsToVitals(v, 'cook');
  assert.equal(v.hunger, 22); // Chef only gets small tasting bonus (+12), must buy cooked meal for full feast

  // Non-kitchen rooms must not grant free hunger refills
  assert.equal(applyMissionRewardsToVitals({ hp: 100, hunger: 10, stamina: 50, antivirusCharges: 0 }, 'lounge_coffee').hunger, 10);
  assert.equal(applyMissionRewardsToVitals({ hp: 100, hunger: 10, stamina: 50, antivirusCharges: 0 }, 'hydro_harvest').hunger, 10);
  assert.equal(applyMissionRewardsToVitals({ hp: 100, hunger: 10, stamina: 50, antivirusCharges: 0 }, 'sort_cargo').hunger, 10);
  assert.equal(applyMissionRewardsToVitals({ hp: 100, hunger: 10, stamina: 50, antivirusCharges: 0 }, 'sort_cargo').antivirusCharges, 0);

  v = applyMissionRewardsToVitals(v, 'craft_antivirus');
  assert.equal(v.antivirusCharges, 4);

  const dying = { hp: 1, hunger: 0, stamina: 10, antivirusCharges: 0 };
  const res = tickPlayerVitals(dying, 10, true, 1);
  assert.equal(res.needsRespawn, true);
  assert.equal(res.vitals.hp, 75);
  assert.equal(res.vitals.antivirusCharges, 0);
});

test('zero-start supply chain gates downstream missions until collected and refined', () => {
  const t0 = 50000;
  let hz = createInitialHazards(t0);

  // Downstream missions are blocked at start with zero resources
  assert.equal(checkMissionResourceCost(hz, 'refine_ore', t0).ok, false);
  assert.equal(checkMissionResourceCost(hz, 'recharge_shield', t0).ok, false);
  assert.equal(checkMissionResourceCost(hz, 'reactor_boost', t0).ok, false);
  assert.equal(checkMissionResourceCost(hz, 'shoot_asteroids', t0).ok, false);
  assert.equal(checkMissionResourceCost(hz, 'cook', t0).ok, false);
  assert.equal(checkMissionResourceCost(hz, 'heal', t0).ok, false);
  assert.equal(checkMissionResourceCost(hz, 'sort_cargo', t0).ok, false);
  assert.equal(checkMissionResourceCost(hz, 'craft_antivirus', t0).ok, false);

  // Upstream gathering & supply dock are immediately available
  assert.equal(checkMissionResourceCost(hz, 'collect_asteroid', t0).ok, true);
  assert.equal(checkMissionResourceCost(hz, 'receive_supply', t0).ok, true);

  // Collect raw ore -> refine into crystals, oil, and ammo
  hz = applyMissionResourceDelta(hz, 'collect_asteroid', t0);
  assert.ok(hz.resources.rawOre >= 1);
  assert.equal(checkMissionResourceCost(hz, 'refine_ore', t0).ok, true);

  hz = applyMissionResourceDelta(hz, 'refine_ore', t0 + 1000);
  assert.ok(hz.resources.crystals >= 1);
  assert.ok(hz.resources.engineOil >= 1);
  assert.ok((hz.resources.spareParts ?? 0) >= 2);
  assert.ok(hz.ammoCount >= 1);
  assert.equal(checkMissionResourceCost(hz, 'recharge_shield', t0 + 1000).ok, true);
  assert.equal(checkMissionResourceCost(hz, 'reactor_boost', t0 + 1000).ok, true);
  assert.equal(checkMissionResourceCost(hz, 'shoot_asteroids', t0 + 1000).ok, true);

  // Hydroponics grows raw rations (+2) without spawning cooked meals
  hz = applyMissionResourceDelta(hz, 'hydro_harvest', t0 + 1500);
  assert.equal(hz.resources.rations, 2);
  assert.equal(hz.resources.cookedMeals ?? 0, 0);

  // Chef turns 1 ration into +3 cookedMeals
  hz = applyMissionResourceDelta(hz, 'cook', t0 + 1600);
  assert.equal(hz.resources.rations, 1);
  assert.equal(hz.resources.cookedMeals, 3);

  // Robotics bay yields +2 spareParts
  const prevParts = hz.resources.spareParts ?? 0;
  hz = applyMissionResourceDelta(hz, 'assemble_drone', t0 + 1700);
  assert.equal(hz.resources.spareParts, prevParts + 2);

  // Receive supply ship -> enforces cooldown and unlocks cargo/cook/heal
  hz = applyMissionResourceDelta(hz, 'receive_supply', t0 + 2000);
  assert.ok(hz.resources.supplyCrates >= 1);
  assert.ok(hz.resources.rations >= 1);
  assert.ok(hz.resources.medkits >= 1);
  assert.equal(checkMissionResourceCost(hz, 'receive_supply', t0 + 3000).ok, false);
  assert.equal(
    checkMissionResourceCost(hz, 'receive_supply', t0 + 2000 + SUPPLY_SHIP_COOLDOWN_MS).ok,
    true
  );
  assert.equal(checkMissionResourceCost(hz, 'sort_cargo', t0 + 2000).ok, true);
  assert.equal(checkMissionResourceCost(hz, 'cook', t0 + 2000).ok, true);
  assert.equal(checkMissionResourceCost(hz, 'heal', t0 + 2000).ok, true);

  // Opening cargo crate yields +1 spareParts too
  const partsBeforeCargo = hz.resources.spareParts ?? 0;
  hz = applyMissionResourceDelta(hz, 'sort_cargo', t0 + 2100);
  assert.equal(hz.resources.spareParts, partsBeforeCargo + 1);
});

import {
  MAX_NEST_LEVEL,
  ZOMBIE_INITIAL_NEST_LEVEL,
  ZOMBIE_PREP_DURATION_MS,
  getChildNestLevel,
  getNestSpreadIntervalMs,
  getZombieStatsForLevel,
  tickShipPower,
} from './shipHazards';
import { getRoomById } from './shipLayout';

test('zombie mode enforces 3-minute prep, spawns initial Lv.5 nest, levels up, and spreads lower-level nests faster', () => {
  const t0 = 10_000;
  let hz = createInitialHazards(t0, 'zombie');
  assert.equal(ZOMBIE_PREP_DURATION_MS, 3 * 60 * 1000);
  assert.equal(ZOMBIE_INITIAL_NEST_LEVEL, 5);
  assert.equal(MAX_NEST_LEVEL, 10);
  assert.equal(hz.outbreak.started, false);
  assert.equal(hz.outbreak.prepEndsAt, t0 + ZOMBIE_PREP_DURATION_MS);

  // Higher-level nests spread faster and spawn stronger/faster zombies
  assert.ok(getNestSpreadIntervalMs(10) < getNestSpreadIntervalMs(5));
  assert.ok(getNestSpreadIntervalMs(5) < getNestSpreadIntervalMs(1));
  assert.ok(getChildNestLevel(5) < 5 && getChildNestLevel(5) >= 1);
  assert.ok(getChildNestLevel(10) < 10 && getChildNestLevel(10) >= 1);
  assert.ok(getZombieStatsForLevel(10).speed > getZombieStatsForLevel(5).speed);
  assert.ok(getZombieStatsForLevel(10).maxHp > getZombieStatsForLevel(1).maxHp);

  // Before 3 min: outbreak must not start
  const early = tickOutbreakAndZombies(hz, [], t0 + ZOMBIE_PREP_DURATION_MS - 1000, 1, createSeededRng(1), 'zombie');
  assert.equal(early.state.outbreak.nests.length, 0);
  assert.equal(early.state.outbreak.active, false);

  // At 3 min: initial Lv.5 nest spawns with burst of zombies
  const start = tickOutbreakAndZombies(hz, [], t0 + ZOMBIE_PREP_DURATION_MS, 1, createSeededRng(7), 'zombie');
  assert.ok(start.zombiePrepTriggered);
  assert.equal(start.zombiePrepTriggered.level, 5);
  assert.equal(start.state.outbreak.nests.length, 1);
  assert.ok(start.state.outbreak.zombies.length >= 4);
  hz = start.state;

  // Advance past nextLevelUpAt & nextSpreadAt -> nest levels up to 6 and spawns lower-level child nest
  const nest = hz.outbreak.nests[0];
  const jumpTo = Math.max(nest.nextLevelUpAt ?? 0, nest.nextSpreadAt ?? 0) + 100;
  const progressed = tickOutbreakAndZombies(hz, [], jumpTo, 0.5, createSeededRng(11), 'zombie');
  assert.ok((progressed.leveledUpNests?.length ?? 0) >= 1);
  assert.equal(progressed.state.outbreak.nests[0].level, 6);
  assert.ok((progressed.spreadNests?.length ?? 0) >= 1);
  assert.ok(progressed.spreadNests![0].level < 5);

  // High-level multi-HP zombie takes partial damage before dying when hit by laser_rifle (range 200, dmg 2)
  const z = start.state.outbreak.zombies[0];
  assert.equal(z.maxHp, 3); // Lv.5 zombie = 3 HP
  const hit1 = applyAntivirusSpray(start.state, z.x + 170, z.y, 'zombie', z.id, 200, 2);
  assert.equal(hit1.ok, true);
  if (hit1.ok) {
    assert.equal(hit1.outcome, 'zombie_damaged');
    assert.equal(hit1.state.outbreak.zombies.find((it) => it.id === z.id)?.hp, 1);
    const hit2 = applyAntivirusSpray(hit1.state, z.x + 170, z.y, 'zombie', z.id, 200, 2);
    assert.equal(hit2.ok, true);
    if (hit2.ok) assert.equal(hit2.outcome, 'zombie_killed');
  }
});

test('tickShipPower drains to blackout without engineOil and restores power once engineOil is added', () => {
  let hz = createInitialHazards(1000);
  assert.equal(hz.powerLevel, 100);
  assert.equal(hz.powerOutage, false);
  assert.equal(hz.resources.engineOil, 0);

  let turnedOffCount = 0;
  for (let i = 0; i < 60; i++) {
    const t = tickShipPower(hz, 1);
    hz = t.state;
    if (t.turnedOff) turnedOffCount++;
  }
  assert.equal(turnedOffCount, 1);
  assert.equal(hz.powerLevel, 0);
  assert.equal(hz.powerOutage, true);

  // Refine engineOil and verify power recovers and lights turn back on
  hz = { ...hz, resources: { ...hz.resources, engineOil: 2 } };
  let turnedOnCount = 0;
  for (let i = 0; i < 10; i++) {
    const t = tickShipPower(hz, 1);
    hz = t.state;
    if (t.turnedOn) turnedOnCount++;
  }
  assert.equal(turnedOnCount, 1);
  assert.equal(hz.powerOutage, false);
  assert.equal(hz.powerLevel, 100);
});

test('smart zombie AI plans BFS route through doorway into corridor when chasing player in another room or roaming', () => {
  const medbay = getRoomById('medbay')!;
  const lounge = getRoomById('lounge')!;
  let hz = createInitialHazards(1000, 'zombie');
  hz = {
    ...hz,
    outbreak: {
      active: true,
      started: true,
      nests: [],
      eradicatedNests: 0,
      zombiesDefeated: 0,
      zombies: [
        {
          id: 'z_nav_1',
          nestId: 'n1',
          roomId: 'medbay',
          x: medbay.waypointX,
          y: medbay.waypointY,
          facing: 0,
          hp: 2,
          maxHp: 2,
          level: 3,
          speed: 120,
          damage: 10,
          lastAttackAt: 0,
        },
      ],
    },
  };

  // Player in another room far across the ship -> zombie should compute corridor waypoints and move
  const farPlayer = {
    id: 'p1',
    name: 'Test',
    colorId: 'cyan',
    x: lounge.waypointX,
    y: lounge.waypointY,
    vx: 0,
    vy: 0,
    facing: 0,
    isMoving: false,
    roomId: 'lounge' as const,
    emote: null,
    emoteUntil: 0,
  };

  const startX = hz.outbreak.zombies[0].x;
  const startY = hz.outbreak.zombies[0].y;
  const t1 = tickOutbreakAndZombies(hz, [farPlayer], 2000, 1, createSeededRng(3), 'zombie');
  const zAfter = t1.state.outbreak.zombies[0];
  assert.ok(zAfter.targetRoomId && zAfter.targetRoomId !== 'medbay');
  assert.ok(Math.hypot(zAfter.x - startX, zAfter.y - startY) > 40);
});

test('bladder need drains over time, slows player when urgent, and refills in restroom', () => {
  const init = createInitialVitals();
  assert.ok(typeof init.bladder === 'number' && init.bladder > 50);

  const afterTick = tickPlayerVitals(init, 90, true, 10);
  assert.ok((afterTick.vitals.bladder ?? 100) < (init.bladder ?? 100));

  const urgent = { ...init, bladder: 10 };
  assert.ok(getBladderSpeedMultiplier(urgent) < 1);
  assert.equal(getBladderSpeedMultiplier(init), 1);

  const relieved = applyMissionRewardsToVitals(urgent, 'sanitize');
  assert.equal(relieved.bladder, 100);
});
