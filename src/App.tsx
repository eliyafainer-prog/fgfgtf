import { useMemo, useState } from 'react';
import { Check, Eye, Link2, LogIn, LogOut, Play, Shield } from 'lucide-react';
import { useTournamentData } from './hooks/useTournamentData';
import type { GameStage } from './types/tournament';
import { FINANCIAL_MODEL } from './types/tournament';
import { initializeTournament } from './services/tournamentService';
import { PublicSpectatorView } from './components/PublicSpectatorView';
import { DualResultEntryPanel } from './components/DualResultEntryPanel';
import { StageManagerView } from './components/StageManagerView';
import { FinanceView } from './components/FinanceView';
import { PlayersRosterView } from './components/PlayersRosterView';

type AdminTab = 'board' | 'entry' | 'stages' | 'finance' | 'players';

export default function App() {
  const {
    authReady,
    user,
    isAdmin,
    loading,
    tournament,
    players,
    games,
    payments,
    expenses,
    error,
    signInAdmin,
    signOutAdmin,
    clearError,
  } = useTournamentData();

  const isForcedPublicUrl = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('view') === 'public';
  }, []);

  const [adminTab, setAdminTab] = useState<AdminTab>('board');
  const [previewPublicMode, setPreviewPublicMode] = useState(false);
  const [entryTarget, setEntryTarget] = useState<{
    stage: GameStage;
    tableIndex: number;
  }>({ stage: 'groups', tableIndex: 0 });
  const [initializing, setInitializing] = useState<'demo' | 'clean' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  };

  const publicShareUrl = useMemo(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'public');
    return url.toString();
  }, []);

  const handleCopyPublicLink = async () => {
    try {
      await navigator.clipboard.writeText(publicShareUrl);
      showToast('קישור תצוגת הצופים (קריאה בלבד) הועתק ללוח!');
    } catch {
      showToast('לא ניתן להעתיק אוטומטית — העתק את הכתובת מהדפדפן עם ?view=public');
    }
  };

  const handleInitTournament = async (withDemoData: boolean) => {
    if (!user || !isAdmin) return;
    setInitializing(withDemoData ? 'demo' : 'clean');
    try {
      await initializeTournament(user.uid, withDemoData);
      showToast(
        withDemoData
          ? 'הטורניר אותחל עם 32 שחקנים ונתוני הדגמה חיים!'
          : 'הטורניר אותחל בהצלחה עם 32 שחקנים ב-8 בתים!'
      );
    } finally {
      setInitializing(null);
    }
  };

  const handleOpenTableEntry = (stage: GameStage, tableIndex: number) => {
    setEntryTarget({ stage, tableIndex });
    setAdminTab('entry');
  };

  const isEffectiveAdmin = isAdmin && !isForcedPublicUrl && !previewPublicMode;

  // Compact live summary stats for workspace sub-bar
  const summaryStats = useMemo(() => {
    const completedGames = games.filter((g) => g.status === 'completed').length;
    const paidCount = payments.filter((p) => p.paid).length;
    const collected = paidCount * FINANCIAL_MODEL.entryFee;
    return { completedGames, paidCount, collected };
  }, [games, payments]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href={isForcedPublicUrl ? '?view=public' : '/'}
            onClick={(e) => {
              e.preventDefault();
              setAdminTab('board');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            אליפות קטאן 32
          </a>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          {isEffectiveAdmin && tournament ? (
            <nav
              aria-label="ניווט ראשי"
              className="hidden md:flex items-center gap-6 text-sm font-medium"
            >
              {(
                [
                  { id: 'board', label: 'לוח טורניר' },
                  { id: 'entry', label: 'הזנת תוצאות' },
                  { id: 'stages', label: 'מנהל שלבים' },
                  { id: 'finance', label: 'כלכלה ובקרה' },
                  { id: 'players', label: 'שחקנים' },
                ] as { id: AdminTab; label: string }[]
              ).map((item) => {
                const active = adminTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAdminTab(item.id)}
                    className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-blue-700 text-blue-700 font-semibold'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : (
            <div className="hidden md:flex items-center gap-3 text-xs text-slate-500 whitespace-nowrap">
              <span>32 שחקנים</span>
              <span aria-hidden="true">·</span>
              <span>8 בתים</span>
              <span aria-hidden="true">·</span>
              <span>טופ 16</span>
              <span aria-hidden="true">·</span>
              <span>גמר</span>
            </div>
          )}

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {isForcedPublicUrl ? (
              <button
                type="button"
                onClick={handleCopyPublicLink}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>שתף לוח חי</span>
              </button>
            ) : isAdmin ? (
              previewPublicMode ? (
                <button
                  type="button"
                  onClick={() => setPreviewPublicMode(false)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>חזרה לדשבורד מנהל</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCopyPublicLink}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>שתף קישור צופים</span>
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={signInAdmin}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>כניסת מנהל</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Admin Navigation Row */}
        {isEffectiveAdmin && tournament && (
          <nav
            aria-label="ניווט מובייל"
            className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-1 overflow-x-auto bg-white"
          >
            {(
              [
                { id: 'board', label: 'לוח טורניר' },
                { id: 'entry', label: 'תוצאות' },
                { id: 'stages', label: 'שלבים' },
                { id: 'finance', label: 'כלכלה' },
                { id: 'players', label: 'שחקנים' },
              ] as { id: AdminTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAdminTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  adminTab === item.id
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Workspace Contextual Bar (Below Header) */}
      {tournament && (
        <div className="bg-white border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
              <span className="font-semibold text-slate-900">
                {tournament.stage === 'groups'
                  ? 'שלב הבתים (מוקדמות)'
                  : tournament.stage === 'top16'
                    ? 'שלב הטופ 16'
                    : tournament.stage === 'final'
                      ? 'שולחן הגמר'
                      : 'הטורניר הושלם'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{summaryStats.completedGames} משחקים הוזנו</span>
              <span aria-hidden="true">·</span>
              <span>קופת פרסים 600 ₪ · פיצה שמש ושתייה 1,000 ₪</span>
              {isEffectiveAdmin && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 font-medium">
                    נגבו {summaryStats.collected.toLocaleString('he-IL')} ₪ ({summaryStats.paidCount}/32)
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-4">
              {isEffectiveAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => setPreviewPublicMode(true)}
                    className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>תצוגת צופים מקדימה</span>
                  </button>
                  <button
                    type="button"
                    onClick={signOutAdmin}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>יציאה</span>
                  </button>
                </>
              )}

              {!isAdmin && user && !isForcedPublicUrl && (
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">
                    מחובר לצפייה בלבד ({user.email})
                  </span>
                  <button
                    type="button"
                    onClick={signOutAdmin}
                    className="text-blue-700 hover:underline cursor-pointer"
                  >
                    החלף חשבון
                  </button>
                </div>
              )}

              {(isForcedPublicUrl || previewPublicMode) && (
                <span className="text-slate-500">
                  מצב צופים ושחקנים (קריאה בלבד · עדכון בזמן אמת)
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Error Banner */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-xs text-red-800">
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              className="font-semibold hover:underline shrink-0 cursor-pointer"
            >
              סגור
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {!authReady || loading ? (
          <div className="space-y-6">
            <div className="h-16 bg-white border border-slate-200 rounded-xl animate-pulse" />
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : !tournament ? (
          /* Empty / First-Time Initialization State */
          <div className="max-w-2xl mx-auto mt-8 bg-white border border-slate-200 rounded-xl p-8 space-y-6">
            <div className="space-y-2">
              <div className="text-xs font-medium text-blue-700">
                הקמת טורניר חדש
              </div>
              <h1 className="text-2xl font-bold text-slate-900 font-display text-balance">
                אליפות קטאן 32 — מערכת ניהול ודירוג חי
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                32 שחקנים ב-8 בתים (3 משחקים בבית) ← טופ 16 (4 שולחנות × 2 משחקים) ← גמר (4 פיינליסטים × 3 משחקים), כולל הזנת מיקום ו-VP, שובר שוויון אוטומטי, מעקב דמי כניסה (1,600 ₪) ולינק צופים בזמן אמת.
              </p>
            </div>

            {isAdmin ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <button
                  type="button"
                  disabled={initializing !== null}
                  onClick={() => handleInitTournament(true)}
                  className="p-4 text-right rounded-xl bg-blue-700 hover:bg-blue-800 text-white transition-colors space-y-1.5 cursor-pointer disabled:opacity-60"
                >
                  <div className="text-sm font-bold flex items-center gap-2">
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {initializing === 'demo'
                        ? 'מאתחל נתונים...'
                        : 'אתחל עם נתוני הדגמה'}
                    </span>
                  </div>
                  <p className="text-xs text-blue-100 leading-relaxed">
                    יוצר 32 שחקנים ב-8 בתים עם תוצאות לדוגמה (כולל שובר שוויון VP ומעקב תשלומים) כדי לראות את המערכת בפעולה מיד.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={initializing !== null}
                  onClick={() => handleInitTournament(false)}
                  className="p-4 text-right rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 transition-colors space-y-1.5 cursor-pointer disabled:opacity-60"
                >
                  <div className="text-sm font-bold">
                    {initializing === 'clean'
                      ? 'מאתחל טורניר...'
                      : 'אתחל טורניר נקי (32 שחקנים)'}
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    מתחיל מאפס עם 32 מקומות ב-8 בתים המוכנים לעריכת שמות, הגרלת בתים וגביית דמי הכניסה.
                  </p>
                </button>
              </div>
            ) : (
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs text-slate-500">
                  הטורניר טרם אותחל על ידי המנהל. התחבר עם חשבון המנהל כדי להקים את הטורניר.
                </p>
                <button
                  type="button"
                  onClick={signInAdmin}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>התחברות מנהל (Google)</span>
                </button>
              </div>
            )}
          </div>
        ) : !isEffectiveAdmin ? (
          /* Public Read-Only Spectator View (also shown for non-admins or Admin Preview) */
          <PublicSpectatorView
            tournament={tournament}
            players={players}
            games={games}
          />
        ) : (
          /* Full Admin Workspace */
          <>
            {adminTab === 'board' && (
              <PublicSpectatorView
                tournament={tournament}
                players={players}
                games={games}
                isAdminPreview
                onAdminEditTable={handleOpenTableEntry}
              />
            )}

            {adminTab === 'entry' && (
              <DualResultEntryPanel
                tournament={tournament}
                players={players}
                games={games}
                initialStage={entryTarget.stage}
                initialTableIndex={entryTarget.tableIndex}
                onSaved={showToast}
              />
            )}

            {adminTab === 'stages' && user && (
              <StageManagerView
                tournament={tournament}
                players={players}
                games={games}
                adminUid={user.uid}
                onStageChanged={(nextStage, message) => {
                  setEntryTarget({ stage: nextStage, tableIndex: 0 });
                  showToast(message);
                }}
              />
            )}

            {adminTab === 'finance' && user && (
              <FinanceView
                tournament={tournament}
                players={players}
                payments={payments}
                expenses={expenses}
                adminUid={user.uid}
              />
            )}

            {adminTab === 'players' && (
              <PlayersRosterView
                tournament={tournament}
                players={players}
                games={games}
              />
            )}
          </>
        )}
      </main>

      {/* Subtle Footer */}
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>אליפות קטאן 32 · מערכת ניהול ולוח תוצאות חי</span>
          <span className="tabular-nums">
            ניקוד: 5 / 3 / 2 / 1 · שובר שוויון: סך VP · קופה: 1,600 ₪
          </span>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg border border-slate-700 flex items-center gap-2.5 text-xs font-medium max-w-sm"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
