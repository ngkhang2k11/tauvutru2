import type { ShipHazardState, WaveDefenseState } from './types';

export const WAVE_PREP_MS = 18_000;

export const WAVE_SHIP_NAMES = [
  'Tàu Trinh Sát Đỏ',
  'Chiến Hạm Sói Hoang',
  'Pháo Hạm Bão Cát',
  'Tuần Dương Tinh Vân',
  'Soái Hạm Bóng Tối',
];

export function startWaveDefense(hazards: ShipHazardState, now: number): WaveDefenseState {
  const prevBest = hazards.waveDefense?.bestWave ?? 0;
  const state: WaveDefenseState = {
    active: true,
    wave: 1,
    bestWave: prevBest,
    phase: 'prep',
    nextWaveAt: now + 5_000,
    totalWavesCleared: 0,
    startedAt: now,
  };
  hazards.waveDefense = state;
  return state;
}

export function stopWaveDefense(hazards: ShipHazardState): void {
  if (!hazards.waveDefense) return;
  hazards.waveDefense = {
    ...hazards.waveDefense,
    active: false,
    phase: 'prep',
  };
}

export function getWaveEnemySpec(wave: number): {
  shipName: string;
  maxHullHp: number;
  isBoss: boolean;
  spawnZombieNest: boolean;
  rewardCredits: number;
  rewardScore: number;
} {
  const idx = Math.max(0, wave - 1);
  const isBoss = wave > 0 && wave % 3 === 0;
  return {
    shipName: isBoss
      ? `Soái Hạm Đợt ${wave}`
      : `${WAVE_SHIP_NAMES[idx % WAVE_SHIP_NAMES.length]} · Đợt ${wave}`,
    maxHullHp: Math.min(260, 85 + idx * 25 + (isBoss ? 50 : 0)),
    isBoss,
    spawnZombieNest: wave >= 2 && wave % 2 === 0,
    rewardCredits: 60 + idx * 35,
    rewardScore: 150 + idx * 75,
  };
}

export function markWaveCleared(hazards: ShipHazardState, now: number): {
  clearedWave: number;
  nextWave: number;
  rewardCredits: number;
  rewardScore: number;
} {
  const wd = hazards.waveDefense ?? startWaveDefense(hazards, now);
  const clearedWave = wd.wave;
  const spec = getWaveEnemySpec(clearedWave);
  wd.totalWavesCleared += 1;
  wd.bestWave = Math.max(wd.bestWave, clearedWave);
  wd.wave += 1;
  wd.phase = 'prep';
  wd.nextWaveAt = now + WAVE_PREP_MS;
  hazards.waveDefense = { ...wd };
  return {
    clearedWave,
    nextWave: wd.wave,
    rewardCredits: spec.rewardCredits,
    rewardScore: spec.rewardScore,
  };
}
