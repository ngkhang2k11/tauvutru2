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
 * In every mode EXCEPT Classic, hitting 0 HP leaves the player downed in place,
 * requiring 2 players/AI bots to carry them to medbay and treat them.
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
