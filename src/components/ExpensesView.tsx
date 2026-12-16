import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { getTodayISO } from '../lib/dateUtils';
import { ExpenseInput } from '../lib/firestoreService';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  ExpenseCategory,
  ExpenseItem,
  ExpenseStatus,
  LIMITS,
} from '../types/meeting';

interface ExpensesViewProps {
  loading: boolean;
  expenses: ExpenseItem[];
  onCreateExpense: (input: ExpenseInput) => Promise<void>;
  onUpdateExpense: (id: string, input: ExpenseInput) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  loading,
  expenses,
  onCreateExpense,
  onUpdateExpense,
  onDeleteExpense,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Office');
  const [date, setDate] = useState(getTodayISO());
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<ExpenseStatus>('Pending');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreateExpense({ title, category, date, amount, status, notes });
      setTitle('');
      setCategory('Office');
      setDate(getTodayISO());
      setAmount('');
      setStatus('Pending');
      setNotes('');
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleFieldUpdate = async (
    row: ExpenseItem,
    patch: Partial<ExpenseInput>
  ) => {
    await onUpdateExpense(row.id, {
      title: patch.title !== undefined ? patch.title : row.title,
      category: patch.category !== undefined ? patch.category : row.category,
      date: patch.date !== undefined ? patch.date : row.date,
      amount: patch.amount !== undefined ? patch.amount : row.amount,
      status: patch.status !== undefined ? patch.status : row.status,
      notes: patch.notes !== undefined ? patch.notes : row.notes,
    });
  };

  if (loading) {
    return <div className="cmd-card p-6 h-56 animate-pulse" />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[1.45px] text-[#6031c2]">
            Executive Office
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#271c3b]">
            Expenses
          </h2>
          <p className="mt-1 text-xs text-[#655b76]">
            Log office expenses and claims, then track review and finance hand-off.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg shadow-[0_4px_12px_#6733d422] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Expense</span>
        </button>
      </div>

      <section className="cmd-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#e9e3f3]">
          <h3 className="font-display text-sm font-bold text-[#271c3b]">Expense Register</h3>
          <p className="text-[11px] text-[#655b76]">
            Amounts and status for finance follow-up
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-[#faf7ff] border-b border-[#e9e3f3] text-[10px] uppercase tracking-wider font-semibold text-[#695e7b]">
                <th className="py-2.5 px-4">Expense &amp; Notes</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Amount (₹)</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0ebf8]">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[#655b76]">
                    No expenses recorded. Select New Expense to log a claim.
                  </td>
                </tr>
              ) : (
                expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-[#faf7ff]/60 transition-colors">
                    <td className="py-2.5 px-4 space-y-1">
                      <input
                        type="text"
                        defaultValue={ex.title}
                        maxLength={LIMITS.ACTION_TITLE_MAX}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v && v !== ex.title) handleFieldUpdate(ex, { title: v });
                          else e.target.value = ex.title;
                        }}
                        className="w-full px-2 py-1 text-xs font-semibold text-[#342846] rounded border border-transparent hover:bg-[#f5f0ff] focus:bg-white focus:outline-2 focus:outline-[#8851e0]"
                      />
                      <input
                        type="text"
                        defaultValue={ex.notes}
                        maxLength={LIMITS.ACTION_DESC_MAX}
                        placeholder="Bill reference / notes"
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v !== ex.notes) handleFieldUpdate(ex, { notes: v });
                        }}
                        className="w-full px-2 py-1 text-[11px] text-[#655b76] rounded border border-transparent hover:bg-[#f5f0ff] focus:bg-white focus:outline-2 focus:outline-[#8851e0]"
                      />
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <select
                        value={ex.category}
                        onChange={(e) =>
                          handleFieldUpdate(ex, { category: e.target.value as ExpenseCategory })
                        }
                        className="px-2.5 py-1.5 text-xs text-[#342846] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                      >
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <input
                        type="date"
                        defaultValue={ex.date}
                        onBlur={(e) => {
                          if (e.target.value !== ex.date) {
                            handleFieldUpdate(ex, { date: e.target.value });
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs font-mono text-[#342846] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                      />
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <input
                        type="text"
                        defaultValue={ex.amount}
                        maxLength={LIMITS.EXPENSE_AMOUNT_MAX}
                        placeholder="0.00"
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v !== ex.amount) handleFieldUpdate(ex, { amount: v });
                        }}
                        className="w-28 px-2.5 py-1.5 text-xs font-mono text-[#342846] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                      />
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <select
                        value={ex.status}
                        onChange={(e) =>
                          handleFieldUpdate(ex, { status: e.target.value as ExpenseStatus })
                        }
                        className="px-2.5 py-1.5 text-xs font-semibold text-[#342846] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                      >
                        {EXPENSE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-4 align-top text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(ex.id)}
                        aria-label={`Remove ${ex.title}`}
                        className="p-1.5 text-[#655b76] hover:text-[#892154] hover:bg-[#ffd9ec]/40 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="m-4 px-3.5 py-2.5 rounded-r-lg border-l-[3px] border-[#6936dc] bg-[#f6f1ff] text-[11px] text-[#543688]">
          This register tracks claim details and status. Keep original bills in your approved finance or document system and add their reference in the notes.
        </div>
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#271c3b]/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="cmd-card w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#271c3b]">
                Log an Expense or Claim
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#655b76] hover:text-[#271c3b] rounded-lg hover:bg-[#f6f1ff] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                  Expense Description *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.ACTION_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Expense Date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Amount (₹)
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.EXPENSE_AMOUNT_MAX}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 2450"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ExpenseStatus)}
                    className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  >
                    {EXPENSE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                  Bill Reference / Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={LIMITS.ACTION_DESC_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                />
              </div>
              <div className="pt-2 border-t border-[#e9e3f3] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] hover:bg-[#f6f1ff] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
