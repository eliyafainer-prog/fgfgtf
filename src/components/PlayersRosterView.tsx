import React, { useMemo, useState } from 'react';
import { Check, Shuffle } from 'lucide-react';
import type { GameDoc, PlayerDoc, TournamentDoc } from '../types/tournament';
import { getGroupLabel } from '../utils/tournamentEngine';
import {
  shuffleGroupsRoster,
  updatePlayerName,
} from '../services/tournamentService';

interface PlayersRosterViewProps {
  tournament: TournamentDoc;
  players: PlayerDoc[];
  games: GameDoc[];
}

export const PlayersRosterView: React.FC<PlayersRosterViewProps> = ({
  tournament,
  players,
  games,
}) => {
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [shuffling, setShuffling] = useState(false);

  const anyGroupGamesPlayed = useMemo(
    () =>
      games.some((g) => g.stage === 'groups' && g.status === 'completed') ||
      tournament.groupsLocked,
    [games, tournament.groupsLocked]
  );

  const groupedPlayers = useMemo(() => {
    return Array.from({ length: 8 }, (_, g) =>
      players
        .filter((p) => p.groupIndex === g)
        .sort((a, b) => a.seatIndex - b.seatIndex)
    );
  }, [players]);

  const handleSaveName = async (player: PlayerDoc) => {
    const nextName = (draftNames[player.id] ?? player.name).trim();
    if (!nextName || nextName === player.name) return;
    setSavingId(player.id);
    try {
      await updatePlayerName(player.id, nextName);
      setSavedId(player.id);
      setTimeout(() => {
        setSavedId((prev) => (prev === player.id ? null : prev));
      }, 1500);
    } finally {
      setSavingId(null);
    }
  };

  const handleShuffle = async () => {
    if (anyGroupGamesPlayed) return;
    setShuffling(true);
    try {
      await shuffleGroupsRoster(players, games);
    } finally {
      setShuffling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display">
            ניהול 32 שחקנים ושיבוץ 8 בתים
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            ניתן לערוך כל שם שחקן ישירות בשורה. השינוי מתעדכן מיד בטבלאות ובלינק הצופים.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {anyGroupGamesPlayed ? (
            <span className="text-xs text-slate-400">
              ערבוב בתים נעול לאחר שהוזנו משחקי שלב בתים
            </span>
          ) : (
            <button
              type="button"
              disabled={shuffling}
              onClick={handleShuffle}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{shuffling ? 'מגריל בתים...' : 'הגרל אקראית 32 שחקנים ל-8 בתים'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {groupedPlayers.map((groupList, gIdx) => (
          <div
            key={gIdx}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 font-display">
                {getGroupLabel(gIdx)}
              </h3>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                4 שחקנים
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {groupList.map((player, seatIdx) => {
                const value = draftNames[player.id] ?? player.name;
                const isDirty = value.trim() !== player.name && value.trim().length > 0;
                const isSaving = savingId === player.id;
                const isJustSaved = savedId === player.id;

                return (
                  <div
                    key={player.id}
                    className="px-3 py-2 flex items-center gap-2"
                  >
                    <span className="text-xs font-mono tabular-nums text-slate-400 w-4">
                      {seatIdx + 1}
                    </span>
                    <input
                      type="text"
                      maxLength={60}
                      value={value}
                      onChange={(e) =>
                        setDraftNames((prev) => ({
                          ...prev,
                          [player.id]: e.target.value,
                        }))
                      }
                      onBlur={() => handleSaveName(player)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      className="flex-1 min-w-0 px-2 py-1.5 text-sm text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-white border border-transparent focus:border-blue-600 rounded-md focus:outline-none transition-colors"
                      aria-label={`שם שחקן ${seatIdx + 1} ב${getGroupLabel(gIdx)}`}
                    />
                    {isDirty && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSaveName(player)}
                        className="px-2 py-1 text-[11px] font-medium text-white bg-blue-700 hover:bg-blue-800 rounded cursor-pointer"
                      >
                        שמור
                      </button>
                    )}
                    {isJustSaved && !isDirty && (
                      <Check
                        className="w-4 h-4 text-emerald-600 shrink-0"
                        aria-label="נשמר"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
