import React, { useMemo, useState } from 'react';
import { Search, Trophy, X } from 'lucide-react';
import {
  FINANCIAL_MODEL,
  type GameDoc,
  type PlayerDoc,
  type TournamentDoc,
} from '../types/tournament';
import {
  computeTableStandings,
  getGroupLabel,
  getTop16TableLabel,
} from '../utils/tournamentEngine';
import { StandingsTableCard } from './StandingsTableCard';

interface PublicSpectatorViewProps {
  tournament: TournamentDoc;
  players: PlayerDoc[];
  games: GameDoc[];
  isAdminPreview?: boolean;
  onAdminEditTable?: (stage: 'groups' | 'top16' | 'final', tableIndex: number) => void;
}

type PublicTab = 'groups' | 'top16' | 'final' | 'rules';

export const PublicSpectatorView: React.FC<PublicSpectatorViewProps> = ({
  tournament,
  players,
  games,
  isAdminPreview = false,
  onAdminEditTable,
}) => {
  const initialTab: PublicTab =
    tournament.stage === 'completed' || tournament.stage === 'final'
      ? 'final'
      : tournament.stage === 'top16'
        ? 'top16'
        : 'groups';

  const [activeTab, setActiveTab] = useState<PublicTab>(initialTab);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const playersMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  // Compute all 8 Group Standings
  const groupTables = useMemo(() => {
    return Array.from({ length: 8 }, (_, g) => {
      const pids = players
        .filter((p) => p.groupIndex === g)
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((p) => p.id);
      const gGames = games.filter((gm) => gm.stage === 'groups' && gm.tableIndex === g);
      const rows = computeTableStandings(pids, playersMap, gGames, 2, 3);
      return { tableIndex: g, label: getGroupLabel(g), rows };
    });
  }, [players, games, playersMap]);

  // Compute 4 Top-16 Standings
  const top16Tables = useMemo(() => {
    const raw = [
      tournament.top16Table0,
      tournament.top16Table1,
      tournament.top16Table2,
      tournament.top16Table3,
    ];
    return raw.map((pids, idx) => {
      const tGames = games.filter((gm) => gm.stage === 'top16' && gm.tableIndex === idx);
      const rows = computeTableStandings(pids, playersMap, tGames, 1, 2);
      return { tableIndex: idx, label: getTop16TableLabel(idx), rows, hasPlayers: pids.length === 4 };
    });
  }, [tournament, games, playersMap]);

  // Compute Final Standings
  const finalStandings = useMemo(() => {
    const fGames = games.filter((gm) => gm.stage === 'final' && gm.tableIndex === 0);
    return computeTableStandings(tournament.finalTable, playersMap, fGames, 1, 3);
  }, [tournament, games, playersMap]);

  // Search suggestions for "Find My Rank"
  const matchingPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return players.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6);
  }, [players, searchQuery]);

  // Spotlight card data for the searched/selected player
  const trackedPlayerStatus = useMemo(() => {
    if (!selectedPlayerId) return null;
    const player = playersMap.get(selectedPlayerId);
    if (!player) return null;

    // Check Final first, then Top 16, then Groups
    const finalRow = finalStandings.find((r) => r.playerId === selectedPlayerId);
    if (finalRow) {
      return {
        player,
        stageLabel: 'שולחן הגמר',
        targetTab: 'final' as PublicTab,
        row: finalRow,
        cutoffLabel: 'הכרעת האלוף (סדרת 3 משחקים)',
      };
    }

    for (const t of top16Tables) {
      const tRow = t.rows.find((r) => r.playerId === selectedPlayerId);
      if (tRow) {
        return {
          player,
          stageLabel: `טופ 16 · ${t.label}`,
          targetTab: 'top16' as PublicTab,
          row: tRow,
          cutoffLabel: 'רק מקום 1 עולה לגמר',
        };
      }
    }

    const gTable = groupTables[player.groupIndex];
    const gRow = gTable?.rows.find((r) => r.playerId === selectedPlayerId);
    if (!gRow) return null;
    return {
      player,
      stageLabel: `שלב הבתים · ${gTable.label}`,
      targetTab: 'groups' as PublicTab,
      row: gRow,
      cutoffLabel: 'מקומות 1–2 עולים לטופ 16',
    };
  }, [selectedPlayerId, playersMap, finalStandings, top16Tables, groupTables]);

  const completedGroupsGames = games.filter(
    (g) => g.stage === 'groups' && g.status === 'completed'
  ).length;
  const completedTop16Games = games.filter(
    (g) => g.stage === 'top16' && g.status === 'completed'
  ).length;
  const completedFinalGames = games.filter(
    (g) => g.stage === 'final' && g.status === 'completed'
  ).length;

  return (
    <div className="space-y-6">
      {/* Champion Podium Banner (when Tournament Completed) */}
      {tournament.stage === 'completed' && tournament.championId && (
        <section className="bg-slate-900 text-white rounded-xl p-6 border border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="space-y-1">
              <div className="text-xs font-medium text-amber-400">
                אליפות קטאן 32 · טורניר הושלם
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold font-display flex items-center gap-3">
                <Trophy className="w-7 h-7 text-amber-400 shrink-0" aria-hidden="true" />
                <span>אלוף הטורניר: {playersMap.get(tournament.championId)?.name}</span>
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-6 text-right border-t sm:border-t-0 sm:border-r border-slate-700 pt-4 sm:pt-0 sm:pr-6">
              <div>
                <div className="text-xs text-amber-400">מקום 1 · 300 ₪</div>
                <div className="text-sm font-bold mt-0.5">
                  {playersMap.get(tournament.championId)?.name ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-300">מקום 2 · 200 ₪</div>
                <div className="text-sm font-bold mt-0.5">
                  {playersMap.get(tournament.runnerUpId)?.name ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-amber-600">מקום 3 · 100 ₪</div>
                <div className="text-sm font-bold mt-0.5">
                  {playersMap.get(tournament.thirdPlaceId)?.name ?? '—'}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Top Toolbar: Stage Navigation + Find My Rank Personal Tracker */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Stage Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'groups', label: `שלב הבתים (${completedGroupsGames}/24)` },
                { id: 'top16', label: `טופ 16 (${completedTop16Games}/8)` },
                { id: 'final', label: `הגמר (${completedFinalGames}/3)` },
                { id: 'rules', label: 'פרסים וניקוד' },
              ] as { id: PublicTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                  activeTab === t.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Find My Standing Input */}
          <div className="relative w-full sm:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="מצא את הדירוג שלי והמרחק מהקו..."
              className="w-full pr-9 pl-8 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {(searchQuery || selectedPlayerId) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedPlayerId('');
                }}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="נקה חיפוש"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            {matchingPlayers.length > 0 && (
              <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg divide-y divide-slate-100">
                {matchingPlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlayerId(p.id);
                      setSearchQuery(p.name);
                      if (tournament.finalTable.includes(p.id)) {
                        setActiveTab('final');
                      } else if (
                        [
                          ...tournament.top16Table0,
                          ...tournament.top16Table1,
                          ...tournament.top16Table2,
                          ...tournament.top16Table3,
                        ].includes(p.id)
                      ) {
                        setActiveTab('top16');
                      } else {
                        setActiveTab('groups');
                      }
                    }}
                    className="w-full px-3 py-2 text-right text-xs hover:bg-blue-50 flex items-center justify-between cursor-pointer"
                  >
                    <span className="font-medium text-slate-900">{p.name}</span>
                    <span className="text-slate-400">
                      {getGroupLabel(p.groupIndex)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Personal Status Spotlight Strip */}
        {trackedPlayerStatus && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 bg-blue-50/60 -mx-4 -mb-4 px-4 py-3.5 rounded-b-xl">
            <div>
              <div className="text-xs text-blue-700 font-medium">
                {trackedPlayerStatus.stageLabel} · {trackedPlayerStatus.cutoffLabel}
              </div>
              <div className="text-base font-bold text-slate-900 font-display mt-0.5">
                {trackedPlayerStatus.player.name} — מקום{' '}
                <span className="font-mono tabular-nums">
                  {trackedPlayerStatus.row.position}
                </span>{' '}
                מתוך 4
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs tabular-nums">
              <div>
                <div className="text-slate-500">נקודות טורניר</div>
                <div className="text-base font-bold font-mono text-slate-900">
                  {trackedPlayerStatus.row.tournamentPoints} נק׳
                </div>
              </div>
              <div>
                <div className="text-slate-500">סך VP (שובר שוויון)</div>
                <div className="text-base font-bold font-mono text-slate-900">
                  {trackedPlayerStatus.row.totalVp} VP
                </div>
              </div>
              <div>
                <div className="text-slate-500">מצב מול הקו האדום</div>
                <div
                  className={`text-sm font-bold ${
                    trackedPlayerStatus.row.gamesPlayed === 0
                      ? 'text-slate-600'
                      : trackedPlayerStatus.row.aboveRedLine
                        ? 'text-emerald-700'
                        : 'text-red-600'
                  }`}
                >
                  {trackedPlayerStatus.row.redLineLabel}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* TAB: GROUPS (All 8 Groups) */}
      {activeTab === 'groups' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <h2 className="text-lg font-bold text-slate-900 font-display">
              שלב הבתים — 8 בתים · 32 שחקנים
            </h2>
            <p className="text-xs text-slate-500">
              3 משחקים ברצף בכל בית · 2 המובילים מכל בית (מעל הקו האדום) מעפילים לטופ 16
            </p>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {groupTables.map((gt) => (
              <StandingsTableCard
                key={gt.tableIndex}
                title={gt.label}
                subtitle="Top 2 מעפילים"
                rows={gt.rows}
                cutoffRank={2}
                expectedGamesCount={3}
                redLineCaption="הקו האדום · מעפילים לטופ 16"
                highlightPlayerId={selectedPlayerId}
                onEnterResult={
                  isAdminPreview && !tournament.groupsLocked && onAdminEditTable
                    ? () => onAdminEditTable('groups', gt.tableIndex)
                    : undefined
                }
              />
            ))}
          </div>
        </div>
      )}

      {/* TAB: TOP 16 (4 Tables) */}
      {activeTab === 'top16' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <h2 className="text-lg font-bold text-slate-900 font-display">
              שלב הטופ 16 — 4 שולחנות נוקאאוט חלקי
            </h2>
            <p className="text-xs text-slate-500">
              2 משחקים ברצף בכל שולחן · הניקוד מתאפס · המנצח הבלעדי מכל שולחן מעפיל לגמר
            </p>
          </div>

          {tournament.top16Table0.length === 4 ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {top16Tables.map((tt) => (
                <StandingsTableCard
                  key={tt.tableIndex}
                  title={tt.label}
                  subtitle="מנצח בלעדי לגמר"
                  rows={tt.rows}
                  cutoffRank={1}
                  expectedGamesCount={2}
                  redLineCaption="הקו האדום · מנצח בלעדי לגמר"
                  showOriginGroup
                  highlightPlayerId={selectedPlayerId}
                  onEnterResult={
                    isAdminPreview && !tournament.top16Locked && onAdminEditTable
                      ? () => onAdminEditTable('top16', tt.tableIndex)
                      : undefined
                  }
                />
              ))}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <h3 className="text-base font-bold text-slate-900 font-display">
                שלב הטופ 16 טרם הוגרל
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                עם סיום ונעילת שלב הבתים, 16 המעפילים (2 מכל בית) יוגרלו אוטומטית ל-4 שולחנות ויופיעו כאן בזמן אמת.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB: FINAL */}
      {activeTab === 'final' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <h2 className="text-lg font-bold text-slate-900 font-display">
              שולחן הגמר — סדרת 3 משחקים להכרעת האלוף
            </h2>
            <p className="text-xs text-slate-500">
              4 המנצחים משולחנות הטופ 16 · ניקוד מאופס · חלוקת פרסים למקומות 1–3
            </p>
          </div>

          {tournament.finalTable.length === 4 ? (
            <div className="max-w-3xl">
              <StandingsTableCard
                title="שולחן הגמר"
                subtitle="סדרת 3 משחקים"
                rows={finalStandings}
                cutoffRank={1}
                expectedGamesCount={3}
                showOriginGroup
                isFinalStage
                highlightPlayerId={selectedPlayerId}
                onEnterResult={
                  isAdminPreview && !tournament.finalLocked && onAdminEditTable
                    ? () => onAdminEditTable('final', 0)
                    : undefined
                }
              />
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <h3 className="text-base font-bold text-slate-900 font-display">
                שולחן הגמר טרם נקבע
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                4 המנצחים הבלעדיים מ-4 שולחנות הטופ 16 יעפילו לכאן לסדרת הגמר בת 3 המשחקים.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB: RULES & PRIZE POOL (Public safe summary — zero personal payment data) */}
      {activeTab === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 font-display">
              מבנה הטורניר ושיטת הניקוד
            </h2>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">שיטת ניקוד לכל משחק</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900">
                  1: 5 נק׳ · 2: 3 נק׳ · 3: 2 נק׳ · 4: 1 נק׳
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">שובר שוויון</dt>
                <dd className="font-medium text-slate-900 text-left">
                  סך נקודות הניצחון (VP) בשלב
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">שלב הבתים</dt>
                <dd className="text-slate-900 text-left">
                  8 בתים × 4 שחקנים · 3 משחקים ברצף · Top 2 עולים
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">טופ 16 (נוקאאוט חלקי)</dt>
                <dd className="text-slate-900 text-left">
                  4 שולחנות אקראיים · 2 משחקים · מקום 1 בלבד עולה
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-slate-500">הגמר הגדול</dt>
                <dd className="text-slate-900 text-left">
                  4 פיינליסטים · סדרת 3 משחקים · איפוס ניקוד
                </dd>
              </div>
            </dl>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 font-display">
              קופת הפרסים והמודל הכלכלי (1,600 ₪)
            </h2>
            <p className="text-xs text-slate-500">
              דמי כניסה: {FINANCIAL_MODEL.entryFee} ₪ לשחקן (32 משתתפים)
            </p>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-medium text-slate-900">מקום ראשון (אלוף הטורניר)</dt>
                <dd className="font-mono font-bold tabular-nums text-amber-700">
                  300 ₪
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-medium text-slate-900">מקום שני</dt>
                <dd className="font-mono font-bold tabular-nums text-slate-700">
                  200 ₪
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-medium text-slate-900">מקום שלישי</dt>
                <dd className="font-mono font-bold tabular-nums text-slate-700">
                  100 ₪
                </dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-medium text-blue-800">
                  תקציב פיצה שמש ושתייה לכל השולחנות
                </dt>
                <dd className="font-mono font-bold tabular-nums text-blue-800">
                  1,000 ₪
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}
    </div>
  );
};
