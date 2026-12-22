import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  advanceCampaignProgress,
  assignSubRoles,
  buildShipDrone,
  canPlayerUseVent,
  canRescuedCrewJoin,
  canSabotageCctv,
  createInitialVoyageState,
  damageCampaignBoss,
  getMoraleSpeedMultiplier,
  tickPlayerMorale,
  upgradeShipDrone,
} from './voyageSystems';
import { VENTS, canUseVentTravel, getConnectedVents } from './vents';
import { createInitialVitals } from './shipHazards';
import { MAX_PLAYERS_PER_ROOM, SUIT_COLORS, type PlayerRole, type PlayerState } from './types';

test('32 distinct suit colors and 32 max crew capacity', () => {
  assert.equal(SUIT_COLORS.length, 32);
  assert.equal(new Set(SUIT_COLORS.map((c) => c.id)).size, 32);
  assert.equal(MAX_PLAYERS_PER_ROOM, 32);
  assert.equal(canRescuedCrewJoin(30, MAX_PLAYERS_PER_ROOM), 2);
  assert.equal(canRescuedCrewJoin(32, MAX_PLAYERS_PER_ROOM), 0);
});

test('Morale ticks down during blackout/night/near body and recovers in lounge', () => {
  const base = createInitialVitals();
  const dropped = tickPlayerMorale(base, 'electrical', 10, {
    powerOutage: true,
    nearDeadBody: true,
  });
  assert.ok((dropped.morale ?? 0) < (base.morale ?? 85));

  const healed = tickPlayerMorale({ ...base, morale: 40 }, 'lounge', 10, {});
  assert.ok((healed.morale ?? 0) > 40);

  assert.equal(getMoraleSpeedMultiplier({ ...base, morale: 90 }), 1.07);
  assert.equal(getMoraleSpeedMultiplier({ ...base, morale: 20 }), 0.86);
  assert.equal(getMoraleSpeedMultiplier({ ...base, morale: 60 }), 1);
});

test('Sub-roles allow underground engineer and double agent to vent', () => {
  assert.equal(canPlayerUseVent('impostor', 'normal'), true);
  assert.equal(canPlayerUseVent('crew', 'underground_engineer'), true);
  assert.equal(canPlayerUseVent('crew', 'double_agent'), true);
  assert.equal(canPlayerUseVent('crew', 'normal'), false);

  const roles = new Map<string, PlayerRole>([
    ['p1', 'impostor'],
    ['p2', 'crew'],
    ['p3', 'crew'],
    ['p4', 'crew'],
    ['p5', 'crew'],
    ['p6', 'crew'],
    ['p7', 'crew'],
  ]);
  const subs = assignSubRoles(Array.from(roles.keys()), roles, () => 0);
  const values = Array.from(subs.values());
  assert.ok(values.includes('underground_engineer'));
  assert.ok(values.includes('double_agent'));

  const fromVent = VENTS[0];
  const toVentId = getConnectedVents(fromVent.id)[0].id;
  const actor: PlayerState = {
    id: 'p2',
    name: 'Test',
    colorId: 'sky',
    x: fromVent.x,
    y: fromVent.y,
    vx: 0,
    vy: 0,
    facing: 0,
    roomId: fromVent.roomId,
    emote: null,
    emoteUntil: 0,
    isMoving: false,
  };
  assert.equal(canUseVentTravel(actor, 'crew', fromVent.id, toVentId, false, false, 0, 50_000, 'underground_engineer').ok, true);
  assert.equal(canUseVentTravel(actor, 'crew', fromVent.id, toVentId, false, false, 0, 50_000, 'double_agent').ok, true);
  assert.equal(canUseVentTravel(actor, 'crew', fromVent.id, toVentId, false, false, 0, 50_000, 'normal').ok, false);
});

test('CCTV sabotage requires impostor or double_agent during power outage', () => {
  const voyage = createInitialVoyageState(1000);
  assert.equal(canSabotageCctv('crew', 'normal', true, voyage, 1000).ok, false);
  assert.equal(canSabotageCctv('impostor', 'normal', false, voyage, 1000).ok, false);
  assert.equal(canSabotageCctv('impostor', 'normal', true, voyage, 1000).ok, true);
  assert.equal(canSabotageCctv('crew', 'double_agent', true, voyage, 1000).ok, true);
});

test('Drones can be built and upgraded and campaign boss advances sector', () => {
  const voyage = createInitialVoyageState(1000);
  const resources = { rawOre: 10, crystals: 10, engineOil: 0, supplyCrates: 0, rations: 0, medkits: 0 };
  const built = buildShipDrone(voyage, resources, 'repair', 1000);
  assert.equal(built.ok, true);
  assert.equal(voyage.drones.length, 1);
  assert.equal(voyage.drones[0].level, 1);

  const upgraded = upgradeShipDrone(voyage, resources, 'repair');
  assert.equal(upgraded.ok, true);
  assert.equal(voyage.drones[0].level, 2);

  advanceCampaignProgress(voyage, 120);
  assert.equal(voyage.campaign.bossActive, true);
  const res = damageCampaignBoss(voyage, 999);
  assert.equal(res.defeated, true);
  assert.equal(voyage.campaign.sectorIndex, 1);
  assert.equal(voyage.campaign.planetStopAvailable, true);
});
