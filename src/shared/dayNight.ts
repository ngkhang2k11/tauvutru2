import type { DayNightPhase, DayNightState, PlayerVitals, RoomId } from './types';

export const HOURS_PER_DAY = 24;
export const MIN_SLEEP_HOURS_PER_DAY = 6;
/** 1 in-game hour = 8 real seconds (1 full 24h day = 192s ≈ 3.2 minutes). */
export const GAME_HOUR_DURATION_SEC = 8;
/** Sleeping inside a bunk room accumulates ~1 in-game hour per 2.2 real seconds (~13.2s for 6h). */
export const SLEEP_ACCUM_HOURS_PER_REAL_SEC = 1 / 2.2;
export const MAX_SLEEP_HOURS_TODAY = 10;
export const MAX_SLEEP_DEBT_HOURS = 12;

export const DAY_START_HOUR = 6;
export const DUSK_START_HOUR = 18;
export const NIGHT_START_HOUR = 20;
export const DAWN_START_HOUR = 5;

/** Rooms equipped with sleeping bunks/pods where crew & AI can sleep. */
export const SLEEP_ROOMS: readonly RoomId[] = ['dorm', 'sleep_bay'];

export function isSleepRoom(roomId: RoomId | null | undefined): boolean {
  return roomId === 'dorm' || roomId === 'sleep_bay';
}

export function getDayNightPhase(hour: number): DayNightPhase {
  const h = ((hour % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
  if (h >= DAWN_START_HOUR && h < DAY_START_HOUR) return 'dawn';
  if (h >= DAY_START_HOUR && h < DUSK_START_HOUR) return 'day';
  if (h >= DUSK_START_HOUR && h < NIGHT_START_HOUR) return 'dusk';
  return 'night';
}

export function getDayNightPhaseLabel(phase: DayNightPhase): string {
  switch (phase) {
    case 'day':
      return 'Ca Ngày';
    case 'dusk':
      return 'Chiều Tà';
    case 'night':
      return 'Ca Đêm';
    case 'dawn':
      return 'Rạng Đông';
  }
}

export function createInitialDayClock(): DayNightState {
  return {
    dayNumber: 1,
    hour: 7,
    phase: 'day',
  };
}

export function formatDayClock(clock: DayNightState | undefined): string {
  const c = clock ?? createInitialDayClock();
  const h = Math.floor(((c.hour % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY);
  const m = Math.floor((((c.hour % 1) + 1) % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function tickDayClock(
  clock: DayNightState | undefined,
  dtSec: number
): { clock: DayNightState; dayRolledOver: boolean } {
  const prev = clock ?? createInitialDayClock();
  const dt = Math.max(0, Math.min(10, dtSec));
  const rawHour = prev.hour + dt / GAME_HOUR_DURATION_SEC;
  const dayRolledOver = rawHour >= HOURS_PER_DAY;
  const hour = Number((rawHour % HOURS_PER_DAY).toFixed(3));
  const dayNumber = dayRolledOver ? prev.dayNumber + 1 : prev.dayNumber;
  return {
    clock: {
      dayNumber,
      hour,
      phase: getDayNightPhase(hour),
    },
    dayRolledOver,
  };
}

/** Smooth ambient lighting tint alpha for Canvas2D based on current 24h hour. */
export function getDayNightTint(clock: DayNightState | undefined): {
  color: string;
  alpha: number;
} {
  const h = (((clock?.hour ?? 7) % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
  if (h >= 7 && h < 17.5) {
    return { color: 'rgba(15, 23, 42, 0)', alpha: 0 };
  }
  if (h >= 17.5 && h < 20) {
    const t = (h - 17.5) / 2.5;
    return { color: 'rgba(124, 45, 18, 1)', alpha: Math.sin(t * Math.PI) * 0.16 };
  }
  if (h >= 20 || h < 5) {
    // Deep calm night shift — bright enough to walk comfortably, visibly nocturnal
    const nightDist = h >= 20 ? Math.min(1, (h - 20) / 1.5) : Math.min(1, (5 - h) / 1.0);
    return { color: 'rgba(8, 16, 44, 1)', alpha: 0.18 + nightDist * 0.16 };
  }
  // Dawn 05:00..07:00
  const t = (h - 5) / 2;
  return { color: 'rgba(251, 146, 60, 1)', alpha: (1 - t) * 0.13 };
}

/** Determines whether a given bot should take its sleep shift right now (staggered so crew stays active). */
export function isBotSleepShift(botId: string, hour: number): boolean {
  let hash = 0;
  for (let i = 0; i < botId.length; i++) {
    hash = (hash * 31 + botId.charCodeAt(i)) >>> 0;
  }
  const h = ((hour % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
  const shift = hash % 2; // 0 = early night (20:00..02:00), 1 = late night (00:00..06:00)
  if (shift === 0) {
    return h >= 20 || h < 2;
  }
  return h >= 0 && h < 6;
}

export function getSleepHoursToday(vitals: PlayerVitals | undefined): number {
  return vitals?.sleepHoursToday ?? 0;
}

export function getSleepDebtHours(vitals: PlayerVitals | undefined): number {
  return vitals?.sleepDebtHours ?? 0;
}

export function isPlayerFatigued(vitals: PlayerVitals | undefined, clock?: DayNightState): boolean {
  const debt = getSleepDebtHours(vitals);
  const slept = getSleepHoursToday(vitals);
  const h = clock?.hour ?? 7;
  return debt >= 1 || (h >= 22 && slept < MIN_SLEEP_HOURS_PER_DAY);
}

export function getSleepSpeedMultiplier(vitals: PlayerVitals | undefined, clock?: DayNightState): number {
  if (!isPlayerFatigued(vitals, clock)) return 1;
  const debt = getSleepDebtHours(vitals);
  return debt >= 4 ? 0.8 : 0.87;
}

/** Updates a single player's sleep progress & fatigue for dtSec. */
export function tickPlayerSleep(
  vitals: PlayerVitals,
  inSleepRoom: boolean,
  dtSec: number,
  clock: DayNightState,
  dayRolledOver: boolean
): PlayerVitals {
  const dt = Math.max(0, Math.min(5, dtSec));
  let slept = vitals.sleepHoursToday ?? 0;
  let debt = vitals.sleepDebtHours ?? 0;
  let sleeping = Boolean(vitals.isSleeping && inSleepRoom);
  let hp = vitals.hp;
  let stamina = vitals.stamina;

  if (dayRolledOver) {
    if (slept < MIN_SLEEP_HOURS_PER_DAY) {
      debt = Math.min(MAX_SLEEP_DEBT_HOURS, Number((debt + (MIN_SLEEP_HOURS_PER_DAY - slept)).toFixed(2)));
    } else {
      debt = Math.max(0, Number((debt - (slept - MIN_SLEEP_HOURS_PER_DAY)).toFixed(2)));
    }
    slept = 0;
  }

  if (sleeping) {
    const gained = dt * SLEEP_ACCUM_HOURS_PER_REAL_SEC;
    slept = Math.min(MAX_SLEEP_HOURS_TODAY, Number((slept + gained).toFixed(2)));
    if (debt > 0) {
      debt = Math.max(0, Number((debt - gained * 0.85).toFixed(2)));
    }
    hp = Math.min(100, hp + dt * 2.8);
    stamina = Math.min(100, stamina + dt * 7.5);
  } else if (debt >= 1 || (clock.hour >= 22 && slept < MIN_SLEEP_HOURS_PER_DAY)) {
    stamina = Math.max(0, stamina - dt * 1.15);
    if (debt >= 3) {
      hp = Math.max(0, hp - dt * 0.55);
    }
  }

  return {
    ...vitals,
    hp: Math.round(hp * 10) / 10,
    stamina: Math.round(stamina * 10) / 10,
    isSleeping: sleeping,
    sleepHoursToday: slept,
    sleepDebtHours: debt,
  };
}
