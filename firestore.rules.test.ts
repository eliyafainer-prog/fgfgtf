/**
 * Payload-First Security TDD specification for Firestore Rules.
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Write to Game',
    operation: 'create',
    path: '/tournaments/main/games/groups_0_1',
    auth: null,
    payload: { id: 'groups_0_1', stage: 'groups', status: 'completed' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isAdmin() requires request.auth != null'
  },
  {
    id: 2,
    name: 'Unverified Admin Email Spoof',
    operation: 'update',
    path: '/tournaments/main',
    auth: { uid: 'spoof-1', email: 'eliya.fainer@gmail.com', email_verified: false },
    payload: { stage: 'final' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedEmail() requires request.auth.token.email_verified == true'
  },
  {
    id: 3,
    name: 'Non-Admin Privilege Escalation',
    operation: 'create',
    path: '/admins/attacker_uid',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: { uid: 'attacker_uid', email: 'attacker@example.com', role: 'admin' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'match /admins/{adminUid} create requires existing isAdmin()'
  },
  {
    id: 4,
    name: 'Public Read of Private Payments',
    operation: 'list',
    path: '/tournaments/main/payments',
    auth: null,
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'payments read requires isAdmin()'
  },
  {
    id: 5,
    name: 'Non-Admin Read of Private Expenses',
    operation: 'list',
    path: '/tournaments/main/expenses',
    auth: { uid: 'spectator-1', email: 'viewer@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'expenses read requires isAdmin()'
  },
  {
    id: 6,
    name: 'Shadow Field Injection on Player',
    operation: 'create',
    path: '/tournaments/main/players/p1',
    auth: { uid: 'admin-1', email: 'eliya.fainer@gmail.com', email_verified: true },
    payload: { id: 'p1', tournamentId: 'main', name: 'דני', groupIndex: 0, seatIndex: 0, isPublic: true, isVip: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidPlayer() checks keys().hasOnly(...)'
  },
  {
    id: 7,
    name: 'ID Poisoning on Player Path',
    operation: 'create',
    path: '/tournaments/main/players/bad$id..evil',
    auth: { uid: 'admin-1', email: 'eliya.fainer@gmail.com', email_verified: true },
    payload: { id: 'bad$id..evil', tournamentId: 'main', name: 'דני', groupIndex: 0, seatIndex: 0, isPublic: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(playerId) regex guard'
  },
  {
    id: 8,
    name: 'Value Poisoning on Game Rank/VP',
    operation: 'update',
    path: '/tournaments/main/games/groups_0_1',
    auth: { uid: 'admin-1', email: 'eliya.fainer@gmail.com', email_verified: true },
    payload: { p1Rank: 9, p1Vp: 999 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidGame() enforces 0 <= rank <= 4 and 0 <= vp <= 30'
  },
  {
    id: 9,
    name: 'Bracket Array Overflow (>4 Players)',
    operation: 'update',
    path: '/tournaments/main',
    auth: { uid: 'admin-1', email: 'eliya.fainer@gmail.com', email_verified: true },
    payload: { top16Table0: ['p1', 'p2', 'p3', 'p4', 'p5'] },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidTableList() enforces list.size() <= 4'
  },
  {
    id: 10,
    name: 'Immortal Field Tampering (ownerId/createdAt)',
    operation: 'update',
    path: '/tournaments/main/players/p1',
    auth: { uid: 'admin-1', email: 'eliya.fainer@gmail.com', email_verified: true },
    payload: { ownerId: 'someone-else' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'affectedKeys().hasOnly(...) & incoming().ownerId == existing().ownerId'
  },
  {
    id: 11,
    name: 'Client-Forged Timestamp',
    operation: 'create',
    path: '/tournaments/main/payments/p1',
    auth: { uid: 'admin-1', email: 'eliya.fainer@gmail.com', email_verified: true },
    payload: { playerId: 'p1', tournamentId: 'main', paid: true, amount: 50, method: 'bit', note: '', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time'
  },
  {
    id: 12,
    name: 'Orphaned Subcollection Write',
    operation: 'create',
    path: '/tournaments/ghost_tournament/players/p1',
    auth: { uid: 'admin-1', email: 'eliya.fainer@gmail.com', email_verified: true },
    payload: { id: 'p1', tournamentId: 'ghost_tournament', name: 'נועה', groupIndex: 0, seatIndex: 0, isPublic: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'tournamentExists(tournamentId) Master Gate'
  }
];
