import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { CareerStats } from '../shared/careerAndCosmetics';
import { OperationType, db, handleFirestoreError } from './client';
import {
  sanitizeColorId,
  sanitizeDisplayName,
  sanitizeShipName,
  type PlayerIdentityDraft,
} from './playerStore';

export type LeaderboardSortKey = 'rankPoints' | 'bestWave' | 'enemiesDefeated' | 'matchesWon';

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  shipName: string;
  colorId: string;
  rankPoints: number;
  bestWave: number;
  enemiesDefeated: number;
  matchesWon: number;
}

export interface FriendCodeCard {
  code: string;
  ownerUid: string;
  displayName: string;
  shipName: string;
  colorId: string;
  currentRoomCode: string;
}

export interface FriendPresenceItem {
  friendUid: string;
  friendCode: string;
  displayName: string;
  shipName: string;
  colorId: string;
  currentRoomCode: string;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FRIEND_CODE_REGEX = /^[A-Z0-9]{6}$/;

/** Deterministic 6-char uppercase invite code derived from Firebase Auth UID. */
export function deriveFriendCode(uid: string): string {
  let h1 = 2166136261;
  let h2 = 3735928559;
  for (let i = 0; i < uid.length; i++) {
    const ch = uid.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i * 17), 2246822507) >>> 0;
  }
  let out = '';
  let state = (h1 ^ (h2 >>> 3)) >>> 0;
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[state % CODE_ALPHABET.length];
    state = Math.imul(state ^ (i === 2 ? h2 : h1), 1664525) + 1013904223;
    state >>>= 0;
  }
  return out;
}

export function normalizeFriendCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidFriendCode(code: string): boolean {
  return FRIEND_CODE_REGEX.test(code);
}

function clampInt(val: unknown, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.min(max, Math.max(0, Math.round(val)));
}

const LB_CACHE_PREFIX = 'k8_lb_sig_';

export async function syncLeaderboardIfImproved(
  uid: string,
  identity: PlayerIdentityDraft,
  stats: Pick<CareerStats, 'rankPoints' | 'bestWave' | 'enemiesDefeated' | 'matchesWon'>,
  force = false
): Promise<boolean> {
  const payload = {
    uid,
    displayName: sanitizeDisplayName(identity.displayName),
    shipName: sanitizeShipName(identity.shipName),
    colorId: sanitizeColorId(identity.colorId),
    rankPoints: clampInt(stats.rankPoints, 100_000_000),
    bestWave: clampInt(stats.bestWave, 10_000),
    enemiesDefeated: clampInt(stats.enemiesDefeated, 10_000_000),
    matchesWon: clampInt(stats.matchesWon, 1_000_000),
    isPublic: true,
  };

  // Avoid unnecessary writes if record didn't improve
  if (!force && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LB_CACHE_PREFIX + uid);
      if (raw) {
        const prev = JSON.parse(raw) as Partial<typeof payload>;
        const improved =
          payload.rankPoints > (prev.rankPoints ?? -1) ||
          payload.bestWave > (prev.bestWave ?? -1) ||
          payload.enemiesDefeated > (prev.enemiesDefeated ?? -1) ||
          payload.matchesWon > (prev.matchesWon ?? -1) ||
          payload.displayName !== prev.displayName ||
          payload.shipName !== prev.shipName ||
          payload.colorId !== prev.colorId;
        if (!improved) return false;
      }
    } catch {
      // continue to write
    }
  }

  const path = `leaderboard/${uid}`;
  try {
    await setDoc(doc(db, 'leaderboard', uid), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LB_CACHE_PREFIX + uid, JSON.stringify(payload));
      } catch {
        // ignore storage errors
      }
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboard(sortKey: LeaderboardSortKey): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    // Bounded query using isPublic equality so it never requires a custom composite index
    const q = query(collection(db, path), where('isPublic', '==', true), limit(25));
    const snap = await getDocs(q);
    const items: LeaderboardEntry[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        uid: typeof data.uid === 'string' ? data.uid : d.id,
        displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : 'Phi hành gia'),
        shipName: sanitizeShipName(typeof data.shipName === 'string' ? data.shipName : ''),
        colorId: sanitizeColorId(typeof data.colorId === 'string' ? data.colorId : 'sky'),
        rankPoints: clampInt(data.rankPoints, 100_000_000),
        bestWave: clampInt(data.bestWave, 10_000),
        enemiesDefeated: clampInt(data.enemiesDefeated, 10_000_000),
        matchesWon: clampInt(data.matchesWon, 1_000_000),
      };
    });
    items.sort((a, b) => b[sortKey] - a[sortKey]);
    return items.slice(0, 20);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertMyFriendCard(
  uid: string,
  identity: PlayerIdentityDraft,
  currentRoomCode: string
): Promise<string> {
  const code = deriveFriendCode(uid);
  const cleanRoom = currentRoomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const path = `friendCodes/${code}`;
  try {
    await setDoc(doc(db, 'friendCodes', code), {
      code,
      ownerUid: uid,
      displayName: sanitizeDisplayName(identity.displayName),
      shipName: sanitizeShipName(identity.shipName),
      colorId: sanitizeColorId(identity.colorId),
      currentRoomCode: cleanRoom,
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateMyFriendRoomCode(uid: string, currentRoomCode: string): Promise<void> {
  const code = deriveFriendCode(uid);
  const cleanRoom = currentRoomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const path = `friendCodes/${code}`;
  try {
    await updateDoc(doc(db, 'friendCodes', code), {
      currentRoomCode: cleanRoom,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // card may not exist yet; ignore silently here
  }
}

export async function lookupFriendByCode(rawCode: string): Promise<FriendCodeCard | null> {
  const code = normalizeFriendCode(rawCode);
  if (!isValidFriendCode(code)) return null;
  const path = `friendCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'friendCodes', code));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      code,
      ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : '',
      displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : 'Phi hành gia'),
      shipName: sanitizeShipName(typeof data.shipName === 'string' ? data.shipName : ''),
      colorId: sanitizeColorId(typeof data.colorId === 'string' ? data.colorId : 'sky'),
      currentRoomCode: typeof data.currentRoomCode === 'string' ? data.currentRoomCode : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function addFriendEdge(myUid: string, card: FriendCodeCard): Promise<void> {
  if (!card.ownerUid || card.ownerUid === myUid) return;
  const path = `players/${myUid}/friends/${card.ownerUid}`;
  try {
    await setDoc(doc(db, 'players', myUid, 'friends', card.ownerUid), {
      friendUid: card.ownerUid,
      friendCode: card.code,
      displayName: sanitizeDisplayName(card.displayName),
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFriendEdge(myUid: string, friendUid: string): Promise<void> {
  const path = `players/${myUid}/friends/${friendUid}`;
  try {
    await deleteDoc(doc(db, 'players', myUid, 'friends', friendUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchFriendsWithPresence(myUid: string): Promise<FriendPresenceItem[]> {
  const path = `players/${myUid}/friends`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(20)));
    const edges = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        friendUid: typeof data.friendUid === 'string' ? data.friendUid : d.id,
        friendCode: typeof data.friendCode === 'string' ? data.friendCode : '',
        displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : 'Bạn bè'),
      };
    });

    const resolved = await Promise.all(
      edges.map(async (edge) => {
        if (!isValidFriendCode(edge.friendCode)) {
          return {
            ...edge,
            shipName: '',
            colorId: 'sky',
            currentRoomCode: '',
          };
        }
        try {
          const card = await lookupFriendByCode(edge.friendCode);
          return {
            friendUid: edge.friendUid,
            friendCode: edge.friendCode,
            displayName: card?.displayName ?? edge.displayName,
            shipName: card?.shipName ?? '',
            colorId: card?.colorId ?? 'sky',
            currentRoomCode: card?.currentRoomCode ?? '',
          };
        } catch {
          return {
            ...edge,
            shipName: '',
            colorId: 'sky',
            currentRoomCode: '',
          };
        }
      })
    );

    return resolved;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
