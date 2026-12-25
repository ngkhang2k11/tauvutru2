export type PetId = 'none' | 'drone_orb' | 'star_cat' | 'nebula_jelly' | 'mini_rocket';
export type TrailId = 'none' | 'spark' | 'frost' | 'aurora';
export type SuitSkinId = 'standard' | 'gold' | 'neon' | 'starlight';

export interface CosmeticItem<T extends string> {
  id: T;
  name: string;
  desc: string;
  icon: string;
  costCoins: number;
  accent: string;
}

export const PET_CATALOG: CosmeticItem<PetId>[] = [
  { id: 'none', name: 'Không mang', desc: 'Đi một mình.', icon: '—', costCoins: 0, accent: '#64748b' },
  { id: 'drone_orb', name: 'Quả cầu Drone', desc: 'Robot bay mini quay quanh vai bạn.', icon: '🛸', costCoins: 120, accent: '#38bdf8' },
  { id: 'star_cat', name: 'Mèo Sao', desc: 'Chú mèo phi hành gia bay theo bạn.', icon: '🐱', costCoins: 240, accent: '#fbbf24' },
  { id: 'nebula_jelly', name: 'Sứa Tinh Vân', desc: 'Sinh vật phát sáng lơ lửng tím biếc.', icon: '🪼', costCoins: 360, accent: '#c084fc' },
  { id: 'mini_rocket', name: 'Tên lửa Nhí', desc: 'Tàu tí hon phụt tia lửa xanh đi theo.', icon: '🚀', costCoins: 480, accent: '#34d399' },
];

export const TRAIL_CATALOG: CosmeticItem<TrailId>[] = [
  { id: 'none', name: 'Mặc định', desc: 'Không để lại vệt chân.', icon: '—', costCoins: 0, accent: '#64748b' },
  { id: 'spark', name: 'Tia lửa vàng', desc: 'Để lại tia lửa nhỏ khi chạy.', icon: '✨', costCoins: 100, accent: '#facc15' },
  { id: 'frost', name: 'Băng tuyết lam', desc: 'Tinh thể lạnh tan biến sau mỗi bước.', icon: '❄️', costCoins: 180, accent: '#7dd3fc' },
  { id: 'aurora', name: 'Cực quang', desc: 'Dải sáng đa sắc lấp lánh sau gót giày.', icon: '🌈', costCoins: 320, accent: '#a78bfa' },
];

export const SUIT_SKIN_CATALOG: CosmeticItem<SuitSkinId>[] = [
  { id: 'standard', name: 'Tiêu chuẩn K-8', desc: 'Bộ đồ bảo hộ nguyên bản.', icon: '🧑‍🚀', costCoins: 0, accent: '#94a3b8' },
  { id: 'gold', name: 'Viền Hoàng Kim', desc: 'Viền mũ và vai ánh vàng chỉ huy.', icon: '👑', costCoins: 220, accent: '#fbbf24' },
  { id: 'neon', name: 'Neon Đêm', desc: 'Đường phát sáng xanh ngọc nổi bật.', icon: '💠', costCoins: 300, accent: '#22d3ee' },
  { id: 'starlight', name: 'Ánh Sao Vũ Trụ', desc: 'Ánh tím tinh hà quanh bộ đồ.', icon: '🌟', costCoins: 450, accent: '#e879f9' },
];

export interface CareerStats {
  matchesPlayed: number;
  matchesWon: number;
  enemiesDefeated: number;
  asteroidsCleared: number;
  firesExtinguished: number;
  survivorsRescued: number;
  bestWave: number;
  totalCreditsEarned: number;
  rankPoints: number;
}

export interface CareerProfile {
  coins: number;
  stats: CareerStats;
  unlockedPets: PetId[];
  unlockedTrails: TrailId[];
  unlockedSkins: SuitSkinId[];
  equippedPet: PetId;
  equippedTrail: TrailId;
  equippedSkin: SuitSkinId;
}

export interface MedalMeta {
  id: string;
  name: string;
  desc: string;
  icon: string;
  color: string;
  progress: (stats: CareerStats) => { value: number; target: number };
}

export const ACHIEVEMENT_MEDALS: MedalMeta[] = [
  {
    id: 'first_voyage',
    name: 'Tân binh K-8',
    desc: 'Hoàn thành 1 trận hải trình.',
    icon: '🎖️',
    color: '#94a3b8',
    progress: (s) => ({ value: s.matchesPlayed, target: 1 }),
  },
  {
    id: 'asteroid_ace',
    name: 'Thợ săn Thiên thạch',
    desc: 'Bắn hạ hoặc né 15 thiên thạch.',
    icon: '☄️',
    color: '#38bdf8',
    progress: (s) => ({ value: s.asteroidsCleared, target: 15 }),
  },
  {
    id: 'fire_hero',
    name: 'Lính cứu hỏa Không gian',
    desc: 'Dập tắt 5 đám cháy trên tàu.',
    icon: '🧯',
    color: '#fb923c',
    progress: (s) => ({ value: s.firesExtinguished, target: 5 }),
  },
  {
    id: 'corsair_slayer',
    name: 'Chiến thần Đổ bộ',
    desc: 'Hạ 10 tàu hoặc lính địch.',
    icon: '⚔️',
    color: '#fb7185',
    progress: (s) => ({ value: s.enemiesDefeated, target: 10 }),
  },
  {
    id: 'rescue_angel',
    name: 'Sứ giả Cứu hộ',
    desc: 'Giải cứu 5 người mắc kẹt / SOS.',
    icon: '🛟',
    color: '#34d399',
    progress: (s) => ({ value: s.survivorsRescued, target: 5 }),
  },
  {
    id: 'wave_survivor',
    name: 'Pháo đài Bất bại',
    desc: 'Đạt tối thiểu Đợt 3 ở chế độ Thủ thành.',
    icon: '🛡️',
    color: '#a78bfa',
    progress: (s) => ({ value: s.bestWave, target: 3 }),
  },
  {
    id: 'tycoon',
    name: 'Tỷ phú Tinh hà',
    desc: 'Tích lũy kiếm được 1.000 tiền lương.',
    icon: '🪙',
    color: '#facc15',
    progress: (s) => ({ value: s.totalCreditsEarned, target: 1000 }),
  },
  {
    id: 'grand_captain',
    name: 'Đại Thuyền Trưởng',
    desc: 'Thắng 5 trận đấu bất kỳ.',
    icon: '👑',
    color: '#fbbf24',
    progress: (s) => ({ value: s.matchesWon, target: 5 }),
  },
];

const STORAGE_KEY = 'k8_career_profile_v1';

export function createDefaultCareerProfile(): CareerProfile {
  return {
    coins: 150, // starter bonus so players can try a cosmetic immediately
    stats: {
      matchesPlayed: 0,
      matchesWon: 0,
      enemiesDefeated: 0,
      asteroidsCleared: 0,
      firesExtinguished: 0,
      survivorsRescued: 0,
      bestWave: 0,
      totalCreditsEarned: 0,
      rankPoints: 0,
    },
    unlockedPets: ['none'],
    unlockedTrails: ['none'],
    unlockedSkins: ['standard'],
    equippedPet: 'none',
    equippedTrail: 'none',
    equippedSkin: 'standard',
  };
}

export function loadCareerProfile(): CareerProfile {
  if (typeof window === 'undefined') return createDefaultCareerProfile();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultCareerProfile();
    const parsed = JSON.parse(raw) as Partial<CareerProfile>;
    const def = createDefaultCareerProfile();
    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.round(parsed.coins)) : def.coins,
      stats: { ...def.stats, ...(parsed.stats ?? {}) },
      unlockedPets: Array.isArray(parsed.unlockedPets) ? Array.from(new Set(['none', ...parsed.unlockedPets])) as PetId[] : def.unlockedPets,
      unlockedTrails: Array.isArray(parsed.unlockedTrails) ? Array.from(new Set(['none', ...parsed.unlockedTrails])) as TrailId[] : def.unlockedTrails,
      unlockedSkins: Array.isArray(parsed.unlockedSkins) ? Array.from(new Set(['standard', ...parsed.unlockedSkins])) as SuitSkinId[] : def.unlockedSkins,
      equippedPet: parsed.equippedPet ?? def.equippedPet,
      equippedTrail: parsed.equippedTrail ?? def.equippedTrail,
      equippedSkin: parsed.equippedSkin ?? def.equippedSkin,
    };
  } catch {
    return createDefaultCareerProfile();
  }
}

export function saveCareerProfile(profile: CareerProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

export function awardCareerProgress(
  profile: CareerProfile,
  delta: Partial<CareerStats>,
  bonusCoins = 0
): CareerProfile {
  const nextStats: CareerStats = {
    matchesPlayed: profile.stats.matchesPlayed + (delta.matchesPlayed ?? 0),
    matchesWon: profile.stats.matchesWon + (delta.matchesWon ?? 0),
    enemiesDefeated: profile.stats.enemiesDefeated + (delta.enemiesDefeated ?? 0),
    asteroidsCleared: profile.stats.asteroidsCleared + (delta.asteroidsCleared ?? 0),
    firesExtinguished: profile.stats.firesExtinguished + (delta.firesExtinguished ?? 0),
    survivorsRescued: profile.stats.survivorsRescued + (delta.survivorsRescued ?? 0),
    bestWave: Math.max(profile.stats.bestWave, delta.bestWave ?? 0),
    totalCreditsEarned: profile.stats.totalCreditsEarned + (delta.totalCreditsEarned ?? 0),
    rankPoints: profile.stats.rankPoints + (delta.rankPoints ?? 0),
  };
  const next: CareerProfile = {
    ...profile,
    coins: Math.max(0, profile.coins + Math.max(0, Math.round(bonusCoins))),
    stats: nextStats,
  };
  saveCareerProfile(next);
  return next;
}

export function purchaseOrEquipCosmetic(
  profile: CareerProfile,
  category: 'pet' | 'trail' | 'skin',
  id: string
): { ok: boolean; profile: CareerProfile; reason?: string } {
  if (category === 'pet') {
    const item = PET_CATALOG.find((p) => p.id === id);
    if (!item) return { ok: false, profile, reason: 'Không tìm thấy vật phẩm.' };
    if (profile.unlockedPets.includes(item.id)) {
      const next = { ...profile, equippedPet: item.id };
      saveCareerProfile(next);
      return { ok: true, profile: next };
    }
    if (profile.coins < item.costCoins) return { ok: false, profile, reason: `Thiếu ${item.costCoins - profile.coins} xu vinh danh.` };
    const next: CareerProfile = {
      ...profile,
      coins: profile.coins - item.costCoins,
      unlockedPets: [...profile.unlockedPets, item.id],
      equippedPet: item.id,
    };
    saveCareerProfile(next);
    return { ok: true, profile: next };
  }
  if (category === 'trail') {
    const item = TRAIL_CATALOG.find((p) => p.id === id);
    if (!item) return { ok: false, profile, reason: 'Không tìm thấy vật phẩm.' };
    if (profile.unlockedTrails.includes(item.id)) {
      const next = { ...profile, equippedTrail: item.id };
      saveCareerProfile(next);
      return { ok: true, profile: next };
    }
    if (profile.coins < item.costCoins) return { ok: false, profile, reason: `Thiếu ${item.costCoins - profile.coins} xu vinh danh.` };
    const next: CareerProfile = {
      ...profile,
      coins: profile.coins - item.costCoins,
      unlockedTrails: [...profile.unlockedTrails, item.id],
      equippedTrail: item.id,
    };
    saveCareerProfile(next);
    return { ok: true, profile: next };
  }
  const item = SUIT_SKIN_CATALOG.find((p) => p.id === id);
  if (!item) return { ok: false, profile, reason: 'Không tìm thấy vật phẩm.' };
  if (profile.unlockedSkins.includes(item.id)) {
    const next = { ...profile, equippedSkin: item.id };
    saveCareerProfile(next);
    return { ok: true, profile: next };
  }
  if (profile.coins < item.costCoins) return { ok: false, profile, reason: `Thiếu ${item.costCoins - profile.coins} xu vinh danh.` };
  const next: CareerProfile = {
    ...profile,
    coins: profile.coins - item.costCoins,
    unlockedSkins: [...profile.unlockedSkins, item.id],
    equippedSkin: item.id,
  };
  saveCareerProfile(next);
  return { ok: true, profile: next };
}
