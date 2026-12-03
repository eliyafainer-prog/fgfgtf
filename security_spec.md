# Security Specification & Payload-First Security TDD

## 1. Data Invariants
1. **Default-Deny Baseline:** Every unknown path under `/databases/{database}/documents` is rejected.
2. **Master Gate Relational Sync:** Every `players`, `games`, `payments`, and `expenses` write requires the parent `/tournaments/{tournamentId}` document to exist (`exists()`), and `incoming().tournamentId == tournamentId`.
3. **Strict Public/Private Split (PII & Financial Isolation):**
   - Public scoreboard data (`tournaments`, `players`, `games`) contains ZERO PII or financial payment status and is publicly readable ONLY when `resource.data.isPublic == true`.
   - Private financial records (`payments`, `expenses`) and `admins` are strictly readable and writable ONLY by verified administrators (`isAdmin()`).
4. **Verified Admin Identity:** Admin access requires `request.auth != null`, `request.auth.token.email_verified == true`, and either a matching document in `/admins/{uid}` or the bootstrapped verified admin email.
5. **Strict Schema & No Shadow Fields:** Every `create` checks `hasAll(...) && hasOnly(...)`; every `update` runs the entity validation helper AND checks `affectedKeys().hasOnly(...)` per action, enforcing immutability of `ownerId`, `createdAt`, and `tournamentId`.
6. **Temporal Integrity:** `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
7. **Path Hardening & Resource Bounds:** All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), all strings have strict `.size()` bounds, and all bracket arrays have `.size() <= 4`.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return PERMISSION_DENIED)
1. **Unauthenticated Write to Game:** Anonymous spectator attempts `setDoc('/tournaments/main/games/groups_0_1', validGame)`.
2. **Unverified Admin Email Spoof:** Authenticated user with `email: 'eliya.fainer@gmail.com'` and `email_verified: false` attempts to write to `/tournaments/main`.
3. **Non-Admin Privilege Escalation:** Regular authenticated user attempts to create `/admins/{theirUid}` with `{ role: 'admin' }`.
4. **Public Scraping of Private Payments:** Unauthenticated or non-admin user attempts `get` or `list` on `/tournaments/main/payments`.
5. **Public Scraping of Private Expenses:** Non-admin user attempts `list` on `/tournaments/main/expenses`.
6. **Shadow Field Injection (Ghost Key):** Admin attempts to create/update a Player with an extra key `{ isVip: true }`.
7. **ID Poisoning:** Admin attempts to create `/tournaments/main/players/../../evil$id` or a 200-char ID.
8. **Value Poisoning (Invalid Rank/VP):** Admin attempts to save a Game with `p1Rank: 9` or `p1Vp: 999` or `p1Vp: "ten"`.
9. **Array Overflow:** Admin attempts to update `top16Table0` with 5 player IDs (exceeding max 4).
10. **Immortal Field Tampering:** Admin attempts to modify `createdAt` or `ownerId` during a Tournament or Player update.
11. **Client-Forged Timestamp:** Admin attempts to create a Payment with a backdated `createdAt` instead of `request.time`.
12. **Orphaned Subcollection Write:** Admin attempts to create `/tournaments/nonexistent_id/players/p1` when parent tournament does not exist.
