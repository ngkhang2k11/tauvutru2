import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ENEMY_MEDBAY_REVIVE_SEC,
  ENEMY_REPAIR_DURATION_SEC,
  MAX_BOARDING_HP,
  NANO_SHIELD_COOLDOWN_MS,
  SHIP_AIRLOCK,
  applyLootFromEnemyRoom,
  applySabotageToEnemyRoom,
  assignFriendlyBoardingSquad,
  dockEnemyShip,
  firePlayerBoardingAttack,
  getUnitHp5,
  isNearAirlock,
  retreatFromBoarding,
  syncVitalsFromHp5,
  tickBoardingSimulation,
} from './boarding';
import { BOARDING_BRIDGE, hasWallFreeLineOfSight, isPositionClear } from './physics';
import { createInitialHazards } from './shipHazards';
import { getRoomById } from './shipLayout';
import type { PlayerState } from './types';

function makePlayer(overrides: Partial<PlayerState> & { id: string; name: string }): PlayerState {
  return {
    colorId: 'sky',
    x: SHIP_AIRLOCK.portalX,
    y: SHIP_AIRLOCK.portalY + 30,
    vx: 0,
    vy: 0,
    facing: 0,
    roomId: 'helm',
    emote: null,
    emoteUntil: 0,
    isMoving: false,
    ...overrides,
  };
}

test('assignFriendlyBoardingSquad keeps stay-behind AI (prioritizing doctor & engineers) on K-8 with 10 HP each', () => {
  const players: PlayerState[] = [
    makePlayer({ id: 'human', name: 'Đội trưởng', isBot: false }),
    makePlayer({ id: 'doc', name: 'Bác sĩ An', isBot: true, job: 'doctor' }),
    makePlayer({ id: 'elec', name: 'Kỹ sư Điện', isBot: true, job: 'electrician' }),
    makePlayer({ id: 'mech', name: 'Thợ máy', isBot: true, job: 'mechanic' }),
    makePlayer({ id: 'pat1', name: 'Tuần tra 1', isBot: true, job: 'patroller' }),
    makePlayer({ id: 'pat2', name: 'Tuần tra 2', isBot: true, job: 'patroller' }),
    makePlayer({ id: 'pat3', name: 'Tuần tra 3', isBot: true, job: 'asteroid_breaker' }),
  ];

  const { stayBehindIds, boarderIds } = assignFriendlyBoardingSquad(players);
  assert.ok(stayBehindIds.length >= 2, 'must keep at least 2 AI behind to maintain K-8');
  assert.ok(stayBehindIds.includes('doc'), 'doctor AI should be prioritized to stay on K-8');
  assert.ok(boarderIds.length >= 2, 'remaining AI should join boarding squad');
  for (const p of players) {
    assert.equal(p.team, 'ally');
    assert.equal(p.shipId, 'k8');
    assert.equal(p.hp5, MAX_BOARDING_HP);
    assert.equal(p.maxHp5, MAX_BOARDING_HP);
    assert.equal(p.vitals?.hp, 100);
  }
});

test('isNearAirlock detects proximity at the ship airlock door', () => {
  assert.equal(isNearAirlock(SHIP_AIRLOCK.portalX, SHIP_AIRLOCK.portalY), true);
  assert.equal(isNearAirlock(SHIP_AIRLOCK.portalX, SHIP_AIRLOCK.portalY + 120), true);
  assert.equal(isNearAirlock(0, 0), false);
});

test('docking, sabotage, loot, and 10-HP firing flow work cleanly', () => {
  const hazards = createInitialHazards(1000);
  const human = makePlayer({
    id: 'human',
    name: 'Đội trưởng',
    isBot: false,
    inventory: [{ id: 'w1', type: 'laser_rifle', name: 'Súng Laser', durability: 5, maxDurability: 5, createdAt: 0 }],
  });
  const bot1 = makePlayer({ id: 'b1', name: 'AI 1', isBot: true, job: 'doctor' });
  const bot2 = makePlayer({ id: 'b2', name: 'AI 2', isBot: true, job: 'electrician' });
  const bot3 = makePlayer({ id: 'b3', name: 'AI 3', isBot: true, job: 'patroller' });

  const { boarding } = dockEnemyShip(hazards, [human, bot1, bot2, bot3], 2000, 'Chiến hạm Hỏa Ngục', 100);
  assert.equal(boarding.active, true);
  assert.equal(boarding.airlockOpen, false);
  assert.equal(boarding.enemyShip?.name, 'Chiến hạm Hỏa Ngục');
  assert.ok((boarding.enemyShip?.crew.length ?? 0) >= 8);
  for (const en of boarding.enemyShip!.crew) {
    assert.equal(en.hp5, MAX_BOARDING_HP);
    assert.equal(en.maxHp5, MAX_BOARDING_HP);
    assert.equal(en.shipId, 'enemy');
  }

  // Sabotage enemy main_engine
  const sab = applySabotageToEnemyRoom(boarding, 'main_engine');
  assert.equal(sab.ok, true);
  assert.equal(boarding.sabotageCount, 1);
  assert.ok(boarding.enemyShip!.sabotagedRooms.includes('main_engine'));
  assert.ok(boarding.enemyShip!.hullHp < 100);

  // Loot enemy cargo_bay
  const prevOre = hazards.resources.rawOre;
  const loot = applyLootFromEnemyRoom(hazards, boarding, 'cargo_bay');
  assert.equal(loot.ok, true);
  assert.ok(hazards.resources.rawOre > prevOre);
  assert.equal(applyLootFromEnemyRoom(hazards, boarding, 'cargo_bay').ok, false);

  // Fire at enemy crew 10 times -> downed at 0/10 HP
  human.shipId = 'enemy';
  const target = boarding.enemyShip!.crew[0];
  target.shipId = 'enemy';
  target.x = human.x + 80;
  target.y = human.y;
  const playersMap = new Map<string, PlayerState>([
    [human.id, human],
    [bot1.id, bot1],
    [bot2.id, bot2],
    [bot3.id, bot3],
  ]);

  let seq = 0;
  const idGen = () => `p_${++seq}`;
  for (let shot = 0; shot < MAX_BOARDING_HP; shot++) {
    target.x = human.x + 80;
    target.y = human.y;
    const expectedHp = MAX_BOARDING_HP - shot - 1;
    const shotNow = 3000 + shot * 2600;
    if (!firePlayerBoardingAttack(boarding, human, 0, idGen, shotNow)) {
      // Magazine empty triggered reload; retry after reload duration
      firePlayerBoardingAttack(boarding, human, 0, idGen, shotNow + 2500);
    }
    for (let step = 0; step < 15; step++) {
      tickBoardingSimulation(hazards, playersMap, shotNow + step * 20, 0.05, idGen);
      if (boarding.projectiles.length === 0) break;
    }
    assert.equal(target.hp5, expectedHp);
  }
  assert.equal(target.hp5, 0);
  assert.equal(target.isDowned, true);
  assert.ok(boarding.enemiesDownedCount >= 1);
});

test('enemy engineer repairs sabotaged rooms, enemy medic revives downed teammate in medbay to 10/10 HP, and counter-boarder crosses open airlock', () => {
  const hazards = createInitialHazards(0);
  const human = makePlayer({ id: 'human', name: 'Chỉ huy', isBot: false, shipId: 'k8', x: 500, y: 500 });
  const { boarding } = dockEnemyShip(hazards, [human], 1000);
  const enemyShip = boarding.enemyShip!;
  const medbay = getRoomById('medbay')!;
  const engine = getRoomById('main_engine')!;

  // Sabotage main_engine and place enemy engineer right at it
  applySabotageToEnemyRoom(boarding, 'main_engine');
  const eng = enemyShip.crew.find((c) => c.role === 'engineer')!;
  eng.x = engine.waypointX;
  eng.y = engine.waypointY;
  eng.roomId = 'main_engine';

  // Down an enemy mate inside enemy medbay and place enemy medic nearby
  const mate = enemyShip.crew.find((c) => c.role === 'defender')!;
  mate.isDowned = true;
  mate.hp5 = 0;
  mate.x = medbay.waypointX;
  mate.y = medbay.waypointY;
  mate.roomId = 'medbay';

  const medic = enemyShip.crew.find((c) => c.role === 'medic')!;
  medic.x = medbay.waypointX + 40;
  medic.y = medbay.waypointY;
  medic.roomId = 'medbay';

  // Put counter-boarder at enemy airlock with airlock OPEN
  boarding.airlockOpen = true;
  const cb = enemyShip.crew.find((c) => c.role === 'counter_boarder')!;
  cb.x = SHIP_AIRLOCK.portalX;
  cb.y = SHIP_AIRLOCK.portalY;

  const map = new Map([[human.id, human]]);
  let seq = 0;
  const totalSec = Math.max(ENEMY_REPAIR_DURATION_SEC, ENEMY_MEDBAY_REVIVE_SEC) + 1.0;
  for (let t = 0; t < totalSec * 5; t++) {
    tickBoardingSimulation(hazards, map, 2000 + t * 200, 0.2, () => `x_${++seq}`);
  }

  assert.equal(enemyShip.sabotagedRooms.includes('main_engine'), false, 'enemy engineer repaired sabotaged room');
  assert.equal(mate.isDowned, false, 'enemy medic revived downed teammate in enemy medbay');
  assert.equal(mate.hp5, MAX_BOARDING_HP, 'revived enemy teammate returns to 10/10 HP');
  assert.equal(cb.shipId, 'k8', 'counter-boarder crossed open airlock onto Tàu K-8');
});

test('nano_shield blocks 1 enemy projectile hit during boarding combat', () => {
  const hazards = createInitialHazards(0);
  const human = makePlayer({
    id: 'human',
    name: 'Hiệp sĩ',
    isBot: false,
    shipId: 'enemy',
    x: 2000,
    y: 2000,
    inventory: [{ id: 'sh1', type: 'nano_shield', name: 'Giáp Nano', durability: 2, maxDurability: 2, createdAt: 0 }],
  });
  const { boarding } = dockEnemyShip(hazards, [human], 1000);
  human.shipId = 'enemy';
  boarding.projectiles.push({
    id: 'ep1',
    shipId: 'enemy',
    team: 'enemy',
    ownerId: 'enemy_1',
    x: human.x - 10,
    y: human.y,
    vx: 200,
    vy: 0,
    color: '#f87171',
    dmg: 1,
    life: 1,
  });

  const tick1 = tickBoardingSimulation(hazards, new Map([[human.id, human]]), 2000, 0.05, () => 'n1');
  assert.equal(human.hp5, MAX_BOARDING_HP, 'nano_shield blocked the first hit');
  assert.equal(tick1.damagedPlayers.length, 0);
  assert.ok((human.nanoShieldReadyAt ?? 0) >= 2000 + NANO_SHIELD_COOLDOWN_MS);
});

test('retreatFromBoarding closes airlock and extracts ALL downed teammates into K-8 medbay', () => {
  const hazards = createInitialHazards(0);
  const human = makePlayer({ id: 'h', name: 'Chỉ huy', isBot: false });
  const downedBot = makePlayer({ id: 'd1', name: 'Đồng đội ngã', isBot: true });
  const { boarding } = dockEnemyShip(hazards, [human, downedBot], 1000);

  boarding.airlockOpen = true;
  human.shipId = 'enemy';
  downedBot.shipId = 'enemy';
  syncVitalsFromHp5(downedBot, 0);
  downedBot.isDowned = true;
  downedBot.x = 500;
  downedBot.y = 500;
  downedBot.roomId = 'main_engine';

  const ret = retreatFromBoarding(boarding, [human, downedBot], 5000);
  assert.equal(boarding.active, false);
  assert.equal(boarding.airlockOpen, false);
  assert.equal(ret.extractedDowned.length, 1);
  assert.equal(downedBot.shipId, 'k8');
  assert.equal(downedBot.roomId, 'medbay');
  assert.equal(human.shipId, 'k8');

  // After medbay revival clears isDowned and restores vitals.hp = 100, getUnitHp5 returns 10 (not stale 0)
  downedBot.isDowned = false;
  downedBot.vitals = { hp: 100, hunger: 100, stamina: 100, antivirusCharges: 3 };
  assert.equal(getUnitHp5(downedBot), MAX_BOARDING_HP);
});

test('friendly boarder AI immediately carries downed ally on enemy ship to airlock, auto-opens it, and crosses back onto K-8', () => {
  const hazards = createInitialHazards(0);
  const human = makePlayer({ id: 'h', name: 'Chỉ huy', isBot: false });
  const rescuer = makePlayer({ id: 'b1', name: 'AI Cứu hộ', isBot: true, job: 'patroller' });
  const { boarding } = dockEnemyShip(hazards, [human, rescuer], 1000);

  // Move both onto the enemy ship near the airlock, close airlock, and down the human
  boarding.airlockOpen = false;
  human.shipId = 'enemy';
  human.x = SHIP_AIRLOCK.portalX;
  human.y = SHIP_AIRLOCK.portalY + 140;
  human.roomId = 'airlock' as any;
  syncVitalsFromHp5(human, 0);
  human.isDowned = true;
  human.carrierIds = [];

  rescuer.shipId = 'enemy';
  rescuer.boardingRole = 'boarder';
  rescuer.x = human.x + 25;
  rescuer.y = human.y;
  rescuer.roomId = 'airlock' as any;

  // Keep enemy crew far away from interrupting the rescue test
  for (const en of boarding.enemyShip!.crew) {
    en.x = 0;
    en.y = 0;
    en.fireCd = 999;
  }

  const playersMap = new Map<string, PlayerState>([
    [human.id, human],
    [rescuer.id, rescuer],
  ]);

  let seq = 0;
  for (let step = 0; step < 30; step++) {
    tickBoardingSimulation(hazards, playersMap, 2000 + step * 200, 0.2, () => `r_${++seq}`);
    if ((human.shipId as string) === 'k8') break;
  }

  assert.equal(boarding.airlockOpen, true, 'rescuer auto-opens airlock if closed');
  assert.equal(human.shipId, 'k8', 'downed player is brought back onto K-8');
  assert.equal(rescuer.shipId, 'k8', 'rescuer crosses back onto K-8 with downed player');
  assert.ok(human.y >= 0 && rescuer.y >= 0, 'both land inside walkable K-8 airlock floor (not negative bridge Y)');
  assert.ok((human.carrierIds ?? []).includes(rescuer.id), 'rescuer keeps carrying player for handoff to K-8 medbay');

  // Verify subsequent ticks do NOT hijack the carrying rescuer back across the bridge onto the enemy ship
  for (let extra = 0; extra < 15; extra++) {
    tickBoardingSimulation(hazards, playersMap, 9000 + extra * 200, 0.2, () => `r_${++seq}`);
  }
  assert.equal(rescuer.shipId, 'k8', 'carrying rescuer stays on K-8 to hand off downed player to medbay');
  assert.equal(human.shipId, 'k8', 'downed player remains on K-8');
  assert.ok((human.carrierIds ?? []).includes(rescuer.id), 'rescuer remains attached on K-8');
});

test('projectiles stop at ship walls and do not damage targets behind walls', () => {
  const hazards = createInitialHazards(0);
  const medbay = getRoomById('medbay')!;
  const shooter = makePlayer({
    id: 'sh',
    name: 'Xạ thủ',
    isBot: false,
    shipId: 'enemy',
    x: medbay.waypointX,
    y: medbay.y + medbay.h - 40,
    inventory: [{ id: 'w1', type: 'laser_rifle', name: 'Súng Laser', durability: 5, maxDurability: 5, createdAt: 0 }],
  });
  const { boarding } = dockEnemyShip(hazards, [shooter], 1000);
  shooter.shipId = 'enemy';

  // Place enemy target strictly outside medbay's solid south wall (void/wall separates them)
  const target = boarding.enemyShip!.crew[0];
  target.shipId = 'enemy';
  target.x = shooter.x;
  target.y = medbay.y + medbay.h + 120;
  target.hp5 = MAX_BOARDING_HP;
  target.isDowned = false;
  target.fireCd = 999;

  assert.equal(hasWallFreeLineOfSight(shooter.x, shooter.y, target.x, target.y, false), false, 'wall blocks line of sight');

  const playersMap = new Map<string, PlayerState>([[shooter.id, shooter]]);
  let seq = 0;
  const idGen = () => `wp_${++seq}`;
  // Fire straight South toward the target across the solid wall
  firePlayerBoardingAttack(boarding, shooter, Math.PI / 2, idGen);
  for (let step = 0; step < 25; step++) {
    tickBoardingSimulation(hazards, playersMap, 2000 + step * 50, 0.05, idGen);
  }
  assert.equal(boarding.projectiles.length, 0, 'projectile stopped at wall and was removed');
  assert.equal(target.hp5, MAX_BOARDING_HP, 'target behind solid wall took zero damage');
});

test('enemy medic heals living injured teammates (not only downed ones)', () => {
  const hazards = createInitialHazards(0);
  const human = makePlayer({ id: 'h', name: 'Chỉ huy', isBot: false, shipId: 'k8', x: 500, y: 500 });
  const { boarding } = dockEnemyShip(hazards, [human], 1000);
  const enemyShip = boarding.enemyShip!;
  const medbay = getRoomById('medbay')!;

  const injured = enemyShip.crew.find((c) => c.role === 'defender')!;
  injured.isDowned = false;
  injured.hp5 = 6;
  injured.treatProgress = 0;
  injured.x = medbay.waypointX;
  injured.y = medbay.waypointY;
  injured.roomId = 'medbay';

  const medic = enemyShip.crew.find((c) => c.role === 'medic')!;
  medic.x = medbay.waypointX + 36;
  medic.y = medbay.waypointY;
  medic.roomId = 'medbay';

  const map = new Map([[human.id, human]]);
  let seq = 0;
  for (let t = 0; t < 16; t++) {
    tickBoardingSimulation(hazards, map, 2000 + t * 200, 0.2, () => `m_${++seq}`);
  }
  assert.ok(injured.hp5 > 6, `expected injured teammate HP to rise above 6, got ${injured.hp5}`);
});

test('boarding bridge is walkable only when allowBoardingBridge is true', () => {
  assert.equal(isPositionClear(BOARDING_BRIDGE.centerX, BOARDING_BRIDGE.crossY, 16, null, false), false);
  assert.equal(isPositionClear(BOARDING_BRIDGE.centerX, BOARDING_BRIDGE.crossY, 16, null, true), true);
  assert.equal(hasWallFreeLineOfSight(BOARDING_BRIDGE.centerX, BOARDING_BRIDGE.maxY - 20, BOARDING_BRIDGE.centerX, BOARDING_BRIDGE.crossY, false), false);
  assert.equal(hasWallFreeLineOfSight(BOARDING_BRIDGE.centerX, BOARDING_BRIDGE.maxY - 20, BOARDING_BRIDGE.centerX, BOARDING_BRIDGE.crossY, true), true);
});

test('assignFriendlyBoardingSquad guarantees at least 1 AI doctor on K-8 even when none existed before war', () => {
  const players: PlayerState[] = [
    makePlayer({ id: 'human', name: 'Chỉ huy', isBot: false }),
    makePlayer({ id: 'b1', name: 'Kỹ sư Điện', isBot: true, job: 'electrician' }),
    makePlayer({ id: 'b2', name: 'Tuần tra 1', isBot: true, job: 'patroller' }),
    makePlayer({ id: 'b3', name: 'Tuần tra 2', isBot: true, job: 'asteroid_breaker' }),
  ];

  const { stayBehindIds, promotedDoctorId } = assignFriendlyBoardingSquad(players);
  assert.ok(promotedDoctorId, 'a living AI must be promoted to doctor when none exists');
  assert.ok(stayBehindIds.includes(promotedDoctorId!), 'promoted AI doctor must stay on K-8');
  const doc = players.find((p) => p.id === promotedDoctorId)!;
  assert.equal(doc.job, 'doctor');
  assert.equal(doc.boardingRole, 'stay_behind');
});

test('wounded friendly boarder AI (<= 3 HP) retreats back across the open bridge to K-8', () => {
  const hazards = createInitialHazards(0);
  const human = makePlayer({ id: 'h', name: 'Chỉ huy', isBot: false });
  const boarder = makePlayer({ id: 'b1', name: 'Lính đổ bộ', isBot: true, job: 'patroller' });
  const { boarding } = dockEnemyShip(hazards, [human, boarder], 1000);

  boarding.airlockOpen = true;
  human.shipId = 'enemy';
  boarder.shipId = 'enemy';
  boarder.boardingRole = 'boarder';
  boarder.x = SHIP_AIRLOCK.portalX;
  boarder.y = SHIP_AIRLOCK.portalY + 40;
  syncVitalsFromHp5(boarder, 2); // critically low HP -> must retreat across bridge!

  for (const en of boarding.enemyShip!.crew) {
    en.x = 0;
    en.y = 0;
    en.fireCd = 999;
  }

  const map = new Map([
    [human.id, human],
    [boarder.id, boarder],
  ]);
  let seq = 0;
  for (let step = 0; step < 30; step++) {
    tickBoardingSimulation(hazards, map, 2000 + step * 200, 0.2, () => `ret_${++seq}`);
    if ((boarder.shipId as string) === 'k8') break;
  }
  assert.equal(boarder.shipId, 'k8', 'wounded boarder retreated across the bridge onto Tàu K-8');
});

test('enemy defender repairs sabotaged room when all enemy engineers are downed', () => {
  const hazards = createInitialHazards(0);
  const human = makePlayer({ id: 'h', name: 'Chỉ huy', isBot: false, shipId: 'k8', x: 500, y: 500 });
  const { boarding } = dockEnemyShip(hazards, [human], 1000);
  const enemyShip = boarding.enemyShip!;
  const engine = getRoomById('main_engine')!;

  // Down every enemy engineer so a defender must step in
  for (const c of enemyShip.crew) {
    if (c.role === 'engineer') {
      c.isDowned = true;
      c.hp5 = 0;
    }
  }
  applySabotageToEnemyRoom(boarding, 'main_engine');
  const def = enemyShip.crew.find((c) => c.role === 'defender' && !c.isDowned)!;
  def.hp5 = MAX_BOARDING_HP;
  def.x = engine.waypointX;
  def.y = engine.waypointY;
  def.roomId = 'main_engine';
  for (const c of enemyShip.crew) {
    if (c.role === 'defender' && c.id !== def.id) c.hp5 = 5;
  }

  const map = new Map([[human.id, human]]);
  let seq = 0;
  for (let t = 0; t < (ENEMY_REPAIR_DURATION_SEC + 1) * 5; t++) {
    tickBoardingSimulation(hazards, map, 2000 + t * 200, 0.2, () => `f_${++seq}`);
  }
  assert.equal(enemyShip.sabotagedRooms.includes('main_engine'), false, 'fallback defender repaired sabotaged room');
});



