import { findShipPath, type PathPoint } from './pathfinding';
import { clampToWalkable, getRoomAtPoint, isPointOnBoardingBridge } from './physics';
import type { GameMode, PlayerState } from './types';

export const REQUIRED_CARRIERS = 2;
export const SOLO_CARRY_SPEED_MUL = 0.56;
export const DUO_CARRY_SPEED_MUL = 0.92;
export const CARRY_RANGE = 115;
export const TREAT_RANGE = 135;
export const TREAT_DURATION_SEC = 3.2;
export const DOCTOR_TREAT_DURATION_SEC = 1.6;
export const DOWNED_REVIVE_HP = 75;
export const DOCTOR_REVIVE_HP = 100;

/**
 * @deprecated All game modes now enter the downed state at 0 HP instead of teleporting.
 * Kept for backwards test compatibility.
 */
export function shouldEnterDownedInsteadOfTeleport(gameMode?: GameMode): boolean {
  return gameMode !== 'classic';
}

export function canJoinCarry(
  rescuer: Pick<PlayerState, 'id' | 'isDead' | 'isDowned' | 'x' | 'y'>,
  target: Pick<PlayerState, 'id' | 'isDead' | 'isDowned' | 'carrierIds' | 'x' | 'y'>,
  maxRange = CARRY_RANGE
): { ok: boolean; reason?: string } {
  if (!target.isDowned || target.isDead) {
    return { ok: false, reason: 'Đồng đội không ở trạng thái kiệt sức.' };
  }
  if (rescuer.id === target.id) {
    return { ok: false, reason: 'Không thể tự khiêng chính mình.' };
  }
  if (rescuer.isDead || rescuer.isDowned) {
    return { ok: false, reason: 'Bạn đang không thể khiêng đồng đội.' };
  }
  const carriers = target.carrierIds ?? [];
  if (carriers.includes(rescuer.id)) {
    return { ok: false, reason: 'Bạn đang khiêng đồng đội này rồi.' };
  }
  if (carriers.length >= REQUIRED_CARRIERS) {
    return { ok: false, reason: 'Đã đủ 2 người khiêng đồng đội này.' };
  }
  const dist = Math.hypot(rescuer.x - target.x, rescuer.y - target.y);
  if (dist > maxRange) {
    return { ok: false, reason: 'Hãy lại gần đồng đội kiệt sức hơn để khiêng.' };
  }
  return { ok: true };
}

export function isInsideMedbayForTreatment(player: Pick<PlayerState, 'roomId'>): boolean {
  return player.roomId === 'medbay';
}

export function canTreatDowned(
  rescuer: Pick<PlayerState, 'id' | 'isDead' | 'isDowned' | 'roomId' | 'x' | 'y' | 'job'>,
  target: Pick<PlayerState, 'id' | 'isDead' | 'isDowned' | 'roomId' | 'x' | 'y'>,
  maxRange = TREAT_RANGE,
  requireDoctor = false,
  medkitsAvailable?: number
): { ok: boolean; reason?: string } {
  if (!target.isDowned || target.isDead) {
    return { ok: false, reason: 'Đồng đội không cần chữa trị.' };
  }
  if (rescuer.isDead || rescuer.isDowned) {
    return { ok: false, reason: 'Bạn đang không thể chữa trị.' };
  }
  if (requireDoctor && rescuer.job !== 'doctor') {
    return {
      ok: false,
      reason: 'Chỉ 🩺 Bác sĩ mới có chuyên môn chữa trị bệnh nhân kiệt sức! Hãy đổi nghề tại Phòng Phân công Nghề [J].',
    };
  }
  if (!isInsideMedbayForTreatment(target)) {
    return { ok: false, reason: 'Cần 2 người khiêng đồng đội vào Phòng Y tế trước khi chữa trị.' };
  }
  if (rescuer.id === target.id) {
    return { ok: false, reason: 'Cần đồng đội hoặc AI hỗ trợ chữa trị.' };
  }
  const dist = Math.hypot(rescuer.x - target.x, rescuer.y - target.y);
  if (dist > maxRange) {
    return { ok: false, reason: 'Hãy lại gần người kiệt sức để chữa trị.' };
  }
  if (typeof medkitsAvailable === 'number' && medkitsAvailable < 1) {
    return {
      ok: false,
      reason: 'Hết Bộ y tế! Cần 🚢 Tiếp tế hoặc 📦 Thủ kho cung cấp Bộ y tế trước khi chữa trị bệnh nhân.',
    };
  }
  return { ok: true };
}

export function getCarrySpeedMultiplier(carrierCount: number): number {
  if (carrierCount <= 0) return 1;
  if (carrierCount === 1) return SOLO_CARRY_SPEED_MUL;
  return DUO_CARRY_SPEED_MUL;
}

export function computeCarriedPosition(
  carriers: Pick<PlayerState, 'x' | 'y'>[]
): { x: number; y: number } | null {
  if (carriers.length < 1) return null;
  let sx = 0;
  let sy = 0;
  for (const c of carriers) {
    sx += c.x;
    sy += c.y;
  }
  return { x: sx / carriers.length, y: sy / carriers.length };
}

export function getReviveHp(rescuerJob?: string): number {
  return rescuerJob === 'doctor' ? DOCTOR_REVIVE_HP : DOWNED_REVIVE_HP;
}

export function getTreatDurationSec(rescuerJob?: string): number {
  return rescuerJob === 'doctor' ? DOCTOR_TREAT_DURATION_SEC : TREAT_DURATION_SEC;
}

export interface RescuePathCache {
  goalX: number;
  goalY: number;
  path: PathPoint[];
  idx: number;
  recalcAt: number;
}

/**
 * Shared BFS-guided step helper for AI rescue bots (used by both p2pHostRoom and server).
 * Returns true if the bot moved and its position should be broadcast.
 */
export function stepRescueBotMove(
  rescuePaths: Map<string, RescuePathCache>,
  bot: PlayerState,
  goalX: number,
  goalY: number,
  speed: number,
  dtSec: number,
  now: number,
  allowBoardingBridge = false
): boolean {
  const directDist = Math.hypot(goalX - bot.x, goalY - bot.y);
  if (directDist <= 14) {
    rescuePaths.delete(bot.id);
    return false;
  }
  if (
    allowBoardingBridge &&
    (isPointOnBoardingBridge(bot.x, bot.y, 0) || isPointOnBoardingBridge(goalX, goalY, 0))
  ) {
    const step = Math.min(directDist, speed * dtSec);
    const nx = bot.x + ((goalX - bot.x) / directDist) * step;
    const ny = bot.y + ((goalY - bot.y) / directDist) * step;
    const clamped = clampToWalkable(nx, ny, bot.x, bot.y, true);
    const moved = Math.hypot(clamped.x - bot.x, clamped.y - bot.y);
    bot.x = clamped.x;
    bot.y = clamped.y;
    bot.vx = ((goalX - bot.x) / directDist) * speed;
    bot.vy = ((goalY - bot.y) / directDist) * speed;
    bot.facing = Math.atan2(goalY - bot.y, goalX - bot.x);
    bot.isMoving = moved > 0.25;
    bot.roomId = getRoomAtPoint(clamped.x, clamped.y);
    return true;
  }
  let cache = rescuePaths.get(bot.id);
  const goalMoved = !cache || Math.hypot(cache.goalX - goalX, cache.goalY - goalY) > 85;
  if (!cache || goalMoved || now >= cache.recalcAt || cache.idx >= cache.path.length) {
    const path = findShipPath(bot.x, bot.y, goalX, goalY);
    cache = {
      goalX,
      goalY,
      path: path.length > 0 ? path : [{ x: goalX, y: goalY }],
      idx: 0,
      recalcAt: now + 1250,
    };
    rescuePaths.set(bot.id, cache);
  }
  while (cache.idx < cache.path.length - 1) {
    const wp = cache.path[cache.idx];
    if (Math.hypot(wp.x - bot.x, wp.y - bot.y) <= 28) {
      cache.idx++;
    } else {
      break;
    }
  }
  const wp = cache.path[cache.idx] ?? { x: goalX, y: goalY };
  const dx = wp.x - bot.x;
  const dy = wp.y - bot.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= 4) {
    cache.idx++;
    return false;
  }
  const step = Math.min(dist, speed * dtSec);
  const nx = bot.x + (dx / dist) * step;
  const ny = bot.y + (dy / dist) * step;
  const clamped = clampToWalkable(nx, ny, bot.x, bot.y, allowBoardingBridge);
  const moved = Math.hypot(clamped.x - bot.x, clamped.y - bot.y);
  if (moved < Math.max(1.2, step * 0.2)) {
    cache.recalcAt = 0;
  }
  bot.x = clamped.x;
  bot.y = clamped.y;
  bot.vx = (dx / dist) * speed;
  bot.vy = (dy / dist) * speed;
  bot.facing = Math.atan2(dy, dx);
  bot.isMoving = moved > 0.25;
  bot.roomId = getRoomAtPoint(clamped.x, clamped.y);
  return true;
}
