import assert from 'node:assert/strict';
import test from 'node:test';
import { isPositionClear } from './physics';
import { ROOMS } from './shipLayout';
import { PLAYER_RADIUS, type PlayerState } from './types';
import {
  VENTS,
  VENT_COOLDOWN_MS,
  VENT_MAP,
  areVentsConnected,
  canUseVentTravel,
  getConnectedVents,
  getVentByRoom,
} from './vents';

function makeActor(id: string, x: number, y: number, isDead = false): PlayerState {
  return {
    id,
    name: 'Actor',
    colorId: 'sky',
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 0,
    roomId: null,
    emote: null,
    emoteUntil: 0,
    isMoving: false,
    isDead,
  };
}

test('every one of the 21 rooms has a clear, walkable vent with bidirectional graph links', () => {
  assert.equal(VENTS.length, ROOMS.length);
  for (const room of ROOMS) {
    const v = getVentByRoom(room.id);
    assert.ok(v, `Missing vent for room ${room.id}`);
    assert.equal(
      isPositionClear(v.x, v.y, PLAYER_RADIUS),
      true,
      `Vent ${v.id} at (${v.x},${v.y}) overlaps obstacle or wall`
    );
    assert.ok(v.connections.length >= 2, `Vent ${v.id} should connect to at least 2 rooms`);
    for (const tid of v.connections) {
      const target = VENT_MAP.get(tid);
      assert.ok(target, `Vent ${v.id} links to missing vent ${tid}`);
      assert.equal(
        areVentsConnected(tid, v.id),
        true,
        `Vent edge ${v.id} <-> ${tid} must be bidirectional`
      );
    }
  }

  // Entire vent graph must be a single connected component
  const visited = new Set<string>([VENTS[0].id]);
  const queue = [VENTS[0].id];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const next of getConnectedVents(cur)) {
      if (!visited.has(next.id)) {
        visited.add(next.id);
        queue.push(next.id);
      }
    }
  }
  assert.equal(visited.size, VENTS.length, 'All 21 vents must be mutually reachable');
});

test('canUseVentTravel restricts vents strictly to living impostors in range with cooldown', () => {
  const from = getVentByRoom('lounge')!;
  const to = getConnectedVents(from.id)[0];
  const disconnected = VENTS.find((v) => v.id !== from.id && !from.connections.includes(v.id))!;

  const imp = makeActor('imp', from.x + 10, from.y);
  const crew = makeActor('crew', from.x + 10, from.y);
  const deadImp = makeActor('dead', from.x + 10, from.y, true);
  const farImp = makeActor('far', from.x + 400, from.y);

  assert.equal(canUseVentTravel(imp, 'impostor', from.id, to.id, false, false, 0, 5000).ok, true);
  assert.equal(canUseVentTravel(crew, 'crew', from.id, to.id, false, false, 0, 5000).ok, false);
  assert.equal(canUseVentTravel(deadImp, 'impostor', from.id, to.id, false, false, 0, 5000).ok, false);
  assert.equal(canUseVentTravel(farImp, 'impostor', from.id, to.id, false, false, 0, 5000).ok, false);
  assert.equal(canUseVentTravel(imp, 'impostor', from.id, disconnected.id, false, false, 0, 5000).ok, false);
  assert.equal(canUseVentTravel(imp, 'impostor', from.id, to.id, true, false, 0, 5000).ok, false);
  assert.equal(canUseVentTravel(imp, 'impostor', from.id, to.id, false, true, 0, 5000).ok, false);
  assert.equal(canUseVentTravel(imp, 'impostor', from.id, to.id, false, false, 5000, 5000 + VENT_COOLDOWN_MS - 1).ok, false);
});
