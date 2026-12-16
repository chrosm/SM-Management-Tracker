import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Columns3,
  Edit3,
  List,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatShortDate, getTodayISO } from '../lib/dateUtils';
import {
  ACTION_STATUSES,
  ActionItem,
  ActionStatus,
  DirectoryUser,
  MEETING_TIERS,
  MeetingTier,
  PRIORITY_LEVELS,
  PriorityLevel,
} from '../types/meeting';
import { ActionStatusLabel } from './StatusText';

interface CollectiveBoardViewProps {
  loading: boolean;
  actionItems: ActionItem[];
  directoryUsers: DirectoryUser[];
  onSelectTask: (task: ActionItem) => void;
  onMoveTaskStage: (task: ActionItem, nextStatus: ActionStatus) => Promise<void>;
  onOpenNewTask: () => void;
  onEditTask: (task: ActionItem) => void;
  onDeleteTask: (taskId: string) => Promise<void>;
  onOpenMeetingById: (meetingId: string) => void;
}

export const CollectiveBoardView: React.FC<CollectiveBoardViewProps> = ({
  loading,
  actionItems,
  directoryUsers,
  onSelectTask,
  onMoveTaskStage,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onOpenMeetingById,
}) => {
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'All' | PriorityLevel>('All');
  const [tierFilter, setTierFilter] = useState<'All' | MeetingTier>('All');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<ActionStatus | null>(null);

  const today = getTodayISO();

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of directoryUsers) {
      map.set(u.email.toLowerCase(), u.fullName);
    }
    return map;
  }, [directoryUsers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return actionItems
      .filter((item) => {
        if (priorityFilter !== 'All' && item.priority !== priorityFilter) return false;
        if (tierFilter !== 'All' && item.tier !== tierFilter) return false;
        if (q) {
          const hay = `${item.title} ${item.assignee} ${item.meetingTitle} ${item.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'));
  }, [actionItems, search, priorityFilter, tierFilter]);

  const groupedByColumn = useMemo(() => {
    const groups: Record<ActionStatus, ActionItem[]> = {
      'To Do / Not Started': [],
      'In Progress': [],
      'Under Review': [],
      Completed: [],
    };
    for (const item of filtered) {
      const col = groups[item.status] ? item.status : 'To Do / Not Started';
      groups[col].push(item);
    }
    return groups;
  }, [filtered]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="cmd-card p-4 h-72 animate-pulse" />
        ))}
      </div>
    );
  }

  const handleDropOnColumn = async (stage: ActionStatus) => {
    setDragOverColumn(null);
    if (!draggedTaskId) return;
    const task = actionItems.find((a) => a.id === draggedTaskId);
    setDraggedTaskId(null);
    if (task && task.status !== stage) {
      await onMoveTaskStage(task, stage);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="cmd-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-[#7c7192] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, owners, meetings..."
              aria-label="Search collective board"
              className="w-full pl-9 pr-3 py-2 text-xs font-medium text-[#271c3b] bg-[#f8f5ff] border border-[#e5d9fa] rounded-xl focus:outline-2 focus:outline-[#8851e0] focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#f6f1ff] rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-white text-[#271c3b] shadow-xs'
                  : 'text-[#655b76] hover:text-[#271c3b]'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Kanban Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-[#271c3b] shadow-xs'
                  : 'text-[#655b76] hover:text-[#271c3b]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List View</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by tier"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as 'All' | MeetingTier)}
            className="px-3 py-2 text-xs font-semibold text-[#473b5d] bg-[#f8f5ff] border border-[#e5d9fa] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
          >
            <option value="All">All Tiers</option>
            {MEETING_TIERS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'All' | PriorityLevel)}
            className="px-3 py-2 text-xs font-semibold text-[#473b5d] bg-[#f8f5ff] border border-[#e5d9fa] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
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
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] rounded-xl shadow-[0_6px_16px_rgba(105,54,220,0.28)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Follow-Up</span>
          </button>
        </div>
      </div>

      {/* Kanban Board View */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {ACTION_STATUSES.map((stage, stageIdx) => {
            const colTasks = groupedByColumn[stage];
            const isOver = dragOverColumn === stage;
            return (
              <div
                key={stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverColumn(stage);
                }}
                onDragLeave={() => setDragOverColumn(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnColumn(stage);
                }}
                className={`border rounded-[20px] p-3.5 min-h-[380px] transition-colors ${
                  isOver
                    ? 'bg-[#efe8ff] border-[#8851e0]'
                    : 'bg-[#faf7ff] border-[#e9e3f3]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#e9e3f3]">
                  <h3 className="text-xs font-bold text-[#271c3b] whitespace-nowrap">
                    {stage}
                  </h3>
                  <span className="font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#e5d9ff] text-[#452490]">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#8a7ea1]">
                      Drop tasks here
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const isOverdue = Boolean(
                        task.status !== 'Completed' && task.dueDate && task.dueDate < today
                      );
                      const prevStage = stageIdx > 0 ? ACTION_STATUSES[stageIdx - 1] : null;
                      const nextStage =
                        stageIdx < ACTION_STATUSES.length - 1
                          ? ACTION_STATUSES[stageIdx + 1]
                          : null;

                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDraggedTaskId(task.id)}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverColumn(null);
                          }}
                          className="bg-white border border-[#e9e3f3] rounded-2xl p-3.5 hover:border-[#c8b8eb] shadow-xs transition-all space-y-2.5 cursor-pointer"
                          onClick={() => onSelectTask(task)}
                        >
                          <p className="text-sm font-semibold text-[#271c3b] leading-snug">
                            {task.title}
                          </p>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#655b76]">
                            <span
                              className={
                                task.priority === 'High'
                                  ? 'text-[#b52762] font-bold'
                                  : task.priority === 'Medium'
                                    ? 'text-[#87481c] font-semibold'
                                    : 'text-[#655b76]'
                              }
                            >
                              {task.priority}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{task.assignee}</span>
                            {task.dueDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-mono tabular-nums ${
                                    isOverdue ? 'text-[#b52762] font-bold' : ''
                                  }`}
                                >
                                  {isOverdue ? 'Overdue ' : ''}
                                  {formatShortDate(task.dueDate)}
                                </span>
                              </>
                            )}
                          </div>

                          {(task.followupDates?.length ?? 0) > 0 && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#fff2e6] text-[#87481c] text-[10px] font-semibold">
                              <CalendarClock className="w-3 h-3" />
                              <span>
                                {task.followupDates?.length ?? 0} follow-up{(task.followupDates?.length ?? 0) === 1 ? '' : 's'}
                              </span>
                            </div>
                          )}

                          {(task.taggedEmails || []).length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {task.taggedEmails.slice(0, 3).map((em) => (
                                <span
                                  key={em}
                                  className="px-2 py-0.5 bg-[#f0eaff] text-[#5b2cd1] rounded-md text-[11px] font-semibold"
                                >
                                  @{userNameMap.get(em.toLowerCase()) || em.split('@')[0]}
                                </span>
                              ))}
                              {task.taggedEmails.length > 3 && (
                                <span className="text-[11px] text-[#655b76] font-mono tabular-nums">
                                  +{task.taggedEmails.length - 3}
                                </span>
                              )}
                            </div>
                          )}

                          <div
                            className="pt-2 border-t border-[#f0eaf9] flex items-center justify-between gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="text-[11px] text-[#8a7ea1] truncate">
                              {task.meetingTitle || task.tier}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {prevStage && (
                                <button
                                  type="button"
                                  title={`Move to ${prevStage}`}
                                  aria-label={`Move to ${prevStage}`}
                                  onClick={() => onMoveTaskStage(task, prevStage)}
                                  className="p-1 text-[#655b76] hover:text-[#271c3b] hover:bg-[#f0eaff] rounded-lg transition-colors cursor-pointer"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {nextStage && (
                                <button
                                  type="button"
                                  title={`Move to ${nextStage}`}
                                  aria-label={`Move to ${nextStage}`}
                                  onClick={() => onMoveTaskStage(task, nextStage)}
                                  className="p-1 text-[#655b76] hover:text-[#271c3b] hover:bg-[#f0eaff] rounded-lg transition-colors cursor-pointer"
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List View */
        <div className="cmd-card overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-semibold text-[#271c3b]">
                No collective tasks match your filters
              </p>
              <button
                type="button"
                onClick={onOpenNewTask}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Follow-Up</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e9e3f3] bg-[#faf7ff] text-[11px] font-bold uppercase tracking-wider text-[#6e6088]">
                    <th className="py-3 px-5">Task</th>
                    <th className="py-3 px-4 whitespace-nowrap">Owner &amp; Tagged</th>
                    <th className="py-3 px-4 whitespace-nowrap">Due &amp; Follow-ups</th>
                    <th className="py-3 px-4 whitespace-nowrap">Priority</th>
                    <th className="py-3 px-4 whitespace-nowrap">Stage</th>
                    <th className="py-3 px-5 text-right whitespace-nowrap">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0eaf9] text-sm">
                  {filtered.map((task) => {
                    const isOverdue = Boolean(
                      task.status !== 'Completed' && task.dueDate && task.dueDate < today
                    );
                    return (
                      <tr
                        key={task.id}
                        onClick={() => onSelectTask(task)}
                        className="hover:bg-[#faf7ff] transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-[#271c3b]">{task.title}</p>
                          {task.meetingId && task.meetingTitle && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenMeetingById(task.meetingId);
                              }}
                              className="mt-0.5 text-xs font-medium text-[#6936dc] hover:underline text-left cursor-pointer"
                            >
                              {task.meetingTitle}
                            </button>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#271c3b]">
                          <p className="font-medium">{task.assignee}</p>
                          {(task.taggedEmails || []).length > 0 && (
                            <p className="text-[11px] text-[#5b2cd1] mt-0.5">
                              {task.taggedEmails
                                .map((em) => `@${userNameMap.get(em.toLowerCase()) || em.split('@')[0]}`)
                                .join(', ')}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          {task.dueDate ? (
                            <span
                              className={`font-mono tabular-nums ${
                                isOverdue ? 'text-[#b52762] font-bold' : 'text-[#655b76]'
                              }`}
                            >
                              {isOverdue ? `Overdue · ${formatShortDate(task.dueDate)}` : formatShortDate(task.dueDate)}
                            </span>
                          ) : (
                            <span className="text-[#9e93b3]">—</span>
                          )}
                          {task.followupDates && task.followupDates.length > 0 && (
                            <p className="mt-0.5 text-[11px] text-[#87481c]">
                              {task.followupDates.join(', ')}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              task.priority === 'High'
                                ? 'text-[#b52762] font-bold'
                                : task.priority === 'Medium'
                                  ? 'text-[#87481c] font-semibold'
                                  : 'text-[#655b76]'
                            }
                          >
                            {task.priority}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <ActionStatusLabel status={task.status} />
                        </td>
                        <td
                          className="py-3.5 px-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              aria-label="Edit task"
                              className="p-1.5 text-[#655b76] hover:text-[#271c3b] hover:bg-[#f0eaff] rounded-lg transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTask(task.id)}
                              aria-label="Delete task"
                              className="p-1.5 text-[#655b76] hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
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
      )}
    </div>
  );
};
