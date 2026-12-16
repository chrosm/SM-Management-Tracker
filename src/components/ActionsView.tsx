import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { formatShortDate, getTodayISO } from '../lib/dateUtils';
import {
  ACTION_STATUSES,
  ActionItem,
  ActionStatus,
  Meeting,
  PRIORITY_LEVELS,
  PriorityLevel,
} from '../types/meeting';
import { ActionStatusLabel } from './StatusText';

interface ActionsViewProps {
  loading: boolean;
  actionItems: ActionItem[];
  meetings: Meeting[];
  onToggleStatus: (itemId: string, nextStatus: ActionStatus) => Promise<void>;
  onOpenNewAction: () => void;
  onEditAction: (item: ActionItem) => void;
  onDeleteAction: (itemId: string) => Promise<void>;
  onOpenMeetingById: (meetingId: string) => void;
}

export const ActionsView: React.FC<ActionsViewProps> = ({
  loading,
  actionItems,
  onToggleStatus,
  onOpenNewAction,
  onEditAction,
  onDeleteAction,
  onOpenMeetingById,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ActionStatus>('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | PriorityLevel>('All');

  const today = getTodayISO();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rank = { Open: 0, 'In Progress': 1, Done: 2 };
    return actionItems
      .filter((item) => {
        if (statusFilter !== 'All' && item.status !== statusFilter) return false;
        if (priorityFilter !== 'All' && item.priority !== priorityFilter) return false;
        if (q) {
          const hay = `${item.title} ${item.assignee} ${item.meetingTitle}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
        return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
      });
  }, [actionItems, search, statusFilter, priorityFilter]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search task, owner, meeting..."
              aria-label="Search action items"
              className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(['All', ...ACTION_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'All' | PriorityLevel)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          >
            <option value="All">All Priorities</option>
            {PRIORITY_LEVELS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenNewAction}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Action Item</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              {actionItems.length === 0 ? 'No action items tracked yet' : 'No action items match your filters'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Add follow-ups directly here or from any meeting workspace.
            </p>
            {actionItems.length === 0 && (
              <button
                type="button"
                onClick={onOpenNewAction}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Action Item</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 w-10" aria-label="Complete" />
                  <th className="py-3 px-4">Action Item</th>
                  <th className="py-3 px-4 whitespace-nowrap">Owner</th>
                  <th className="py-3 px-4 whitespace-nowrap">Due Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Priority</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const isDone = item.status === 'Done';
                  const isOverdue = Boolean(!isDone && item.dueDate && item.dueDate < today);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          onClick={() => onToggleStatus(item.id, isDone ? 'Open' : 'Done')}
                          aria-label={isDone ? 'Reopen task' : 'Complete task'}
                          className={`w-5 h-5 rounded border flex items-center justify-center transition-colors cursor-pointer ${
                            isDone
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white border-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {isDone && <Check className="w-3.5 h-3.5" />}
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className={`font-medium ${isDone ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                          {item.title}
                        </p>
                        {item.meetingId && item.meetingTitle && (
                          <button
                            type="button"
                            onClick={() => onOpenMeetingById(item.meetingId)}
                            className="mt-0.5 text-xs text-blue-700 hover:underline text-left cursor-pointer"
                          >
                            {item.meetingTitle}
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {item.assignee}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs whitespace-nowrap">
                        {item.dueDate ? (
                          <span className={isOverdue ? 'text-red-600 font-medium' : 'text-slate-600'}>
                            {isOverdue ? `Overdue · ${formatShortDate(item.dueDate)}` : formatShortDate(item.dueDate)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <span
                          className={
                            item.priority === 'High'
                              ? 'text-red-600 font-medium'
                              : item.priority === 'Medium'
                                ? 'text-amber-700 font-medium'
                                : 'text-slate-500'
                          }
                        >
                          {item.priority}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <ActionStatusLabel status={item.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditAction(item)}
                            aria-label="Edit action item"
                            className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAction(item.id)}
                            aria-label="Delete action item"
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
