import type { Timestamp } from 'firebase/firestore';

export const TOURNAMENT_ID = 'main';

export type TournamentStage = 'groups' | 'top16' | 'final' | 'completed';
export type GameStage = 'groups' | 'top16' | 'final';
export type GameStatus = 'pending' | 'completed';
export type PaymentMethod = 'bit' | 'paybox' | 'cash' | 'unpaid';
export type ExpenseCategory = 'pizza' | 'drinks' | 'other';

export const GROUP_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ז׳', 'ח׳'] as const;

export const RANK_POINTS: Record<number, number> = {
  1: 5,
  2: 3,
  3: 2,
  4: 1,
  0: 0,
};

export const FINANCIAL_MODEL = {
  entryFee: 50,
  totalPlayers: 32,
  targetPool: 1600,
  prizeFirst: 300,
  prizeSecond: 200,
  prizeThird: 100,
  totalPrizes: 600,
  pizzaBudget: 1000,
  totalTableNights: 13, // 8 groups + 4 top16 + 1 final
} as const;

export interface TournamentDoc {
  title: string;
  stage: TournamentStage;
  isPublic: boolean;
  entryFee: number;
  prizeFirst: number;
  prizeSecond: number;
  prizeThird: number;
  pizzaBudget: number;
  groupsLocked: boolean;
  top16Locked: boolean;
  finalLocked: boolean;
  top16Table0: string[];
  top16Table1: string[];
  top16Table2: string[];
  top16Table3: string[];
  finalTable: string[];
  championId: string;
  runnerUpId: string;
  thirdPlaceId: string;
  ownerId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PlayerDoc {
  id: string;
  tournamentId: string;
  name: string;
  groupIndex: number;
  seatIndex: number;
  isPublic: boolean;
  ownerId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GameDoc {
  id: string;
  tournamentId: string;
  stage: GameStage;
  tableIndex: number;
  gameNumber: number;
  status: GameStatus;
  isPublic: boolean;
  p1Id: string;
  p1Rank: number;
  p1Vp: number;
  p2Id: string;
  p2Rank: number;
  p2Vp: number;
  p3Id: string;
  p3Rank: number;
  p3Vp: number;
  p4Id: string;
  p4Rank: number;
  p4Vp: number;
  ownerId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GameSlotInput {
  playerId: string;
  rank: number;
  vp: number;
}

export interface PaymentDoc {
  playerId: string;
  tournamentId: string;
  paid: boolean;
  amount: number;
  method: PaymentMethod;
  note: string;
  ownerId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExpenseDoc {
  id: string;
  tournamentId: string;
  category: ExpenseCategory;
  tableLabel: string;
  amount: number;
  note: string;
  ownerId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PlayerGameBreakdown {
  gameNumber: number;
  gameId: string;
  rank: number;
  vp: number;
  points: number;
  completed: boolean;
}

export interface TableStandingRow {
  playerId: string;
  playerName: string;
  originGroupIndex: number;
  position: number; // 1..4
  gamesPlayed: number;
  tournamentPoints: number;
  totalVp: number;
  firstPlaces: number;
  bestVp: number;
  aboveRedLine: boolean;
  tiedOnPoints: boolean;
  redLineLabel: string;
  redLinePointsDelta: number;
  redLineVpDelta: number;
  gameBreakdown: PlayerGameBreakdown[];
}
