import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Trash2, X } from 'lucide-react';
import {
  FINANCIAL_MODEL,
  type ExpenseCategory,
  type ExpenseDoc,
  type PaymentDoc,
  type PaymentMethod,
  type PlayerDoc,
  type TournamentDoc,
} from '../types/tournament';
import { getGroupLabel } from '../utils/tournamentEngine';
import {
  addExpenseRecord,
  deleteExpenseRecord,
  updatePaymentRecord,
} from '../services/tournamentService';

interface FinanceViewProps {
  tournament: TournamentDoc;
  players: PlayerDoc[];
  payments: PaymentDoc[];
  expenses: ExpenseDoc[];
  adminUid: string;
}

const METHOD_LABELS: Record<PaymentMethod, string> = {
  bit: 'ביט',
  paybox: 'פייבוקס',
  cash: 'מזומן',
  unpaid: '—',
};

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  pizza: 'פיצה שמש',
  drinks: 'שתייה',
  other: 'אחר',
};

export const FinanceView: React.FC<FinanceViewProps> = ({
  tournament,
  players,
  payments,
  expenses,
  adminUid,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [groupFilter, setGroupFilter] = useState<number | 'all'>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Expense form state
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('pizza');
  const [expTableLabel, setExpTableLabel] = useState('');
  const [expAmount, setExpAmount] = useState('75');
  const [expNote, setExpNote] = useState('');
  const [addingExpense, setAddingExpense] = useState(false);

  const paymentsMap = useMemo(
    () => new Map(payments.map((p) => [p.playerId, p])),
    [payments]
  );

  const playersMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  const stats = useMemo(() => {
    const paidCount = players.filter((p) => paymentsMap.get(p.id)?.paid).length;
    const unpaidCount = players.length - paidCount;
    const collected = paidCount * FINANCIAL_MODEL.entryFee;
    const remainingToCollect = FINANCIAL_MODEL.targetPool - collected;
    const totalSpent = expenses.reduce((sum, e) => sum + e.amount, 0);
    const pizzaRemaining = FINANCIAL_MODEL.pizzaBudget - totalSpent;
    return {
      paidCount,
      unpaidCount,
      collected,
      remainingToCollect,
      totalSpent,
      pizzaRemaining,
    };
  }, [players, paymentsMap, expenses]);

  const filteredPlayers = useMemo(() => {
    return players.filter((p) => {
      const payment = paymentsMap.get(p.id);
      const isPaid = Boolean(payment?.paid);
      if (statusFilter === 'paid' && !isPaid) return false;
      if (statusFilter === 'unpaid' && isPaid) return false;
      if (groupFilter !== 'all' && p.groupIndex !== groupFilter) return false;
      if (
        searchTerm.trim() &&
        !p.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [players, paymentsMap, statusFilter, groupFilter, searchTerm]);

  const handleTogglePaid = async (playerId: string) => {
    const existing = paymentsMap.get(playerId);
    const nextPaid = !existing?.paid;
    const nextMethod: PaymentMethod = nextPaid
      ? existing?.method && existing.method !== 'unpaid'
        ? existing.method
        : 'bit'
      : 'unpaid';
    setUpdatingId(playerId);
    try {
      await updatePaymentRecord(playerId, nextPaid, nextMethod, existing?.note ?? '');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMethodChange = async (playerId: string, method: PaymentMethod) => {
    const existing = paymentsMap.get(playerId);
    setUpdatingId(playerId);
    try {
      await updatePaymentRecord(playerId, true, method, existing?.note ?? '');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(expAmount);
    if (!expTableLabel.trim() || Number.isNaN(numeric) || numeric <= 0) return;
    setAddingExpense(true);
    try {
      await addExpenseRecord(expCategory, expTableLabel, numeric, expNote, adminUid);
      setExpTableLabel('');
      setExpAmount('75');
      setExpNote('');
    } finally {
      setAddingExpense(false);
    }
  };

  const collectedPercent = Math.min(
    100,
    Math.round((stats.collected / FINANCIAL_MODEL.targetPool) * 100)
  );
  const pizzaUsedPercent = Math.min(
    100,
    Math.round((stats.totalSpent / FINANCIAL_MODEL.pizzaBudget) * 100)
  );

  return (
    <div className="space-y-6">
      {/* 4-Column Financial KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">קופה שנגבתה בפועל</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {stats.collected.toLocaleString('he-IL')} ₪
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              / {FINANCIAL_MODEL.targetPool.toLocaleString('he-IL')} ₪
            </span>
          </div>
          <div className="mt-2 text-xs text-emerald-700 tabular-nums">
            {stats.paidCount} מתוך {players.length} שחקנים שילמו ({collectedPercent}%)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">יתרה לגבייה (50 ₪ לשחקן)</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stats.remainingToCollect.toLocaleString('he-IL')} ₪
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            {stats.unpaidCount === 0
              ? 'כל השחקנים שילמו!'
              : `${stats.unpaidCount} שחקנים טרם הסדירו תשלום`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">קופת פרסים (37.5%)</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {FINANCIAL_MODEL.totalPrizes.toLocaleString('he-IL')} ₪
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            1: 300 ₪ · 2: 200 ₪ · 3: 100 ₪
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">
            תקציב פיצה שמש ושתייה (62.5%)
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold font-mono tabular-nums ${
                stats.pizzaRemaining < 0 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {stats.pizzaRemaining.toLocaleString('he-IL')} ₪
            </span>
            <span className="text-xs text-slate-400">נותרו</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            נוצלו {stats.totalSpent.toLocaleString('he-IL')} ₪ מתוך 1,000 ₪ (~77 ₪ לשולחן)
          </div>
        </div>
      </div>

      {/* Live Prize Pool & Budget Allocation Model */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 font-display">
            מודל חלוקת הקופה (1,600 ₪)
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            32 שחקנים × 50 ₪ דמי כניסה · 13 ערבי שולחן (8 בתים + 4 טופ 16 + גמר)
          </span>
        </div>

        {/* Proportional Bar */}
        <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100">
          <div
            className="bg-amber-500 h-full"
            style={{ width: '18.75%' }}
            title="מקום ראשון: 300 ₪"
          />
          <div
            className="bg-slate-400 h-full"
            style={{ width: '12.5%' }}
            title="מקום שני: 200 ₪"
          />
          <div
            className="bg-amber-700 h-full"
            style={{ width: '6.25%' }}
            title="מקום שלישי: 100 ₪"
          />
          <div
            className="bg-blue-700 h-full"
            style={{ width: '62.5%' }}
            title="פיצה שמש ושתייה לכל השולחנות: 1,000 ₪"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-1 text-xs">
          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <div>
              <div className="font-semibold text-slate-900">מקום ראשון</div>
              <div className="text-slate-500 mt-0.5">
                {tournament.championId
                  ? playersMap.get(tournament.championId)?.name
                  : 'טרם הוכרע'}
              </div>
            </div>
            <span className="font-mono font-bold tabular-nums text-slate-900">
              300 ₪
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <div>
              <div className="font-semibold text-slate-900">מקום שני</div>
              <div className="text-slate-500 mt-0.5">
                {tournament.runnerUpId
                  ? playersMap.get(tournament.runnerUpId)?.name
                  : 'טרם הוכרע'}
              </div>
            </div>
            <span className="font-mono font-bold tabular-nums text-slate-900">
              200 ₪
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <div>
              <div className="font-semibold text-slate-900">מקום שלישי</div>
              <div className="text-slate-500 mt-0.5">
                {tournament.thirdPlaceId
                  ? playersMap.get(tournament.thirdPlaceId)?.name
                  : 'טרם הוכרע'}
              </div>
            </div>
            <span className="font-mono font-bold tabular-nums text-slate-900">
              100 ₪
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <div>
              <div className="font-semibold text-blue-800">
                פיצה שמש ושתייה
              </div>
              <div className="text-slate-500 mt-0.5 tabular-nums">
                נוצל {pizzaUsedPercent}% מהתקציב
              </div>
            </div>
            <span className="font-mono font-bold tabular-nums text-blue-800">
              1,000 ₪
            </span>
          </div>
        </div>
      </div>

      {/* Main Split: 32-Player Payment Ledger + Pizza Shemesh Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 32-Player Entry Fee Checklist */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/60">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-display">
                  מעקב תשלום דמי כניסה (32 שחקנים)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  מידע זה פרטי למנהל בלבד ואינו מוצג בתצוגת הצופים הציבורית.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {(
                  [
                    { id: 'all', label: `הכל (${players.length})` },
                    { id: 'paid', label: `שילמו (${stats.paidCount})` },
                    { id: 'unpaid', label: `חייבים (${stats.unpaidCount})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      statusFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search
                  className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="חיפוש שחקן לפי שם..."
                  className="w-full pr-9 pl-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <select
                value={groupFilter}
                onChange={(e) =>
                  setGroupFilter(
                    e.target.value === 'all' ? 'all' : Number(e.target.value)
                  )
                }
                aria-label="סינון לפי בית"
                className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">כל 8 הבתים</option>
                {Array.from({ length: 8 }, (_, g) => (
                  <option key={g} value={g}>
                    {getGroupLabel(g)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className="w-full text-right border-collapse">
              <thead className="sticky top-0 bg-white border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4 pl-2 font-medium">שחקן</th>
                  <th className="py-2.5 px-2 font-medium">בית</th>
                  <th className="py-2.5 px-2 font-medium text-center">אמצעי</th>
                  <th className="py-2.5 pl-4 pr-2 font-medium text-left">
                    סטטוס תשלום
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPlayers.map((player) => {
                  const payment = paymentsMap.get(player.id);
                  const isPaid = Boolean(payment?.paid);
                  const method: PaymentMethod = payment?.method ?? 'unpaid';
                  const isBusy = updatingId === player.id;

                  return (
                    <tr
                      key={player.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-2.5 pr-4 pl-2 font-medium text-slate-900">
                        {player.name}
                      </td>
                      <td className="py-2.5 px-2 text-xs text-slate-500 whitespace-nowrap">
                        {getGroupLabel(player.groupIndex)}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
                          {(['bit', 'paybox', 'cash'] as PaymentMethod[]).map((m) => (
                            <button
                              key={m}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleMethodChange(player.id, m)}
                              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                                isPaid && method === m
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              {METHOD_LABELS[m]}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 pl-4 pr-2 text-left">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTogglePaid(player.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                            isPaid
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:text-blue-700'
                          }`}
                        >
                          {isPaid ? (
                            <>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span className="tabular-nums">שילם 50 ₪</span>
                            </>
                          ) : (
                            <>
                              <X className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                              <span>סמן כשולם</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredPlayers.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-8 text-center text-xs text-slate-400"
                    >
                      לא נמצאו שחקנים התואמים לסינון.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pizza Shemesh & Drinks Expense Tracker */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/60">
            <h3 className="text-base font-bold text-slate-900 font-display">
              תקציב פיצה שמש ושתייה (1,000 ₪)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              רישום הזמנות לכל ערב שולחן · ממוצע מומלץ ~77 ₪ לכל אחד מ-13 השולחנות.
            </p>
          </div>

          <form
            onSubmit={handleAddExpense}
            className="p-4 border-b border-slate-200 space-y-3"
          >
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  קטגוריה
                </label>
                <select
                  value={expCategory}
                  onChange={(e) =>
                    setExpCategory(e.target.value as ExpenseCategory)
                  }
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="pizza">פיצה שמש</option>
                  <option value="drinks">שתייה</option>
                  <option value="other">כיבוד / אחר</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  סכום (₪)
                </label>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  שולחן / בית
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  placeholder="למשל: בית ג׳ / טופ 16 שולחן 2"
                  value={expTableLabel}
                  onChange={(e) => setExpTableLabel(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  פירוט (אופציונלי)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="מגש משפחתי + קולה"
                  value={expNote}
                  onChange={(e) => setExpNote(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={addingExpense}
              className="w-full py-2 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{addingExpense ? 'רושם הוצאה...' : 'הוסף הוצאה ליומן'}</span>
            </button>
          </form>

          <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {exp.tableLabel} ·{' '}
                    <span className="font-normal text-slate-500">
                      {CATEGORY_LABELS[exp.category]}
                    </span>
                  </div>
                  {exp.note && (
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {exp.note}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {exp.amount} ₪
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteExpenseRecord(exp.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                    aria-label="מחק הוצאה"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
            {expenses.length === 0 && (
              <div className="px-4 py-8 text-center text-xs text-slate-400">
                טרם נרשמו הוצאות פיצה שמש או שתייה.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
