import React, { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw, Sparkles } from 'lucide-react';
import type {
  GameDoc,
  GameSlotInput,
  GameStage,
  PlayerDoc,
  TournamentDoc,
} from '../types/tournament';
import {
  autoRankByVp,
  computeTableStandings,
  extractGameSlots,
  getGroupLabel,
  getTop16TableLabel,
  rankToPoints,
  validateGameSlots,
} from '../utils/tournamentEngine';
import { clearGameResult, saveGameResult } from '../services/tournamentService';
import { StandingsTableCard } from './StandingsTableCard';

interface DualResultEntryPanelProps {
  tournament: TournamentDoc;
  players: PlayerDoc[];
  games: GameDoc[];
  initialStage?: GameStage;
  initialTableIndex?: number;
  onSaved?: (message: string) => void;
}

export const DualResultEntryPanel: React.FC<DualResultEntryPanelProps> = ({
  tournament,
  players,
  games,
  initialStage,
  initialTableIndex = 0,
  onSaved,
}) => {
  const defaultStage: GameStage =
    initialStage ??
    (tournament.stage === 'completed' ? 'final' : tournament.stage);

  const [selectedStage, setSelectedStage] = useState<GameStage>(defaultStage);
  const [selectedTableIndex, setSelectedTableIndex] = useState<number>(initialTableIndex);
  const [selectedGameNumber, setSelectedGameNumber] = useState<number>(1);
  const [slots, setSlots] = useState<GameSlotInput[]>([]);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const playersMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  useEffect(() => {
    if (initialStage) {
      setSelectedStage(initialStage);
    }
    setSelectedTableIndex(initialTableIndex);
  }, [initialStage, initialTableIndex]);

  const tableCount =
    selectedStage === 'groups' ? 8 : selectedStage === 'top16' ? 4 : 1;
  const gamesPerTable = selectedStage === 'top16' ? 2 : 3;
  const cutoffRank = selectedStage === 'groups' ? 2 : 1;

  const isStageLocked =
    (selectedStage === 'groups' && tournament.groupsLocked) ||
    (selectedStage === 'top16' && tournament.top16Locked) ||
    (selectedStage === 'final' && tournament.finalLocked);

  const isStageAvailable =
    selectedStage === 'groups' ||
    (selectedStage === 'top16' && tournament.top16Table0.length === 4) ||
    (selectedStage === 'final' && tournament.finalTable.length === 4);

  // Ensure tableIndex & gameNumber stay in bounds when stage switches
  const safeTableIndex = Math.min(selectedTableIndex, tableCount - 1);
  const safeGameNumber = Math.min(selectedGameNumber, gamesPerTable);

  const tableGames = useMemo(
    () =>
      games
        .filter(
          (g) => g.stage === selectedStage && g.tableIndex === safeTableIndex
        )
        .sort((a, b) => a.gameNumber - b.gameNumber),
    [games, selectedStage, safeTableIndex]
  );

  const activeGame = useMemo(
    () => tableGames.find((g) => g.gameNumber === safeGameNumber) ?? null,
    [tableGames, safeGameNumber]
  );

  const tablePlayerIds = useMemo(() => {
    if (selectedStage === 'groups') {
      return players
        .filter((p) => p.groupIndex === safeTableIndex)
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((p) => p.id);
    }
    if (selectedStage === 'top16') {
      const lists = [
        tournament.top16Table0,
        tournament.top16Table1,
        tournament.top16Table2,
        tournament.top16Table3,
      ];
      return lists[safeTableIndex] ?? [];
    }
    return tournament.finalTable;
  }, [selectedStage, safeTableIndex, players, tournament]);

  // Sync editor slots whenever activeGame changes
  useEffect(() => {
    setValidationError(null);
    setSavedNotice(null);
    if (!activeGame) {
      setSlots([]);
      return;
    }
    if (activeGame.status === 'completed') {
      setSlots(extractGameSlots(activeGame));
    } else {
      const pids = [
        activeGame.p1Id,
        activeGame.p2Id,
        activeGame.p3Id,
        activeGame.p4Id,
      ];
      setSlots(
        pids.map((pid, idx) => ({
          playerId: pid || tablePlayerIds[idx] || '',
          rank: 0,
          vp: 0,
        }))
      );
    }
  }, [activeGame, tablePlayerIds]);

  const handleRankSelect = (slotIdx: number, newRank: number) => {
    setValidationError(null);
    setSavedNotice(null);
    setSlots((prev) => {
      const next = prev.map((s) => ({ ...s }));
      const previousRankOfThisSlot = next[slotIdx].rank;
      // Swap rank if another player currently holds newRank
      const otherIdx = next.findIndex(
        (s, i) => i !== slotIdx && s.rank === newRank
      );
      if (otherIdx !== -1) {
        next[otherIdx].rank = previousRankOfThisSlot;
      }
      next[slotIdx].rank = newRank;
      return next;
    });
  };

  const handleVpChange = (slotIdx: number, rawVal: number) => {
    setValidationError(null);
    setSavedNotice(null);
    const clamped = Math.max(0, Math.min(30, Math.floor(Number.isNaN(rawVal) ? 0 : rawVal)));
    setSlots((prev) =>
      prev.map((s, idx) => (idx === slotIdx ? { ...s, vp: clamped } : s))
    );
  };

  const handleAutoRankFromVp = () => {
    setValidationError(null);
    setSlots((prev) => autoRankByVp(prev));
  };

  // Live preview of table standings with current unsaved edits applied
  const previewStandings = useMemo(() => {
    if (!activeGame || slots.length !== 4) {
      return computeTableStandings(
        tablePlayerIds,
        playersMap,
        tableGames,
        cutoffRank,
        gamesPerTable
      );
    }
    const isDraftValid = validateGameSlots(slots) === null;
    const simulatedGames = tableGames.map((g) => {
      if (g.id !== activeGame.id || !isDraftValid) return g;
      return {
        ...g,
        status: 'completed' as const,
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
      };
    });
    return computeTableStandings(
      tablePlayerIds,
      playersMap,
      simulatedGames,
      cutoffRank,
      gamesPerTable
    );
  }, [activeGame, slots, tablePlayerIds, playersMap, tableGames, cutoffRank, gamesPerTable]);

  const handleSave = async () => {
    if (!activeGame || isStageLocked) return;
    const err = validateGameSlots(slots);
    if (err) {
      setValidationError(err);
      return;
    }
    setSaving(true);
    setValidationError(null);
    try {
      await saveGameResult(activeGame, slots);
      const label =
        selectedStage === 'groups'
          ? getGroupLabel(safeTableIndex)
          : selectedStage === 'top16'
            ? getTop16TableLabel(safeTableIndex)
            : 'שולחן הגמר';
      const msg = `נשמרה תוצאת ${label} · משחק ${safeGameNumber}`;
      setSavedNotice(msg);
      onSaved?.(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!activeGame || isStageLocked) return;
    setSaving(true);
    try {
      await clearGameResult(activeGame);
      setSavedNotice('תוצאת המשחק אופסה.');
    } finally {
      setSaving(false);
    }
  };

  const currentTableLabel =
    selectedStage === 'groups'
      ? getGroupLabel(safeTableIndex)
      : selectedStage === 'top16'
        ? getTop16TableLabel(safeTableIndex)
        : 'שולחן הגמר';

  return (
    <div className="space-y-6">
      {/* Stage & Table Selection Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Stage Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'groups', label: 'שלב הבתים (8 בתים)' },
                { id: 'top16', label: 'טופ 16 (4 שולחנות)' },
                { id: 'final', label: 'הגמר (3 משחקים)' },
              ] as { id: GameStage; label: string }[]
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setSelectedStage(st.id);
                  setSelectedTableIndex(0);
                  setSelectedGameNumber(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedStage === st.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500">
            ניקוד אוטומטי: מקום 1 = 5 נק׳ · מקום 2 = 3 נק׳ · מקום 3 = 2 נק׳ · מקום 4 = 1 נק׳
          </div>
        </div>

        {/* Table Picker */}
        {isStageAvailable ? (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            {Array.from({ length: tableCount }, (_, idx) => {
              const tGames = games.filter(
                (g) => g.stage === selectedStage && g.tableIndex === idx
              );
              const done = tGames.filter((g) => g.status === 'completed').length;
              const label =
                selectedStage === 'groups'
                  ? getGroupLabel(idx)
                  : selectedStage === 'top16'
                    ? getTop16TableLabel(idx)
                    : 'שולחן הגמר';
              const isActive = safeTableIndex === idx;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setSelectedTableIndex(idx);
                    setSelectedGameNumber(1);
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`mr-1.5 font-mono tabular-nums ${
                      isActive ? 'text-blue-200' : 'text-slate-400'
                    }`}
                  >
                    {done}/{gamesPerTable}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="py-4 text-sm text-slate-500 border-t border-slate-100">
            שלב זה טרם נפתח. יש לנעול את השלב הקודם דרך{' '}
            <strong className="text-slate-700">מנהל השלבים</strong> כדי להרכיב את השולחנות.
          </div>
        )}
      </div>

      {/* Main Split: Dual Entry Form + Live Standings Preview */}
      {isStageAvailable && activeGame && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Dual Entry Editor */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
              <div>
                <h2 className="text-base font-bold text-slate-900 font-display">
                  הזנת תוצאות כפולה — {currentTableLabel}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  בחר מיקום סופי (1–4) והזן את כמות נקודות הניצחון (VP) של כל שחקן
                </p>
              </div>

              {/* Game Tabs 1..3 */}
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {Array.from({ length: gamesPerTable }, (_, i) => i + 1).map(
                  (gNum) => {
                    const gDoc = tableGames.find((g) => g.gameNumber === gNum);
                    const isDone = gDoc?.status === 'completed';
                    const isSelected = safeGameNumber === gNum;
                    return (
                      <button
                        key={gNum}
                        type="button"
                        onClick={() => setSelectedGameNumber(gNum)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          isSelected
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        משחק {gNum} {isDone ? '✓' : ''}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {isStageLocked && (
              <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-800">
                שלב זה נעול כרגע. כדי לערוך תוצאות יש לפתוח את השלב מחדש דרך מסך מנהל השלבים.
              </div>
            )}

            <div className="p-5 space-y-4">
              {/* Helper Row */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-500">
                  סטטוס משחק {safeGameNumber}:{' '}
                  <strong
                    className={
                      activeGame.status === 'completed'
                        ? 'text-emerald-700'
                        : 'text-slate-700'
                    }
                  >
                    {activeGame.status === 'completed' ? 'הוזן ונשמר' : 'ממתין לתוצאות'}
                  </strong>
                </span>

                <button
                  type="button"
                  disabled={isStageLocked}
                  onClick={handleAutoRankFromVp}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                  <span>דרג מיקומים אוטומטית לפי VP</span>
                </button>
              </div>

              {/* 4 Players Dual Input Rows */}
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                <div className="grid grid-cols-12 gap-2 px-4 py-2.5 bg-slate-50 text-xs font-medium text-slate-500">
                  <div className="col-span-4">שחקן</div>
                  <div className="col-span-4 text-center">מיקום סופי (1–4)</div>
                  <div className="col-span-3 text-center">VP במשחק</div>
                  <div className="col-span-1 text-center">נק׳</div>
                </div>

                {slots.map((slot, idx) => {
                  const player = playersMap.get(slot.playerId);
                  const pts = rankToPoints(slot.rank);

                  return (
                    <div
                      key={slot.playerId || idx}
                      className="grid grid-cols-12 gap-2 px-4 py-3 items-center bg-white"
                    >
                      {/* Player Name */}
                      <div className="col-span-4 min-w-0">
                        <div className="font-medium text-sm text-slate-900 truncate">
                          {player?.name ?? slot.playerId}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          מושב {idx + 1}
                        </div>
                      </div>

                      {/* Rank 1-4 Buttons */}
                      <div className="col-span-4 flex items-center justify-center gap-1">
                        {[1, 2, 3, 4].map((r) => {
                          const active = slot.rank === r;
                          return (
                            <button
                              key={r}
                              type="button"
                              disabled={isStageLocked}
                              onClick={() => handleRankSelect(idx, r)}
                              className={`w-9 h-9 rounded-lg text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer disabled:opacity-50 ${
                                active
                                  ? r === 1
                                    ? 'bg-blue-700 text-white'
                                    : 'bg-slate-900 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                              title={`מקום ${r} (${rankToPoints(r)} נק׳)`}
                            >
                              {r}
                            </button>
                          );
                        })}
                      </div>

                      {/* Exact VP Stepper */}
                      <div className="col-span-3 flex items-center justify-center gap-1">
                        <button
                          type="button"
                          disabled={isStageLocked || slot.vp <= 0}
                          onClick={() => handleVpChange(idx, slot.vp - 1)}
                          className="w-8 h-9 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-mono text-sm cursor-pointer"
                          aria-label="הפחת נקודת ניצחון"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          disabled={isStageLocked}
                          value={slot.vp}
                          onChange={(e) =>
                            handleVpChange(idx, parseInt(e.target.value, 10))
                          }
                          className="w-12 h-9 text-center font-mono tabular-nums text-sm font-semibold text-slate-900 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                          aria-label={`נקודות VP עבור ${player?.name ?? ''}`}
                        />
                        <button
                          type="button"
                          disabled={isStageLocked || slot.vp >= 30}
                          onClick={() => handleVpChange(idx, slot.vp + 1)}
                          className="w-8 h-9 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-mono text-sm cursor-pointer"
                          aria-label="הוסף נקודת ניצחון"
                        >
                          +
                        </button>
                      </div>

                      {/* Calculated Tournament Points */}
                      <div className="col-span-1 text-center font-mono tabular-nums text-sm font-bold text-blue-700">
                        {pts > 0 ? `+${pts}` : '—'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {validationError && (
                <div className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                  {validationError}
                </div>
              )}

              {savedNotice && (
                <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{savedNotice}</span>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div>
                  {activeGame.status === 'completed' && !isStageLocked && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleClear}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>אפס תוצאת משחק זה</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={saving || isStageLocked}
                  onClick={handleSave}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {saving ? 'שומר תוצאה...' : 'שמור תוצאה ועדכן טבלה'}
                </button>
              </div>
            </div>
          </div>

          {/* Live Preview of Standings Table */}
          <div className="lg:col-span-5 space-y-3">
            <div className="text-xs font-medium text-slate-500 px-1">
              תצוגה מקדימה חיה של הדירוג ({currentTableLabel})
            </div>
            <StandingsTableCard
              title={currentTableLabel}
              subtitle={
                selectedStage === 'groups'
                  ? '2 מעפילים לטופ 16'
                  : selectedStage === 'top16'
                    ? 'מנצח בלעדי לגמר'
                    : 'הכרעת האלוף'
              }
              rows={previewStandings}
              cutoffRank={cutoffRank}
              expectedGamesCount={gamesPerTable}
              redLineCaption={
                selectedStage === 'groups'
                  ? 'הקו האדום · Top 2 לטופ 16'
                  : 'הקו האדום · מנצח בלעדי לגמר'
              }
              showOriginGroup={selectedStage !== 'groups'}
              isFinalStage={selectedStage === 'final'}
            />
          </div>
        </div>
      )}
    </div>
  );
};
