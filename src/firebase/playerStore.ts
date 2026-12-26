import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  PET_CATALOG,
  SUIT_SKIN_CATALOG,
  TRAIL_CATALOG,
  createDefaultCareerProfile,
  type CareerProfile,
  type CareerStats,
  type PetId,
  type SuitSkinId,
  type TrailId,
} from '../shared/careerAndCosmetics';
import { SUIT_COLORS } from '../shared/types';
import { OperationType, db, handleFirestoreError } from './client';

// Synced verbatim with firebase-blueprint.json
export const DISPLAY_NAME_MAX = 16;
export const SHIP_NAME_MAX = 22;
export const MAX_COINS = 10_000_000;
export const MAX_LOG_IDS = 20;
export const MAX_LOG_ID_LEN = 64;
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const COLOR_PATTERN = /^[a-z0-9_]+$/;

const ALLOWED_COLOR_IDS = new Set<string>(SUIT_COLORS.map((c) => c.id));
const ALLOWED_PET_IDS = new Set<PetId>(PET_CATALOG.map((p) => p.id));
const ALLOWED_TRAIL_IDS = new Set<TrailId>(TRAIL_CATALOG.map((t) => t.id));
const ALLOWED_SKIN_IDS = new Set<SuitSkinId>(SUIT_SKIN_CATALOG.map((s) => s.id));

export interface CloudPlayerProfile {
  uid: string;
  displayName: string;
  shipName: string;
  colorId: string;
  career: CareerProfile;
  unlockedLogIds: string[];
}

export interface PlayerIdentityDraft {
  displayName: string;
  shipName: string;
  colorId: string;
}

function clampInt(val: unknown, max: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(0, Math.round(val)));
}

export function sanitizeDisplayName(raw: string): string {
  const cleaned = raw.trim().slice(0, DISPLAY_NAME_MAX);
  return cleaned.length > 0 ? cleaned : 'Phi hành gia';
}

export function sanitizeShipName(raw: string): string {
  return raw.trim().slice(0, SHIP_NAME_MAX);
}

export function sanitizeColorId(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  return COLOR_PATTERN.test(cleaned) && ALLOWED_COLOR_IDS.has(cleaned) ? cleaned : 'sky';
}

export function sanitizeCareerStats(raw: Partial<CareerStats> | undefined): CareerStats {
  const def = createDefaultCareerProfile().stats;
  return {
    matchesPlayed: clampInt(raw?.matchesPlayed, 1_000_000, def.matchesPlayed),
    matchesWon: clampInt(raw?.matchesWon, 1_000_000, def.matchesWon),
    enemiesDefeated: clampInt(raw?.enemiesDefeated, 10_000_000, def.enemiesDefeated),
    asteroidsCleared: clampInt(raw?.asteroidsCleared, 10_000_000, def.asteroidsCleared),
    firesExtinguished: clampInt(raw?.firesExtinguished, 10_000_000, def.firesExtinguished),
    survivorsRescued: clampInt(raw?.survivorsRescued, 10_000_000, def.survivorsRescued),
    bestWave: clampInt(raw?.bestWave, 10_000, def.bestWave),
    totalCreditsEarned: clampInt(raw?.totalCreditsEarned, 100_000_000, def.totalCreditsEarned),
    rankPoints: clampInt(raw?.rankPoints, 100_000_000, def.rankPoints),
  };
}

export function sanitizeCareerProfile(raw: Partial<CareerProfile>): CareerProfile {
  const def = createDefaultCareerProfile();
  const unlockedPets = Array.from(
    new Set<PetId>([
      'none',
      ...((Array.isArray(raw.unlockedPets) ? raw.unlockedPets : []).filter((id): id is PetId =>
        ALLOWED_PET_IDS.has(id as PetId)
      )),
    ])
  ).slice(0, 16);

  const unlockedTrails = Array.from(
    new Set<TrailId>([
      'none',
      ...((Array.isArray(raw.unlockedTrails) ? raw.unlockedTrails : []).filter((id): id is TrailId =>
        ALLOWED_TRAIL_IDS.has(id as TrailId)
      )),
    ])
  ).slice(0, 16);

  const unlockedSkins = Array.from(
    new Set<SuitSkinId>([
      'standard',
      ...((Array.isArray(raw.unlockedSkins) ? raw.unlockedSkins : []).filter((id): id is SuitSkinId =>
        ALLOWED_SKIN_IDS.has(id as SuitSkinId)
      )),
    ])
  ).slice(0, 16);

  const equippedPet =
    raw.equippedPet && ALLOWED_PET_IDS.has(raw.equippedPet) && unlockedPets.includes(raw.equippedPet)
      ? raw.equippedPet
      : 'none';
  const equippedTrail =
    raw.equippedTrail && ALLOWED_TRAIL_IDS.has(raw.equippedTrail) && unlockedTrails.includes(raw.equippedTrail)
      ? raw.equippedTrail
      : 'none';
  const equippedSkin =
    raw.equippedSkin && ALLOWED_SKIN_IDS.has(raw.equippedSkin) && unlockedSkins.includes(raw.equippedSkin)
      ? raw.equippedSkin
      : 'standard';

  return {
    coins: clampInt(raw.coins, MAX_COINS, def.coins),
    stats: sanitizeCareerStats(raw.stats),
    unlockedPets,
    unlockedTrails,
    unlockedSkins,
    equippedPet,
    equippedTrail,
    equippedSkin,
  };
}

export function sanitizeLogIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v) => v.trim().slice(0, MAX_LOG_ID_LEN))
    )
  ).slice(0, MAX_LOG_IDS);
}

export async function fetchCloudPlayerProfile(uid: string): Promise<CloudPlayerProfile | null> {
  if (!ID_PATTERN.test(uid)) return null;
  const path = `players/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'players', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      uid,
      displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : 'Phi hành gia'),
      shipName: sanitizeShipName(typeof data.shipName === 'string' ? data.shipName : ''),
      colorId: sanitizeColorId(typeof data.colorId === 'string' ? data.colorId : 'sky'),
      career: sanitizeCareerProfile({
        coins: data.coins as number | undefined,
        stats: sanitizeCareerStats(data.stats as Partial<CareerStats> | undefined),
        unlockedPets: data.unlockedPets as PetId[] | undefined,
        unlockedTrails: data.unlockedTrails as TrailId[] | undefined,
        unlockedSkins: data.unlockedSkins as SuitSkinId[] | undefined,
        equippedPet: data.equippedPet as PetId | undefined,
        equippedTrail: data.equippedTrail as TrailId | undefined,
        equippedSkin: data.equippedSkin as SuitSkinId | undefined,
      }),
      unlockedLogIds: sanitizeLogIds(data.unlockedLogIds),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createCloudPlayerProfile(
  uid: string,
  identity: PlayerIdentityDraft,
  career: CareerProfile,
  unlockedLogIds: string[]
): Promise<CloudPlayerProfile> {
  const path = `players/${uid}`;
  const cleanIdentity: PlayerIdentityDraft = {
    displayName: sanitizeDisplayName(identity.displayName),
    shipName: sanitizeShipName(identity.shipName),
    colorId: sanitizeColorId(identity.colorId),
  };
  const cleanCareer = sanitizeCareerProfile(career);
  const cleanLogs = sanitizeLogIds(unlockedLogIds);

  try {
    await setDoc(doc(db, 'players', uid), {
      uid,
      displayName: cleanIdentity.displayName,
      shipName: cleanIdentity.shipName,
      colorId: cleanIdentity.colorId,
      coins: cleanCareer.coins,
      stats: cleanCareer.stats,
      unlockedPets: cleanCareer.unlockedPets,
      unlockedTrails: cleanCareer.unlockedTrails,
      unlockedSkins: cleanCareer.unlockedSkins,
      equippedPet: cleanCareer.equippedPet,
      equippedTrail: cleanCareer.equippedTrail,
      equippedSkin: cleanCareer.equippedSkin,
      unlockedLogIds: cleanLogs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      uid,
      ...cleanIdentity,
      career: cleanCareer,
      unlockedLogIds: cleanLogs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveCloudIdentity(
  uid: string,
  identity: PlayerIdentityDraft
): Promise<PlayerIdentityDraft> {
  const path = `players/${uid}`;
  const cleanIdentity: PlayerIdentityDraft = {
    displayName: sanitizeDisplayName(identity.displayName),
    shipName: sanitizeShipName(identity.shipName),
    colorId: sanitizeColorId(identity.colorId),
  };
  try {
    await updateDoc(doc(db, 'players', uid), {
      displayName: cleanIdentity.displayName,
      shipName: cleanIdentity.shipName,
      colorId: cleanIdentity.colorId,
      updatedAt: serverTimestamp(),
    });
    return cleanIdentity;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudProgress(
  uid: string,
  career: CareerProfile,
  unlockedLogIds: string[]
): Promise<void> {
  const path = `players/${uid}`;
  const cleanCareer = sanitizeCareerProfile(career);
  const cleanLogs = sanitizeLogIds(unlockedLogIds);
  try {
    await updateDoc(doc(db, 'players', uid), {
      coins: cleanCareer.coins,
      stats: cleanCareer.stats,
      unlockedPets: cleanCareer.unlockedPets,
      unlockedTrails: cleanCareer.unlockedTrails,
      unlockedSkins: cleanCareer.unlockedSkins,
      equippedPet: cleanCareer.equippedPet,
      equippedTrail: cleanCareer.equippedTrail,
      equippedSkin: cleanCareer.equippedSkin,
      unlockedLogIds: cleanLogs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudPlayerProfile(uid: string): Promise<void> {
  const path = `players/${uid}`;
  try {
    await deleteDoc(doc(db, 'players', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
