import React, { useMemo, useState } from 'react';
import { Lock, Shuffle, Trophy, Unlock, AlertTriangle, ArrowLeft } from 'lucide-react';
import type { GameDoc, PlayerDoc, TournamentDoc } from '../types/tournament';
import {
  computeTableStandings,
  getGroupLabel,
  getTop16TableLabel,
} from '../utils/tournamentEngine';
import {
  lockFinalAndCrownChampion,
  lockGroupsAndDrawTop16,
  lockTop16AndAdvanceToFinal,
  reopenStage,
} from '../services/tournamentService';

interface StageManagerViewProps {
  tournament: TournamentDoc;
  players: PlayerDoc[];
  games: GameDoc[];
  adminUid: string;
  onStageChanged: (stage: 'groups' | 'top16' | 'final', message: string) => void;
}

export const StageManagerView: React.FC<StageManagerViewProps> = ({
  tournament,
  players,
  games,
  adminUid,
  onStageChanged,
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    'lockGroups' | 'redrawTop16' | 'lockTop16' | 'lockFinal' | 'reopenGroups' | 'reopenTop16' | 'reopenFinal' | null
  >(null);

  const playersMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  // Groups completion & projected Top 16 qualifiers
  const groupSummary = useMemo(() => {
    const groups = Array.from({ length: 8 }, (_, g) => {
      const pids = players
        .filter((p) => p.groupIndex === g)
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((p) => p.id);
      const gGames = games.filter((gm) => gm.stage === 'groups' && gm.tableIndex === g);
      const completed = gGames.filter((gm) => gm.status === 'completed').length;
      const standings = computeTableStandings(pids, playersMap, gGames, 2, 3);
      return {
        groupIndex: g,
        label: getGroupLabel(g),
        completed,
        top2: standings.slice(0, 2),
      };
    });
    const totalCompleted = groups.reduce((acc, g) => acc + g.completed, 0);
    return { groups, totalCompleted };
  }, [players, games, playersMap]);

  // Top 16 completion & projected 4 finalists
  const top16Summary = useMemo(() => {
    const tables = [
      tournament.top16Table0,
      tournament.top16Table1,
      tournament.top16Table2,
      tournament.top16Table3,
    ].map((pids, tIdx) => {
      const tGames = games.filter((gm) => gm.stage === 'top16' && gm.tableIndex === tIdx);
      const completed = tGames.filter((gm) => gm.status === 'completed').length;
      const standings = computeTableStandings(pids, playersMap, tGames, 1, 2);
      return {
        tableIndex: tIdx,
        label: getTop16TableLabel(tIdx),
        completed,
        leader: standings[0] ?? null,
        hasPlayers: pids.length === 4,
      };
    });
    const totalCompleted = tables.reduce((acc, t) => acc + t.completed, 0);
    return { tables, totalCompleted };
  }, [tournament, games, playersMap]);

  // Final completion & standings
  const finalSummary = useMemo(() => {
    const fGames = games.filter((gm) => gm.stage === 'final' && gm.tableIndex === 0);
    const completed = fGames.filter((gm) => gm.status === 'completed').length;
    const standings = computeTableStandings(
      tournament.finalTable,
      playersMap,
      fGames,
      1,
      3
    );
    return { completed, standings, hasPlayers: tournament.finalTable.length === 4 };
  }, [tournament, games, playersMap]);

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    setBusyAction(confirmAction);
    try {
      if (confirmAction === 'lockGroups' || confirmAction === 'redrawTop16') {
        await lockGroupsAndDrawTop16(players, games, adminUid);
        onStageChanged(
          'top16',
          confirmAction === 'redrawTop16'
            ? 'שולחנות הטופ 16 הוגרלו מחדש ואופסו.'
            : 'שלב הבתים ננעל! 16 המעפילים שובצו אקראית ל-4 שולחנות טופ 16 עם איפוס ניקוד.'
        );
      } else if (confirmAction === 'lockTop16') {
        await lockTop16AndAdvanceToFinal(tournament, players, games, adminUid);
        onStageChanged(
          'final',
          'שלב הטופ 16 ננעל! 4 המנצחים הבלעדיים עלו לשולחן הגמר עם איפוס ניקוד.'
        );
      } else if (confirmAction === 'lockFinal') {
        await lockFinalAndCrownChampion(tournament, players, games);
        onStageChanged('final', 'הגמר ננעל ואלוף הטורניר הוכרז רשמית!');
      } else if (confirmAction === 'reopenGroups') {
        await reopenStage('groups');
        onStageChanged('groups', 'שלב הבתים נפתח מחדש לעריכת תוצאות.');
      } else if (confirmAction === 'reopenTop16') {
        await reopenStage('top16');
        onStageChanged('top16', 'שלב הטופ 16 נפתח מחדש לעריכת תוצאות.');
      } else if (confirmAction === 'reopenFinal') {
        await reopenStage('final');
        onStageChanged('final', 'שלב הגמר נפתח מחדש לעריכת תוצאות.');
      }
    } finally {
      setBusyAction(null);
      setConfirmAction(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Stage Progression Overview */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-display">
              מנהל שלבי הטורניר
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              מעבר אוטומטי בין שלבים: משיכת המעפילים, הגרלה אקראית של שולחנות חדשים ואיפוס ניקוד בכל שלב.
            </p>
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            שלב פעיל כרגע:{' '}
            <strong className="text-blue-700 font-semibold">
              {tournament.stage === 'groups'
                ? 'שלב הבתים (מוקדמות)'
                : tournament.stage === 'top16'
                  ? 'שלב הטופ 16'
                  : tournament.stage === 'final'
                    ? 'שולחן הגמר'
                    : 'הטורניר הושלם'}
            </strong>
          </div>
        </div>

        {/* 3 Stage Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-5">
          {/* STAGE 1: GROUPS */}
          <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between bg-slate-50/40">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 font-display">
                  01. שלב הבתים (32 ← 16)
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  {groupSummary.totalCompleted}/24 משחקים
                </span>
              </div>

              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-700 transition-all"
                  style={{ width: `${(groupSummary.totalCompleted / 24) * 100}%` }}
                />
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                8 בתים · 3 משחקים ברצף לכל בית · 2 המובילים מכל בית (Top 2) מעפילים להגרלת 4 שולחנות טופ 16.
              </p>

              {/* 8 Groups Mini Status */}
              <div className="divide-y divide-slate-200/70 border border-slate-200 rounded-lg bg-white text-xs">
                {groupSummary.groups.map((g) => (
                  <div
                    key={g.groupIndex}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-800 whitespace-nowrap">
                        {g.label}
                      </span>
                      <span className="text-slate-500 truncate">
                        {g.completed > 0
                          ? g.top2.map((r) => r.playerName).join(', ')
                          : 'טרם שוחק'}
                      </span>
                    </div>
                    <span
                      className={`font-mono tabular-nums whitespace-nowrap ${
                        g.completed === 3
                          ? 'text-emerald-700 font-semibold'
                          : 'text-slate-400'
                      }`}
                    >
                      {g.completed}/3
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-200 space-y-2">
              {!tournament.groupsLocked ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmAction('lockGroups')}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>נעל שלב בתים והגרל טופ 16</span>
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-emerald-700 font-medium">
                    שלב הבתים נעול · 16 המעפילים שובצו לטופ 16
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setConfirmAction('reopenGroups')}
                    className="w-full py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>פתח שלב בתים מחדש לעריכה</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* STAGE 2: TOP 16 */}
          <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between bg-slate-50/40">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 font-display">
                  02. שלב הטופ 16 (16 ← 4)
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  {top16Summary.totalCompleted}/8 משחקים
                </span>
              </div>

              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-700 transition-all"
                  style={{ width: `${(top16Summary.totalCompleted / 8) * 100}%` }}
                />
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                4 שולחנות · 2 משחקים ברצף לכל שולחן · ניקוד מאופס · המנצח הבלעדי מכל שולחן מעפיל לגמר.
              </p>

              <div className="divide-y divide-slate-200/70 border border-slate-200 rounded-lg bg-white text-xs">
                {top16Summary.tables.map((t) => (
                  <div
                    key={t.tableIndex}
                    className="px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800 ml-2">
                        {t.label}
                      </span>
                      <span className="text-slate-500">
                        {!t.hasPlayers
                          ? 'ממתין לנעילת הבתים'
                          : t.completed > 0 && t.leader
                            ? `מוביל: ${t.leader.playerName} (${t.leader.tournamentPoints} נק׳)`
                            : 'הוגרל · טרם שוחק'}
                      </span>
                    </div>
                    <span
                      className={`font-mono tabular-nums whitespace-nowrap ${
                        t.completed === 2
                          ? 'text-emerald-700 font-semibold'
                          : 'text-slate-400'
                      }`}
                    >
                      {t.completed}/2
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-200 space-y-2">
              {!tournament.groupsLocked ? (
                <div className="text-xs text-slate-400 text-center py-2">
                  יש לנעול תחילה את שלב הבתים
                </div>
              ) : !tournament.top16Locked ? (
                <>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setConfirmAction('lockTop16')}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>נעל טופ 16 והעלה 4 מנצחים לגמר</span>
                  </button>
                  {top16Summary.totalCompleted === 0 && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setConfirmAction('redrawTop16')}
                      className="w-full py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>הגרל מחדש 4 שולחנות טופ 16</span>
                    </button>
                  )}
                </>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-emerald-700 font-medium">
                    טופ 16 נעול · 4 הפיינליסטים עלו לגמר
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setConfirmAction('reopenTop16')}
                    className="w-full py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>פתח טופ 16 מחדש לעריכה</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* STAGE 3: FINAL */}
          <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between bg-slate-50/40">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 font-display">
                  03. הגמר הגדול (4 ← אלוף)
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  {finalSummary.completed}/3 משחקים
                </span>
              </div>

              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-600 transition-all"
                  style={{ width: `${(finalSummary.completed / 3) * 100}%` }}
                />
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                4 הפיינליסטים משחקים סדרה של 3 משחקים ברצף · חלוקת פרסים: 300 ₪ למקום 1 · 200 ₪ לשני · 100 ₪ לשלישי.
              </p>

              <div className="divide-y divide-slate-200/70 border border-slate-200 rounded-lg bg-white text-xs">
                {finalSummary.hasPlayers ? (
                  finalSummary.standings.map((row) => (
                    <div
                      key={row.playerId}
                      className="px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-500">
                          #{row.position}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {row.playerName}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-600">
                        {row.tournamentPoints} נק׳ · {row.totalVp} VP
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="px-3 py-6 text-center text-slate-400">
                    4 הפיינליסטים יופיעו כאן לאחר נעילת שלב הטופ 16
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-200 space-y-2">
              {!tournament.top16Locked ? (
                <div className="text-xs text-slate-400 text-center py-2">
                  יש לנעול תחילה את שלב הטופ 16
                </div>
              ) : !tournament.finalLocked ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmAction('lockFinal')}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>נעל גמר והכרז על אלוף הטורניר</span>
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-amber-800 font-semibold">
                    הטורניר הושלם! אלוף: {playersMap.get(tournament.championId)?.name ?? '—'}
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setConfirmAction('reopenFinal')}
                    className="w-full py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>פתח גמר מחדש לעריכה</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Inline Confirmation Dialog */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 font-display">
                  {confirmAction === 'lockGroups' && 'אישור נעילת שלב הבתים והגרלת טופ 16'}
                  {confirmAction === 'redrawTop16' && 'אישור הגרלה מחדש של שולחנות הטופ 16'}
                  {confirmAction === 'lockTop16' && 'אישור נעילת טופ 16 ועלייה לגמר'}
                  {confirmAction === 'lockFinal' && 'אישור נעילת הגמר והכרזת האלוף'}
                  {confirmAction === 'reopenGroups' && 'פתיחת שלב הבתים מחדש'}
                  {confirmAction === 'reopenTop16' && 'פתיחת שלב הטופ 16 מחדש'}
                  {confirmAction === 'reopenFinal' && 'פתיחת שלב הגמר מחדש'}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {confirmAction === 'lockGroups' &&
                    (groupSummary.totalCompleted < 24
                      ? `שים לב: הוזנו עד כה ${groupSummary.totalCompleted} מתוך 24 משחקים בשלב הבתים. האם להמשיך בכל זאת, למשוך את 2 המובילים הנוכחיים מכל בית ולהגריל 4 שולחנות טופ 16?`
                      : 'כל 24 משחקי הבתים הושלמו! הפעולה תמשוך את 16 המעפילים (Top 2 מכל בית), תגריל אקראית 4 שולחנות חדשים ותאפס ניקוד לשלב הבא.')}
                  {confirmAction === 'redrawTop16' &&
                    'פעולה זו תגריל מחדש את 16 המעפילים ל-4 שולחנות אקראיים ותאפס את משחקי הטופ 16.'}
                  {confirmAction === 'lockTop16' &&
                    (top16Summary.totalCompleted < 8
                      ? `שים לב: הוזנו ${top16Summary.totalCompleted} מתוך 8 משחקים בטופ 16. האם להעלות בכל זאת את המוביל מכל שולחן לגמר?`
                      : 'כל 8 משחקי הטופ 16 הושלמו! 4 המנצחים הבלעדיים יעלו לשולחן הגמר והניקוד יאופס לסדרת 3 המשחקים.')}
                  {confirmAction === 'lockFinal' &&
                    (finalSummary.completed < 3
                      ? `שים לב: הוזנו ${finalSummary.completed} מתוך 3 משחקי גמר. האם לנעול ולהכריז על הפודיום לפי המצב הנוכחי?`
                      : 'כל 3 משחקי הגמר הושלמו! הפעולה תנעל את הפודיום הרשמי ותציג את האלוף בתצוגת הצופים.')}
                  {(confirmAction === 'reopenGroups' ||
                    confirmAction === 'reopenTop16' ||
                    confirmAction === 'reopenFinal') &&
                    'השלב ייפתח מחדש לעריכת תוצאות. לאחר התיקון ניתן לנעול אותו שוב.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={executeConfirmedAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{busyAction ? 'מבצע...' : 'אשר ובצע'}</span>
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
