import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  FINANCIAL_MODEL,
  TOURNAMENT_ID,
  type ExpenseCategory,
  type GameDoc,
  type GameSlotInput,
  type PaymentMethod,
  type PlayerDoc,
  type TournamentDoc,
} from '../types/tournament';
import {
  computeTableStandings,
  DEFAULT_PLAYER_NAMES,
  drawTop16Tables,
  type GroupQualifier,
} from '../utils/tournamentEngine';

function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

/**
 * Seeds a fresh 32-player, 8-group tournament (or with realistic mid-group-stage demo results).
 */
export async function initializeTournament(
  adminUid: string,
  withDemoData: boolean
): Promise<void> {
  const tournamentPath = `tournaments/${TOURNAMENT_ID}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const tournamentRef = doc(db, 'tournaments', TOURNAMENT_ID);
    batch.set(tournamentRef, {
      title: 'אליפות קטאן 32',
      stage: 'groups',
      isPublic: true,
      entryFee: FINANCIAL_MODEL.entryFee,
      prizeFirst: FINANCIAL_MODEL.prizeFirst,
      prizeSecond: FINANCIAL_MODEL.prizeSecond,
      prizeThird: FINANCIAL_MODEL.prizeThird,
      pizzaBudget: FINANCIAL_MODEL.pizzaBudget,
      groupsLocked: false,
      top16Locked: false,
      finalLocked: false,
      top16Table0: [],
      top16Table1: [],
      top16Table2: [],
      top16Table3: [],
      finalTable: [],
      championId: '',
      runnerUpId: '',
      thirdPlaceId: '',
      ownerId: adminUid,
      createdAt: now,
      updatedAt: now,
    });

    const playersByGroup: string[][] = Array.from({ length: 8 }, () => []);

    for (let i = 0; i < 32; i++) {
      const playerId = `p${String(i + 1).padStart(2, '0')}`;
      const groupIndex = Math.floor(i / 4);
      const seatIndex = i % 4;
      playersByGroup[groupIndex].push(playerId);

      const playerRef = doc(db, 'tournaments', TOURNAMENT_ID, 'players', playerId);
      batch.set(playerRef, {
        id: playerId,
        tournamentId: TOURNAMENT_ID,
        name: DEFAULT_PLAYER_NAMES[i] ?? `שחקן ${i + 1}`,
        groupIndex,
        seatIndex,
        isPublic: true,
        ownerId: adminUid,
        createdAt: now,
        updatedAt: now,
      });

      const isDemoPaid = withDemoData ? i < 27 : false;
      const demoMethods: PaymentMethod[] = ['bit', 'paybox', 'cash'];
      const paymentRef = doc(db, 'tournaments', TOURNAMENT_ID, 'payments', playerId);
      batch.set(paymentRef, {
        playerId,
        tournamentId: TOURNAMENT_ID,
        paid: isDemoPaid,
        amount: isDemoPaid ? FINANCIAL_MODEL.entryFee : 0,
        method: isDemoPaid ? demoMethods[i % 3] : 'unpaid',
        note: '',
        ownerId: adminUid,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Demo results engineered to show real VP tiebreakers & tight red-line races!
    const demoGroupScores: Record<string, Array<{ ranks: [number, number, number, number]; vps: [number, number, number, number] }>> = {
      '0': [
        { ranks: [1, 2, 3, 4], vps: [10, 9, 7, 6] },
        { ranks: [2, 1, 4, 3], vps: [8, 10, 6, 8] }, // Ties p01 & p02 at 8 pts (18 VP vs 19 VP)!
        { ranks: [3, 4, 1, 2], vps: [7, 6, 10, 9] }, // Group A fully complete with tight tiebreaker!
      ],
      '1': [
        { ranks: [1, 3, 2, 4], vps: [10, 7, 8, 5] },
        { ranks: [3, 1, 4, 2], vps: [7, 10, 6, 9] },
      ],
      '2': [
        { ranks: [4, 1, 2, 3], vps: [6, 10, 9, 7] },
        { ranks: [1, 2, 3, 4], vps: [10, 8, 7, 5] },
      ],
      '3': [
        { ranks: [2, 4, 1, 3], vps: [9, 6, 10, 8] },
      ],
    };

    for (let g = 0; g < 8; g++) {
      const groupPids = playersByGroup[g];
      const preset = withDemoData ? demoGroupScores[String(g)] : undefined;

      for (let gameNumber = 1; gameNumber <= 3; gameNumber++) {
        const gameId = `groups_${g}_${gameNumber}`;
        const gameRef = doc(db, 'tournaments', TOURNAMENT_ID, 'games', gameId);
        const demoGame = preset?.[gameNumber - 1];

        batch.set(gameRef, {
          id: gameId,
          tournamentId: TOURNAMENT_ID,
          stage: 'groups',
          tableIndex: g,
          gameNumber,
          status: demoGame ? 'completed' : 'pending',
          isPublic: true,
          p1Id: groupPids[0],
          p1Rank: demoGame ? demoGame.ranks[0] : 0,
          p1Vp: demoGame ? demoGame.vps[0] : 0,
          p2Id: groupPids[1],
          p2Rank: demoGame ? demoGame.ranks[1] : 0,
          p2Vp: demoGame ? demoGame.vps[1] : 0,
          p3Id: groupPids[2],
          p3Rank: demoGame ? demoGame.ranks[2] : 0,
          p3Vp: demoGame ? demoGame.vps[2] : 0,
          p4Id: groupPids[3],
          p4Rank: demoGame ? demoGame.ranks[3] : 0,
          p4Vp: demoGame ? demoGame.vps[3] : 0,
          ownerId: adminUid,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    await batch.commit();

    if (withDemoData) {
      const exp1Id = 'exp_demo_1';
      await setDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'expenses', exp1Id), {
        id: exp1Id,
        tournamentId: TOURNAMENT_ID,
        category: 'pizza',
        tableLabel: 'בית א׳ + בית ב׳',
        amount: 150,
        note: '2 מגשי פיצה שמש + שתייה קלה',
        ownerId: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, tournamentPath);
  }
}

export async function saveGameResult(
  game: GameDoc,
  slots: GameSlotInput[]
): Promise<void> {
  const path = `tournaments/${TOURNAMENT_ID}/games/${game.id}`;
  try {
    await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'games', game.id), {
      status: 'completed',
      p1Id: slots[0].playerId,
      p1Rank: slots[0].rank,
      p1Vp: slots[0].vp,
      p2Id: slots[1].playerId,
      p2Rank: slots[1].rank,
      p2Vp: slots[1].vp,
      p3Id: slots[2].playerId,
      p3Rank: slots[2].rank,
      p3Vp: slots[2].vp,
      p4Id: slots[3].playerId,
      p4Rank: slots[3].rank,
      p4Vp: slots[3].vp,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearGameResult(game: GameDoc): Promise<void> {
  const path = `tournaments/${TOURNAMENT_ID}/games/${game.id}`;
  try {
    await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'games', game.id), {
      status: 'pending',
      p1Rank: 0,
      p1Vp: 0,
      p2Rank: 0,
      p2Vp: 0,
      p3Rank: 0,
      p3Vp: 0,
      p4Rank: 0,
      p4Vp: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePlayerName(playerId: string, name: string): Promise<void> {
  const cleanName = sanitizeString(name, 60);
  if (!cleanName) return;
  const path = `tournaments/${TOURNAMENT_ID}/players/${playerId}`;
  try {
    await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'players', playerId), {
      name: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function shuffleGroupsRoster(
  players: PlayerDoc[],
  groupGames: GameDoc[]
): Promise<void> {
  const path = `tournaments/${TOURNAMENT_ID}/players`;
  try {
    const shuffled = [...players];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const batch = writeBatch(db);
    const now = serverTimestamp();
    const groupsPids: string[][] = Array.from({ length: 8 }, () => []);

    shuffled.forEach((p, idx) => {
      const groupIndex = Math.floor(idx / 4);
      const seatIndex = idx % 4;
      groupsPids[groupIndex].push(p.id);
      batch.update(doc(db, 'tournaments', TOURNAMENT_ID, 'players', p.id), {
        groupIndex,
        seatIndex,
        updatedAt: now,
      });
    });

    for (const game of groupGames) {
      if (game.stage === 'groups') {
        const pids = groupsPids[game.tableIndex];
        if (pids && pids.length === 4) {
          batch.update(doc(db, 'tournaments', TOURNAMENT_ID, 'games', game.id), {
            status: 'pending',
            p1Id: pids[0],
            p1Rank: 0,
            p1Vp: 0,
            p2Id: pids[1],
            p2Rank: 0,
            p2Vp: 0,
            p3Id: pids[2],
            p3Rank: 0,
            p3Vp: 0,
            p4Id: pids[3],
            p4Rank: 0,
            p4Vp: 0,
            updatedAt: now,
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function lockGroupsAndDrawTop16(
  players: PlayerDoc[],
  games: GameDoc[],
  adminUid: string
): Promise<void> {
  const path = `tournaments/${TOURNAMENT_ID}`;
  try {
    const playersMap = new Map(players.map((p) => [p.id, p]));
    const qualifiers: GroupQualifier[] = [];

    for (let g = 0; g < 8; g++) {
      const groupPlayers = players
        .filter((p) => p.groupIndex === g)
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((p) => p.id);
      const groupGames = games.filter((gm) => gm.stage === 'groups' && gm.tableIndex === g);
      const standings = computeTableStandings(groupPlayers, playersMap, groupGames, 2, 3);
      if (standings[0]) {
        qualifiers.push({ playerId: standings[0].playerId, originGroupIndex: g, groupRank: 1 });
      }
      if (standings[1]) {
        qualifiers.push({ playerId: standings[1].playerId, originGroupIndex: g, groupRank: 2 });
      }
    }

    const [t0, t1, t2, t3] = drawTop16Tables(qualifiers);
    const tables = [t0, t1, t2, t3];
    const existingGameIds = new Set(games.map((gm) => gm.id));

    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.update(doc(db, 'tournaments', TOURNAMENT_ID), {
      stage: 'top16',
      groupsLocked: true,
      top16Locked: false,
      finalLocked: false,
      top16Table0: t0,
      top16Table1: t1,
      top16Table2: t2,
      top16Table3: t3,
      finalTable: [],
      championId: '',
      runnerUpId: '',
      thirdPlaceId: '',
      updatedAt: now,
    });

    for (let t = 0; t < 4; t++) {
      const pids = tables[t];
      for (let gNum = 1; gNum <= 2; gNum++) {
        const gameId = `top16_${t}_${gNum}`;
        const gameRef = doc(db, 'tournaments', TOURNAMENT_ID, 'games', gameId);
        if (existingGameIds.has(gameId)) {
          batch.update(gameRef, {
            status: 'pending',
            p1Id: pids[0] ?? '',
            p1Rank: 0,
            p1Vp: 0,
            p2Id: pids[1] ?? '',
            p2Rank: 0,
            p2Vp: 0,
            p3Id: pids[2] ?? '',
            p3Rank: 0,
            p3Vp: 0,
            p4Id: pids[3] ?? '',
            p4Rank: 0,
            p4Vp: 0,
            updatedAt: now,
          });
        } else {
          batch.set(gameRef, {
            id: gameId,
            tournamentId: TOURNAMENT_ID,
            stage: 'top16',
            tableIndex: t,
            gameNumber: gNum,
            status: 'pending',
            isPublic: true,
            p1Id: pids[0] ?? '',
            p1Rank: 0,
            p1Vp: 0,
            p2Id: pids[1] ?? '',
            p2Rank: 0,
            p2Vp: 0,
            p3Id: pids[2] ?? '',
            p3Rank: 0,
            p3Vp: 0,
            p4Id: pids[3] ?? '',
            p4Rank: 0,
            p4Vp: 0,
            ownerId: adminUid,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function lockTop16AndAdvanceToFinal(
  tournament: TournamentDoc,
  players: PlayerDoc[],
  games: GameDoc[],
  adminUid: string
): Promise<void> {
  const path = `tournaments/${TOURNAMENT_ID}`;
  try {
    const playersMap = new Map(players.map((p) => [p.id, p]));
    const top16Tables = [
      tournament.top16Table0,
      tournament.top16Table1,
      tournament.top16Table2,
      tournament.top16Table3,
    ];

    const finalists: string[] = [];
    for (let t = 0; t < 4; t++) {
      const tablePids = top16Tables[t];
      const tableGames = games.filter((gm) => gm.stage === 'top16' && gm.tableIndex === t);
      const standings = computeTableStandings(tablePids, playersMap, tableGames, 1, 2);
      if (standings[0]) {
        finalists.push(standings[0].playerId);
      }
    }

    const existingGameIds = new Set(games.map((gm) => gm.id));
    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.update(doc(db, 'tournaments', TOURNAMENT_ID), {
      stage: 'final',
      top16Locked: true,
      finalLocked: false,
      finalTable: finalists,
      championId: '',
      runnerUpId: '',
      thirdPlaceId: '',
      updatedAt: now,
    });

    for (let gNum = 1; gNum <= 3; gNum++) {
      const gameId = `final_0_${gNum}`;
      const gameRef = doc(db, 'tournaments', TOURNAMENT_ID, 'games', gameId);
      if (existingGameIds.has(gameId)) {
        batch.update(gameRef, {
          status: 'pending',
          p1Id: finalists[0] ?? '',
          p1Rank: 0,
          p1Vp: 0,
          p2Id: finalists[1] ?? '',
          p2Rank: 0,
          p2Vp: 0,
          p3Id: finalists[2] ?? '',
          p3Rank: 0,
          p3Vp: 0,
          p4Id: finalists[3] ?? '',
          p4Rank: 0,
          p4Vp: 0,
          updatedAt: now,
        });
      } else {
        batch.set(gameRef, {
          id: gameId,
          tournamentId: TOURNAMENT_ID,
          stage: 'final',
          tableIndex: 0,
          gameNumber: gNum,
          status: 'pending',
          isPublic: true,
          p1Id: finalists[0] ?? '',
          p1Rank: 0,
          p1Vp: 0,
          p2Id: finalists[1] ?? '',
          p2Rank: 0,
          p2Vp: 0,
          p3Id: finalists[2] ?? '',
          p3Rank: 0,
          p3Vp: 0,
          p4Id: finalists[3] ?? '',
          p4Rank: 0,
          p4Vp: 0,
          ownerId: adminUid,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function lockFinalAndCrownChampion(
  tournament: TournamentDoc,
  players: PlayerDoc[],
  games: GameDoc[]
): Promise<void> {
  const path = `tournaments/${TOURNAMENT_ID}`;
  try {
    const playersMap = new Map(players.map((p) => [p.id, p]));
    const finalGames = games.filter((gm) => gm.stage === 'final' && gm.tableIndex === 0);
    const standings = computeTableStandings(tournament.finalTable, playersMap, finalGames, 1, 3);

    await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID), {
      stage: 'completed',
      finalLocked: true,
      championId: standings[0]?.playerId ?? '',
      runnerUpId: standings[1]?.playerId ?? '',
      thirdPlaceId: standings[2]?.playerId ?? '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reopenStage(targetStage: 'groups' | 'top16' | 'final'): Promise<void> {
  const path = `tournaments/${TOURNAMENT_ID}`;
  try {
    const updates: Record<string, unknown> = {
      stage: targetStage,
      updatedAt: serverTimestamp(),
    };
    if (targetStage === 'groups') {
      updates.groupsLocked = false;
      updates.top16Locked = false;
      updates.finalLocked = false;
      updates.championId = '';
      updates.runnerUpId = '';
      updates.thirdPlaceId = '';
    } else if (targetStage === 'top16') {
      updates.top16Locked = false;
      updates.finalLocked = false;
      updates.championId = '';
      updates.runnerUpId = '';
      updates.thirdPlaceId = '';
    } else if (targetStage === 'final') {
      updates.finalLocked = false;
      updates.championId = '';
      updates.runnerUpId = '';
      updates.thirdPlaceId = '';
    }
    await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePaymentRecord(
  playerId: string,
  paid: boolean,
  method: PaymentMethod,
  note: string
): Promise<void> {
  const path = `tournaments/${TOURNAMENT_ID}/payments/${playerId}`;
  try {
    await updateDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'payments', playerId), {
      paid,
      amount: paid ? FINANCIAL_MODEL.entryFee : 0,
      method: paid ? (method === 'unpaid' ? 'bit' : method) : 'unpaid',
      note: sanitizeString(note, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addExpenseRecord(
  category: ExpenseCategory,
  tableLabel: string,
  amount: number,
  note: string,
  adminUid: string
): Promise<void> {
  const expenseId = `exp_${Date.now()}`;
  const path = `tournaments/${TOURNAMENT_ID}/expenses/${expenseId}`;
  try {
    const cleanLabel = sanitizeString(tableLabel, 60) || 'שולחן כללי';
    const safeAmount = Math.max(0, Math.min(2000, Math.round(amount)));
    await setDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'expenses', expenseId), {
      id: expenseId,
      tournamentId: TOURNAMENT_ID,
      category,
      tableLabel: cleanLabel,
      amount: safeAmount,
      note: sanitizeString(note, 120),
      ownerId: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteExpenseRecord(expenseId: string): Promise<void> {
  const path = `tournaments/${TOURNAMENT_ID}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'tournaments', TOURNAMENT_ID, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
