import {
  GROUP_LETTERS,
  RANK_POINTS,
  type GameDoc,
  type GameSlotInput,
  type PlayerDoc,
  type PlayerGameBreakdown,
  type TableStandingRow,
} from '../types/tournament';

export const DEFAULT_PLAYER_NAMES: string[] = [
  // בית א׳
  'עומר לוי', 'נועה כהן', 'איתי מזרחי', 'תמר אברהם',
  // בית ב׳
  'יואב פרידמן', 'מאיה שפירא', 'דניאל ביטון', 'שירה גולן',
  // בית ג׳
  'אלון דהן', 'יעל ברק', 'גיא אזולאי', 'רוני כץ',
  // בית ד׳
  'עידו פרץ', 'מיכל רוזן', 'אריאל חדד', 'ליאור שמש',
  // בית ה׳
  'נדב מלכה', 'הילה אוחיון', 'תומר סגל', 'עדי וקנין',
  // בית ו׳
  'אופיר גבאי', 'קרן לביא', 'רן אלקיים', 'דנה חן',
  // בית ז׳
  'אורן נחמיאס', 'שני בר', 'יותם צור', 'מעיין דיין',
  // בית ח׳
  'אמיר סויסה', 'טל הרשקוביץ', 'רועי ברוך', 'ענבל מור',
];

export function rankToPoints(rank: number): number {
  return RANK_POINTS[rank] ?? 0;
}

export function getGroupLabel(groupIndex: number): string {
  return `בית ${GROUP_LETTERS[groupIndex] ?? String(groupIndex + 1)}`;
}

export function getTop16TableLabel(tableIndex: number): string {
  return `שולחן ${tableIndex + 1}`;
}

export function extractGameSlots(game: GameDoc): GameSlotInput[] {
  return [
    { playerId: game.p1Id, rank: game.p1Rank, vp: game.p1Vp },
    { playerId: game.p2Id, rank: game.p2Rank, vp: game.p2Vp },
    { playerId: game.p3Id, rank: game.p3Rank, vp: game.p3Vp },
    { playerId: game.p4Id, rank: game.p4Rank, vp: game.p4Vp },
  ];
}

export function computeTableStandings(
  playerIds: string[],
  playersMap: Map<string, PlayerDoc>,
  tableGames: GameDoc[],
  cutoffRank: number,
  expectedGamesCount: number
): TableStandingRow[] {
  const sortedGames = [...tableGames].sort((a, b) => a.gameNumber - b.gameNumber);

  const rawRows = playerIds.map((pid) => {
    const player = playersMap.get(pid);
    let gamesPlayed = 0;
    let tournamentPoints = 0;
    let totalVp = 0;
    let firstPlaces = 0;
    let bestVp = 0;
    const gameBreakdown: PlayerGameBreakdown[] = [];

    for (let gNum = 1; gNum <= expectedGamesCount; gNum++) {
      const game = sortedGames.find((g) => g.gameNumber === gNum);
      if (game && game.status === 'completed') {
        const slot = extractGameSlots(game).find((s) => s.playerId === pid);
        if (slot && slot.rank >= 1 && slot.rank <= 4) {
          const pts = rankToPoints(slot.rank);
          gamesPlayed += 1;
          tournamentPoints += pts;
          totalVp += slot.vp;
          if (slot.rank === 1) firstPlaces += 1;
          if (slot.vp > bestVp) bestVp = slot.vp;
          gameBreakdown.push({
            gameNumber: gNum,
            gameId: game.id,
            rank: slot.rank,
            vp: slot.vp,
            points: pts,
            completed: true,
          });
          continue;
        }
      }
      gameBreakdown.push({
        gameNumber: gNum,
        gameId: game?.id ?? '',
        rank: 0,
        vp: 0,
        points: 0,
        completed: false,
      });
    }

    return {
      playerId: pid,
      playerName: player?.name ?? pid,
      originGroupIndex: player?.groupIndex ?? 0,
      seatIndex: player?.seatIndex ?? 0,
      gamesPlayed,
      tournamentPoints,
      totalVp,
      firstPlaces,
      bestVp,
      gameBreakdown,
    };
  });

  // Sort: 1. Tournament Points DESC -> 2. Total VP DESC (Tiebreaker) -> 3. 1st places DESC -> 4. Best VP DESC -> 5. Seat order
  rawRows.sort((a, b) => {
    if (b.tournamentPoints !== a.tournamentPoints) {
      return b.tournamentPoints - a.tournamentPoints;
    }
    if (b.totalVp !== a.totalVp) {
      return b.totalVp - a.totalVp;
    }
    if (b.firstPlaces !== a.firstPlaces) {
      return b.firstPlaces - a.firstPlaces;
    }
    if (b.bestVp !== a.bestVp) {
      return b.bestVp - a.bestVp;
    }
    return a.seatIndex - b.seatIndex;
  });

  const cutoffRow = rawRows[cutoffRank - 1];
  const firstBelowRow = rawRows[cutoffRank];
  const anyGamesPlayed = rawRows.some((r) => r.gamesPlayed > 0);

  return rawRows.map((row, idx) => {
    const position = idx + 1;
    const aboveRedLine = position <= cutoffRank;

    const tiedWithPrev =
      idx > 0 &&
      row.gamesPlayed > 0 &&
      rawRows[idx - 1].gamesPlayed > 0 &&
      rawRows[idx - 1].tournamentPoints === row.tournamentPoints;
    const tiedWithNext =
      idx < rawRows.length - 1 &&
      row.gamesPlayed > 0 &&
      rawRows[idx + 1].gamesPlayed > 0 &&
      rawRows[idx + 1].tournamentPoints === row.tournamentPoints;
    const tiedOnPoints = tiedWithPrev || tiedWithNext;

    let redLineLabel = 'טרם שוחק';
    let redLinePointsDelta = 0;
    let redLineVpDelta = 0;

    if (anyGamesPlayed && cutoffRow && firstBelowRow) {
      if (aboveRedLine) {
        const ptsMargin = row.tournamentPoints - firstBelowRow.tournamentPoints;
        const vpMargin = row.totalVp - firstBelowRow.totalVp;
        redLinePointsDelta = ptsMargin;
        redLineVpDelta = vpMargin;

        if (ptsMargin > 0) {
          redLineLabel = `+${ptsMargin} נק׳ מעל הקו`;
        } else if (vpMargin > 0) {
          redLineLabel = `שובר שוויון (+${vpMargin} VP)`;
        } else {
          redLineLabel = 'שוויון על הקו';
        }
      } else {
        const ptsGap = cutoffRow.tournamentPoints - row.tournamentPoints;
        const vpGap = cutoffRow.totalVp - row.totalVp;
        redLinePointsDelta = -ptsGap;
        redLineVpDelta = -vpGap;

        if (ptsGap > 0) {
          redLineLabel = `-${ptsGap} נק׳ מהקו`;
        } else if (vpGap > 0) {
          redLineLabel = `חסר ${vpGap} VP לעלייה`;
        } else {
          redLineLabel = 'שוויון על הקו';
        }
      }
    }

    return {
      playerId: row.playerId,
      playerName: row.playerName,
      originGroupIndex: row.originGroupIndex,
      position,
      gamesPlayed: row.gamesPlayed,
      tournamentPoints: row.tournamentPoints,
      totalVp: row.totalVp,
      firstPlaces: row.firstPlaces,
      bestVp: row.bestVp,
      aboveRedLine,
      tiedOnPoints,
      redLineLabel,
      redLinePointsDelta,
      redLineVpDelta,
      gameBreakdown: row.gameBreakdown,
    };
  });
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface GroupQualifier {
  playerId: string;
  originGroupIndex: number;
  groupRank: 1 | 2;
}

/**
 * Randomly distributes 16 qualifiers (8 group winners + 8 runners-up) into 4 Top-16 tables.
 * Places 2 group winners and 2 runners-up at each table while avoiding same-group rematches.
 */
export function drawTop16Tables(qualifiers: GroupQualifier[]): [string[], string[], string[], string[]] {
  const winners = shuffleArray(qualifiers.filter((q) => q.groupRank === 1));
  const runnersUp = shuffleArray(qualifiers.filter((q) => q.groupRank === 2));

  // Try up to 40 random permutations to guarantee zero same-group collisions
  for (let attempt = 0; attempt < 40; attempt++) {
    const shuffledWinners = attempt === 0 ? winners : shuffleArray(winners);
    const shuffledRunners = attempt === 0 ? runnersUp : shuffleArray(runnersUp);

    const tables: GroupQualifier[][] = [[], [], [], []];
    for (let i = 0; i < 8; i++) {
      tables[Math.floor(i / 2)].push(shuffledWinners[i]);
    }
    for (let i = 0; i < 8; i++) {
      tables[Math.floor(i / 2)].push(shuffledRunners[i]);
    }

    const hasCollision = tables.some((table) => {
      const groups = new Set(table.map((q) => q.originGroupIndex));
      return groups.size < table.length;
    });

    if (!hasCollision) {
      return [
        tables[0].map((q) => q.playerId),
        tables[1].map((q) => q.playerId),
        tables[2].map((q) => q.playerId),
        tables[3].map((q) => q.playerId),
      ];
    }
  }

  // Fallback pure random draw if collision-free permutation wasn't hit
  const fallback = shuffleArray(qualifiers).map((q) => q.playerId);
  return [
    fallback.slice(0, 4),
    fallback.slice(4, 8),
    fallback.slice(8, 12),
    fallback.slice(12, 16),
  ];
}

export function validateGameSlots(slots: GameSlotInput[]): string | null {
  if (slots.length !== 4) return 'יש להזין תוצאה עבור 4 שחקנים בדיוק.';
  const ranks = slots.map((s) => s.rank);
  const rankSet = new Set(ranks);
  if (ranks.some((r) => !Number.isInteger(r) || r < 1 || r > 4)) {
    return 'יש לבחור מיקום סופי (1 עד 4) לכל שחקן.';
  }
  if (rankSet.size !== 4) {
    return 'כל מיקום (מקום 1, 2, 3, 4) חייב להיבחר פעם אחת בלבד.';
  }
  if (slots.some((s) => !Number.isInteger(s.vp) || s.vp < 0 || s.vp > 30)) {
    return 'כמות ה-VP חייבת להיות מספר שלם בין 0 ל-30.';
  }
  return null;
}

export function autoRankByVp(slots: GameSlotInput[]): GameSlotInput[] {
  const indexed = slots.map((s, idx) => ({ ...s, idx }));
  indexed.sort((a, b) => b.vp - a.vp || a.idx - b.idx);
  const rankMap = new Map<number, number>();
  indexed.forEach((item, pos) => {
    rankMap.set(item.idx, pos + 1);
  });
  return slots.map((s, idx) => ({
    ...s,
    rank: rankMap.get(idx) ?? 4,
  }));
}
