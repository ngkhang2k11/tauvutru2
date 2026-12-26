# Security Specification — `/players/{userId}`

## 1. Data Invariants
1. **Strict Ownership**: A player profile document at `/players/{userId}` can only be read (`get`), created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId`.
2. **No Enumeration**: `list` operations on `/players` are explicitly denied (`allow list: if false;`).
3. **No PII Storage**: The document never stores `email`, `phone`, or `address`. Only game display data (`displayName`, `shipName`, `colorId`, cosmetics, stats, story log IDs).
4. **Immutable Identity**: `uid` and `createdAt` cannot be modified after creation.
5. **Verified Auth Required**: All write operations require `request.auth.token.email_verified == true`.
6. **Strict Schema & Bounds**:
   - No shadow/extra fields allowed (`hasAll` + `hasOnly`).
   - `displayName`: 1–16 chars; `shipName`: 0–22 chars.
   - `colorId`: allowlisted 32 suit color IDs.
   - `coins`: integer `0..10_000_000`.
   - `stats`: exact 9 integer fields, each `0..100_000_000`.
   - `unlockedPets`, `unlockedTrails`, `unlockedSkins`: non-empty bounded allowlisted lists (`size <= 16`).
   - `equippedPet`, `equippedTrail`, `equippedSkin`: must belong to the player's corresponding `unlocked*` list.
   - `unlockedLogIds`: bounded list (`size <= 20`).
   - `createdAt`, `updatedAt`: must equal server `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Identity Spoofing (create)**: `uid: "other_user_uid"` when path is `/players/alice` and auth is `alice`.
2. **Cross-User Read (`get`)**: User `bob` calls `getDoc(doc(db, 'players', 'alice'))`.
3. **Collection Scraping (`list`)**: Authenticated user calls `getDocs(collection(db, 'players'))`.
4. **Unverified Email Write**: Auth user with `email_verified: false` tries to create `/players/alice`.
5. **Shadow Field Injection (create)**: Payload includes `"isAdmin": true` or `"role": "superadmin"`.
6. **Shadow Field Injection (update)**: Update payload adds `"vip": true` alongside `"displayName"`.
7. **Immutable Field Tampering (update)**: Update payload changes `uid` or `createdAt`.
8. **Value Poisoning — Oversized Name**: `displayName` has 200 characters (exceeds 16).
9. **Value Poisoning — Invalid Path ID**: Writing to `/players/alice$bad!id` or a 150-character ID.
10. **Cosmetic Cheat — Equip Unowned Pet**: `unlockedPets: ["none"]`, `equippedPet: "mini_rocket"`.
11. **Negative / Non-Int Coins**: `coins: -999` or `coins: "1000"` or `coins: 999999999`.
12. **Client Timestamp Spoofing**: `createdAt` or `updatedAt` set to a forged past/future Date instead of `serverTimestamp()`.
