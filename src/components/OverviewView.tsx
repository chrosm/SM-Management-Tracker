import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  Check,
  Clock,
  FileText,
  IndianRupee,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { buildGoogleCalendarUrl } from '../lib/calendarUtils';
import {
  addDaysISO,
  formatShortDate,
  formatTime12h,
  getStartOfWeekISO,
  getTodayISO,
} from '../lib/dateUtils';
import {
  ActionItem,
  ActionStatus,
  CalendarEvent,
  DepartmentPulse,
  ExpenseItem,
  LIMITS,
  Meeting,
  WorkspaceTab,
} from '../types/meeting';
import { MeetingStatusLabel } from './StatusText';

interface OverviewViewProps {
  loading: boolean;
  userDisplayName: string;
  meetings: Meeting[];
  actionItems: ActionItem[];
  calendarEvents: CalendarEvent[];
  expenses: ExpenseItem[];
  departmentPulse: DepartmentPulse[];
  canCreateMeetings: boolean;
  onOpenNewMeeting: () => void;
  onOpenNewTask: () => void;
  onSelectMeeting: (meeting: Meeting) => void;
  onToggleActionStatus: (item: ActionItem, nextStatus: ActionStatus) => Promise<void>;
  onSelectTask: (item: ActionItem) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onCreatePulse: (name: string, coverage: number) => Promise<void>;
  onUpdatePulse: (id: string, name: string, coverage: number) => Promise<void>;
  onDeletePulse: (id: string) => Promise<void>;
}

const BAR_COLORS = ['#9361ec', '#20b995', '#f578aa'];

export const OverviewView: React.FC<OverviewViewProps> = ({
  loading,
  userDisplayName,
  meetings,
  actionItems,
  calendarEvents,
  expenses,
  departmentPulse,
  canCreateMeetings,
  onOpenNewMeeting,
  onOpenNewTask,
  onSelectMeeting,
  onToggleActionStatus,
  onSelectTask,
  onNavigateTab,
  onCreatePulse,
  onUpdatePulse,
  onDeletePulse,
}) => {
  const today = getTodayISO();
  const weekStart = getStartOfWeekISO(today);

  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptCov, setNewDeptCov] = useState(80);
  const [addingDept, setAddingDept] = useState(false);

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
    return `Good ${part}, ${userDisplayName}`;
  }, [userDisplayName]);

  const metrics = useMemo(() => {
    const openActions = actionItems.filter((a) => a.status !== 'Completed').length;
    const overdueActions = actionItems.filter(
      (a) => a.status !== 'Completed' && a.dueDate && a.dueDate < today
    ).length;
    const wordMinutesCount = meetings.filter((m) => Boolean(m.wordKey)).length;
    const upcomingEventsCount =
      calendarEvents.filter((e) => e.date >= today).length +
      meetings.filter(
        (m) => (m.status === 'Scheduled' || m.status === 'In Progress') && m.scheduledDate >= today
      ).length;
    const openExpenseClaims = expenses.filter(
      (e) => e.status === 'Pending' || e.status === 'Submitted'
    ).length;

    return {
      openActions,
      overdueActions,
      wordMinutesCount,
      upcomingEventsCount,
      openExpenseClaims,
    };
  }, [actionItems, meetings, calendarEvents, expenses, today]);

  const weeklyChartData = useMemo(() => {
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return labels.map((label, idx) => {
      const dateISO = addDaysISO(weekStart, idx);
      const dayMeetings = meetings.filter(
        (m) => m.scheduledDate === dateISO && m.status !== 'Cancelled'
      );
      const totalMins = dayMeetings.reduce((sum, m) => sum + m.durationMins, 0);
      return {
        day: label,
        hours: Number((totalMins / 60).toFixed(2)),
      };
    });
  }, [meetings, weekStart]);

  const upcomingMeetings = useMemo(() => {
    return meetings
      .filter(
        (m) =>
          (m.status === 'Scheduled' || m.status === 'In Progress') && m.scheduledDate >= today
      )
      .sort(
        (a, b) =>
          a.scheduledDate.localeCompare(b.scheduledDate) ||
          a.scheduledTime.localeCompare(b.scheduledTime)
      )
      .slice(0, 4);
  }, [meetings, today]);

  const upcomingEvents = useMemo(() => {
    return calendarEvents
      .filter((e) => e.date >= today)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      .slice(0, 4);
  }, [calendarEvents, today]);

  const priorityActions = useMemo(() => {
    const rank = { High: 0, Medium: 1, Low: 2 };
    return actionItems
      .filter((a) => a.status !== 'Completed')
      .sort((a, b) => {
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && b.dueDate) return 1;
        return rank[a.priority] - rank[b.priority];
      })
      .slice(0, 5);
  }, [actionItems]);

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    setAddingDept(true);
    try {
      await onCreatePulse(newDeptName.trim(), newDeptCov);
      setNewDeptName('');
      setNewDeptCov(80);
    } finally {
      setAddingDept(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="cmd-card p-5 h-28 animate-pulse" />
          ))}
        </div>
        <div className="cmd-card p-6 h-64 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[1.45px] text-[#6031c2]">
            Executive Office
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#271c3b]">
            {greeting}
          </h2>
          <p className="mt-1 text-xs text-[#655b76]">
            Select any summary card to open its records, or track collective tasks and upcoming schedule below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#543688] bg-[#f0eaff] hover:bg-[#e5d9ff] border border-[#e5d9fa] rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Follow-up</span>
          </button>
          {canCreateMeetings && (
            <button
              type="button"
              onClick={onOpenNewMeeting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg shadow-[0_4px_12px_#6733d422] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Meeting</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Clickable Pastel KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('collective')}
          className="text-left rounded-xl p-4 relative overflow-hidden bg-[#e5d9ff] text-[#4b2395] border border-transparent hover:border-[#4b2395] transition-colors shadow-[0_5px_20px_#45218a0a] cursor-pointer"
        >
          <div className="text-[11px] font-semibold">Open follow-ups</div>
          <div className="font-display text-3xl font-bold tracking-tight my-1.5 tabular-nums">
            {metrics.openActions}
          </div>
          <div className="text-[10px]">
            {metrics.overdueActions > 0
              ? `${metrics.overdueActions} overdue · Across all departments`
              : 'Across all departments'}
          </div>
          <div className="absolute right-4 top-4 w-8 h-8 rounded-lg bg-[#ffffffab] grid place-items-center">
            <Clock className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('meetings')}
          className="text-left rounded-xl p-4 relative overflow-hidden bg-[#c5f6e7] text-[#065c48] border border-transparent hover:border-[#065c48] transition-colors shadow-[0_5px_20px_#45218a0a] cursor-pointer"
        >
          <div className="text-[11px] font-semibold">Minutes documents</div>
          <div className="font-display text-3xl font-bold tracking-tight my-1.5 tabular-nums">
            {metrics.wordMinutesCount}
          </div>
          <div className="text-[10px]">
            Word files attached · {meetings.length} total sessions
          </div>
          <div className="absolute right-4 top-4 w-8 h-8 rounded-lg bg-[#ffffffab] grid place-items-center">
            <FileText className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('yearCalendar')}
          className="text-left rounded-xl p-4 relative overflow-hidden bg-[#ffdfca] text-[#83380c] border border-transparent hover:border-[#83380c] transition-colors shadow-[0_5px_20px_#45218a0a] cursor-pointer"
        >
          <div className="text-[11px] font-semibold">Calendar events</div>
          <div className="font-display text-3xl font-bold tracking-tight my-1.5 tabular-nums">
            {metrics.upcomingEventsCount}
          </div>
          <div className="text-[10px]">Today and upcoming</div>
          <div className="absolute right-4 top-4 w-8 h-8 rounded-lg bg-[#ffffffab] grid place-items-center">
            <CalendarDays className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('expenses')}
          className="text-left rounded-xl p-4 relative overflow-hidden bg-[#ffd9ec] text-[#892154] border border-transparent hover:border-[#892154] transition-colors shadow-[0_5px_20px_#45218a0a] cursor-pointer"
        >
          <div className="text-[11px] font-semibold">Open expense claims</div>
          <div className="font-display text-3xl font-bold tracking-tight my-1.5 tabular-nums">
            {metrics.openExpenseClaims}
          </div>
          <div className="text-[10px]">For finance review</div>
          <div className="absolute right-4 top-4 w-8 h-8 rounded-lg bg-[#ffffffab] grid place-items-center">
            <IndianRupee className="w-4 h-4" />
          </div>
        </button>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_0.85fr] gap-4 items-start">
        {/* Left Column */}
        <div className="space-y-4">
          {/* Priority Follow-ups */}
          <section className="cmd-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#e9e3f3] flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-sm font-bold text-[#271c3b]">
                  Priority Follow-ups
                </h3>
                <p className="text-[11px] text-[#655b76]">Actions with an owner and next date</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('collective')}
                className="text-xs font-semibold text-[#6031c2] hover:underline cursor-pointer"
              >
                View all →
              </button>
            </div>

            {priorityActions.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#655b76]">
                No open follow-ups yet. Select New Follow-up to start tracking.
              </div>
            ) : (
              <div className="divide-y divide-[#f0ebf8]">
                {priorityActions.map((item) => {
                  const isOverdue = Boolean(item.dueDate && item.dueDate < today);
                  return (
                    <div
                      key={item.id}
                      onClick={() => onSelectTask(item)}
                      className="px-5 py-3.5 flex items-start justify-between gap-3 hover:bg-[#faf7ff] transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleActionStatus(item, 'Completed');
                          }}
                          aria-label={`Complete ${item.title}`}
                          className="mt-0.5 w-4 h-4 rounded border border-[#c7bade] bg-white hover:border-[#6836d9] flex items-center justify-center shrink-0 cursor-pointer group"
                        >
                          <Check className="w-3 h-3 text-transparent group-hover:text-[#6836d9]" />
                        </button>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#271c3b] truncate">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#655b76]">
                            {item.assignee} · {item.status} ·{' '}
                            <span className={isOverdue ? 'text-[#892154] font-semibold' : ''}>
                              {item.dueDate
                                ? isOverdue
                                  ? `Overdue (${formatShortDate(item.dueDate)})`
                                  : `Due ${formatShortDate(item.dueDate)}`
                                : 'No due date'}
                            </span>
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                          item.priority === 'High'
                            ? 'bg-[#ffd9ec] text-[#892154]'
                            : item.priority === 'Medium'
                              ? 'bg-[#ffdfca] text-[#83380c]'
                              : 'bg-[#f0eaff] text-[#543688]'
                        }`}
                      >
                        {item.priority}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Department Pulse */}
          <section className="cmd-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#271c3b]">
                  Department Pulse
                </h3>
                <p className="text-[11px] text-[#655b76]">
                  Edit department name or reporting coverage percentage inline
                </p>
              </div>
            </div>

            {departmentPulse.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#655b76] border border-dashed border-[#e9e3f3] rounded-xl">
                No departments tracked yet. Add a department below to monitor update coverage.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {departmentPulse.map((d, idx) => (
                  <div
                    key={d.id}
                    className="border border-[#e9e3f3] rounded-xl p-3 bg-white space-y-2 relative group"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <input
                        type="text"
                        defaultValue={d.name}
                        maxLength={LIMITS.DEPARTMENT_MAX}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v && v !== d.name) onUpdatePulse(d.id, v, d.coverage);
                          else e.target.value = d.name;
                        }}
                        className="w-full text-xs font-semibold text-[#271c3b] bg-transparent rounded px-1 py-0.5 hover:bg-[#f5f0ff] focus:bg-white focus:outline-2 focus:outline-[#8851e0]"
                      />
                      <button
                        type="button"
                        onClick={() => onDeletePulse(d.id)}
                        aria-label={`Remove ${d.name}`}
                        className="opacity-0 group-hover:opacity-100 p-1 text-[#655b76] hover:text-[#892154] rounded transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-[#655b76]">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={d.coverage}
                        onBlur={(e) => {
                          const n = Math.min(100, Math.max(0, Math.round(Number(e.target.value) || 0)));
                          e.target.value = String(n);
                          if (n !== d.coverage) onUpdatePulse(d.id, d.name, n);
                        }}
                        className="w-12 text-xs font-mono text-[#271c3b] bg-transparent rounded px-1 py-0.5 hover:bg-[#f5f0ff] focus:bg-white focus:outline-2 focus:outline-[#8851e0]"
                      />
                      <span>% update coverage</span>
                    </div>
                    <div className="h-1.5 bg-[#f1eafa] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(0, d.coverage))}%`,
                          backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddDepartment} className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
                placeholder="Department name (e.g. Operations)"
                className="flex-1 min-w-[160px] px-3 py-1.5 text-xs border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={newDeptCov}
                onChange={(e) => setNewDeptCov(Number(e.target.value))}
                className="w-20 px-2.5 py-1.5 text-xs font-mono border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              />
              <button
                type="submit"
                disabled={addingDept || !newDeptName.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#543688] bg-[#f0eaff] hover:bg-[#e5d9ff] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Dept</span>
              </button>
            </form>
          </section>

          {/* Weekly Meeting Load Chart */}
          <section className="cmd-card p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#271c3b]">
                  Weekly Meeting Load
                </h3>
                <p className="text-[11px] text-[#655b76]">
                  Planned meeting hours per day for the current week
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#655b76]">
                Week of {formatShortDate(weekStart)}
              </span>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9e3f3" />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#655b76', fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#655b76', fontSize: 11 }}
                    unit="h"
                  />
                  <Tooltip
                    cursor={{ fill: '#f6f1ff' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #e9e3f3',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                    formatter={(value) => [`${value} hrs`, 'Meeting Time']}
                  />
                  <Bar dataKey="hours" fill="#6936dc" radius={[5, 5, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        {/* Right Column */}
        <div className="space-y-4">
          {/* Upcoming Schedule */}
          <section className="cmd-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#e9e3f3] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#271c3b]">
                  Upcoming Schedule
                </h3>
                <p className="text-[11px] text-[#655b76]">Meetings and executive commitments</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('yearCalendar')}
                className="text-xs font-semibold text-[#6031c2] hover:underline whitespace-nowrap cursor-pointer"
              >
                Open year calendar →
              </button>
            </div>

            {upcomingMeetings.length === 0 && upcomingEvents.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#655b76]">
                No upcoming meetings or calendar events recorded.
              </div>
            ) : (
              <div className="divide-y divide-[#f0ebf8]">
                {upcomingMeetings.map((m) => {
                  const gcalUrl = buildGoogleCalendarUrl({
                    title: m.title,
                    scheduledDate: m.scheduledDate,
                    scheduledTime: m.scheduledTime,
                    durationMins: m.durationMins,
                    location: m.location,
                    agenda: m.agenda,
                    notes: m.notes,
                    assignedEmails: m.assignedEmails,
                    tier: m.tier,
                  });
                  return (
                    <div
                      key={m.id}
                      onClick={() => onSelectMeeting(m)}
                      className="px-5 py-3 hover:bg-[#faf7ff] transition-colors cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-[#271c3b] truncate">{m.title}</p>
                        <MeetingStatusLabel status={m.status} />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#655b76]">
                        <span className="font-mono tabular-nums">
                          {m.scheduledDate === today ? 'Today' : formatShortDate(m.scheduledDate)} ·{' '}
                          {formatTime12h(m.scheduledTime)}
                        </span>
                        <a
                          href={gcalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-[#543688] bg-[#f0eaff] hover:bg-[#e5d9ff] rounded"
                        >
                          <CalendarPlus className="w-3 h-3" />
                          <span>Calendar</span>
                        </a>
                      </div>
                    </div>
                  );
                })}

                {upcomingEvents.map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => onNavigateTab('yearCalendar')}
                    className="px-5 py-3 hover:bg-[#faf7ff] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#271c3b] truncate">{ev.title}</p>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#c5f6e7] text-[#065c48]">
                        {ev.eventType}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-mono text-[#655b76]">
                      {ev.date === today ? 'Today' : formatShortDate(ev.date)} ·{' '}
                      {formatTime12h(ev.time)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Executive Desk Quick Actions */}
          <section className="cmd-card p-5 space-y-2.5">
            <div>
              <h3 className="font-display text-sm font-bold text-[#271c3b]">Executive Desk</h3>
              <p className="text-[11px] text-[#655b76]">Common actions</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('ai')}
              className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] hover:bg-[#f6f1ff] rounded-lg flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#6936dc]" />
              <span>Prepare a brief with AI</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('meetings')}
              className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] hover:bg-[#f6f1ff] rounded-lg flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#065c48]" />
              <span>Open minutes &amp; Word files</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('stakeholders')}
              className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] hover:bg-[#f6f1ff] rounded-lg flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <CalendarDays className="w-4 h-4 text-[#83380c]" />
              <span>Open stakeholders directory</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
