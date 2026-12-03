import React from 'react';
import { Pencil } from 'lucide-react';
import type { TableStandingRow } from '../types/tournament';
import { getGroupLabel } from '../utils/tournamentEngine';

interface StandingsTableCardProps {
  title: string;
  subtitle: string;
  rows: TableStandingRow[];
  cutoffRank: number;
  expectedGamesCount: number;
  redLineCaption?: string;
  showOriginGroup?: boolean;
  highlightPlayerId?: string | null;
  onEnterResult?: () => void;
  enterResultLabel?: string;
  isFinalStage?: boolean;
}

export const StandingsTableCard: React.FC<StandingsTableCardProps> = ({
  title,
  subtitle,
  rows,
  cutoffRank,
  expectedGamesCount,
  redLineCaption = 'הקו האדום · מעפילים לשלב הבא',
  showOriginGroup = false,
  highlightPlayerId = null,
  onEnterResult,
  enterResultLabel = 'הזן תוצאות',
  isFinalStage = false,
}) => {
  const gameIndices = Array.from({ length: expectedGamesCount }, (_, i) => i + 1);
  const completedCount = rows[0]?.gamesPlayed ?? 0;

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/60">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h3 className="text-base font-bold text-slate-900 font-display whitespace-nowrap">
              {title}
            </h3>
            <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {completedCount}/{expectedGamesCount} משחקים · {subtitle}
            </span>
          </div>
        </div>
        {onEnterResult && (
          <button
            type="button"
            onClick={onEnterResult}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{enterResultLabel}</span>
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-white">
              <th className="py-2 pr-4 pl-2 w-8 font-medium">#</th>
              <th className="py-2 px-2 font-medium">שחקן</th>
              {gameIndices.map((gNum) => (
                <th
                  key={gNum}
                  className="py-2 px-1.5 text-center font-medium w-12 tabular-nums"
                  title={`משחק ${gNum}`}
                >
                  מ{gNum}
                </th>
              ))}
              <th className="py-2 px-2 text-center font-semibold text-slate-700 w-14">
                נק׳
              </th>
              <th className="py-2 px-2 text-center font-medium w-14">VP</th>
              <th className="py-2 pl-4 pr-2 text-left font-medium">
                {isFinalStage ? 'פער מהפסגה' : 'מרחק מהקו'}
              </th>
            </tr>
          </thead>
          <tbody className="text-sm divide-y divide-slate-100">
            {rows.map((row, idx) => {
              const isHighlighted = highlightPlayerId === row.playerId;
              const isCutoffAfterThisRow =
                !isFinalStage && idx === cutoffRank - 1 && rows.length > cutoffRank;
              const hasPlayed = row.gamesPlayed > 0;

              let rowBg = 'bg-white hover:bg-slate-50/70';
              if (isHighlighted) {
                rowBg = 'bg-blue-50/80 hover:bg-blue-50';
              } else if (hasPlayed && row.aboveRedLine && !isFinalStage) {
                rowBg = 'bg-emerald-50/35 hover:bg-emerald-50/60';
              } else if (hasPlayed && isFinalStage && row.position === 1) {
                rowBg = 'bg-amber-50/45 hover:bg-amber-50/70';
              }

              return (
                <React.Fragment key={row.playerId}>
                  <tr className={`${rowBg} transition-colors`}>
                    {/* Rank */}
                    <td className="py-2.5 pr-4 pl-2 font-mono tabular-nums text-xs font-semibold">
                      <span
                        className={
                          !hasPlayed
                            ? 'text-slate-400'
                            : isFinalStage && row.position === 1
                              ? 'text-amber-700'
                              : row.aboveRedLine
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                        }
                      >
                        {row.position}
                      </span>
                    </td>

                    {/* Name + optional origin group + tiebreaker indicator */}
                    <td className="py-2.5 px-2">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`font-medium leading-tight ${
                              isHighlighted
                                ? 'text-blue-900 font-semibold'
                                : 'text-slate-900'
                            }`}
                          >
                            {row.playerName}
                          </span>
                          {showOriginGroup && (
                            <span className="text-[11px] text-slate-400 whitespace-nowrap">
                              · {getGroupLabel(row.originGroupIndex)}
                            </span>
                          )}
                        </div>
                        {row.tiedOnPoints && (
                          <span className="text-[11px] font-medium text-amber-700 leading-tight mt-0.5">
                            שובר שוויון VP
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Individual Games */}
                    {row.gameBreakdown.map((gb) => (
                      <td
                        key={gb.gameNumber}
                        className="py-2.5 px-1.5 text-center font-mono tabular-nums"
                      >
                        {gb.completed ? (
                          <div className="flex flex-col items-center leading-tight">
                            <span className="text-xs font-semibold text-slate-800">
                              {gb.points}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {gb.vp}v
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                    ))}

                    {/* Total Tournament Points */}
                    <td className="py-2.5 px-2 text-center font-mono tabular-nums font-bold text-slate-900">
                      {row.tournamentPoints}
                    </td>

                    {/* Total VP */}
                    <td
                      className={`py-2.5 px-2 text-center font-mono tabular-nums text-xs ${
                        row.tiedOnPoints
                          ? 'font-bold text-amber-800'
                          : 'text-slate-600'
                      }`}
                    >
                      {row.totalVp}
                    </td>

                    {/* Red line distance */}
                    <td className="py-2.5 pl-4 pr-2 text-left text-xs tabular-nums whitespace-nowrap">
                      {!hasPlayed ? (
                        <span className="text-slate-400">ממתין</span>
                      ) : isFinalStage ? (
                        <span
                          className={
                            row.position === 1
                              ? 'font-semibold text-amber-700'
                              : 'text-slate-600'
                          }
                        >
                          {row.position === 1
                            ? 'מוביל הגמר'
                            : row.position === 2
                              ? `מקום 2 (${row.redLineLabel.replace('מהקו', 'מהמקום ה-1')})`
                              : row.position === 3
                                ? 'מקום 3 (פרס 100 ₪)'
                                : 'מקום 4'}
                        </span>
                      ) : (
                        <span
                          className={
                            row.aboveRedLine
                              ? 'font-medium text-emerald-700'
                              : 'font-medium text-red-600'
                          }
                        >
                          {row.redLineLabel}
                        </span>
                      )}
                    </td>
                  </tr>

                  {/* Explicit Red Line Row */}
                  {isCutoffAfterThisRow && (
                    <tr aria-label={redLineCaption}>
                      <td
                        colSpan={5 + gameIndices.length}
                        className="p-0 bg-red-50/70 border-y border-dashed border-red-400"
                      >
                        <div className="px-4 py-1 flex items-center justify-between text-[11px] font-medium text-red-700">
                          <span>{redLineCaption}</span>
                          <span className="font-mono text-[10px] text-red-500">
                            TOP {cutoffRank}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
