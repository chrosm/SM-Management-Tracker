import React, { useMemo } from 'react';
import { CalendarPlus, Check, Plus, Sparkles } from 'lucide-react';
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
  formatDurationMins,
  formatShortDate,
  formatTime12h,
  getStartOfWeekISO,
  getTodayISO,
} from '../lib/dateUtils';
import { ActionItem, ActionStatus, Decision, Meeting } from '../types/meeting';
import { MeetingStatusLabel } from './StatusText';

interface OverviewViewProps {
  loading: boolean;
  meetings: Meeting[];
  actionItems: ActionItem[];
  decisions: Decision[];
  seededDemo: boolean;
  seeding: boolean;
  canCreateMeetings: boolean;
  onSeedDemo: () => Promise<void>;
  onOpenNewMeeting: () => void;
  onSelectMeeting: (meeting: Meeting) => void;
  onToggleActionStatus: (item: ActionItem, nextStatus: ActionStatus) => Promise<void>;
  onSelectTask: (item: ActionItem) => void;
  onNavigateTab: (tab: 'meetings' | 'collective' | 'decisions') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  loading,
  meetings,
  actionItems,
  decisions,
  seededDemo,
  seeding,
  canCreateMeetings,
  onSeedDemo,
  onOpenNewMeeting,
  onSelectMeeting,
  onToggleActionStatus,
  onSelectTask,
  onNavigateTab,
}) => {
  const today = getTodayISO();
  const weekStart = getStartOfWeekISO(today);

  const metrics = useMemo(() => {
    const upcomingCount = meetings.filter(
      (m) => (m.status === 'Scheduled' || m.status === 'In Progress') && m.scheduledDate >= today
    ).length;
    const openActions = actionItems.filter((a) => a.status !== 'Completed').length;
    const overdueActions = actionItems.filter(
      (a) => a.status !== 'Completed' && a.dueDate && a.dueDate < today
    ).length;

    const weekEnd = addDaysISO(weekStart, 6);
    const weekMins = meetings
      .filter((m) => m.status !== 'Cancelled' && m.scheduledDate >= weekStart && m.scheduledDate <= weekEnd)
      .reduce((sum, m) => sum + m.durationMins, 0);

    return {
      upcomingCount,
      openActions,
      overdueActions,
      decisionsCount: decisions.length,
      weekHours: (weekMins / 60).toFixed(1),
    };
  }, [meetings, actionItems, decisions, today, weekStart]);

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
        count: dayMeetings.length,
        isToday: dateISO === today,
      };
    });
  }, [meetings, weekStart, today]);

  const upcomingMeetings = useMemo(() => {
    return meetings
      .filter((m) => m.status === 'Scheduled' || m.status === 'In Progress')
      .sort((a, b) => {
        const cmp = a.scheduledDate.localeCompare(b.scheduledDate);
        return cmp !== 0 ? cmp : a.scheduledTime.localeCompare(b.scheduledTime);
      })
      .slice(0, 6);
  }, [meetings]);

  const priorityActions = useMemo(() => {
    const rank = { High: 0, Medium: 1, Low: 2 };
    return actionItems
      .filter((a) => a.status !== 'Completed')
      .sort((a, b) => {
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        return rank[a.priority] - rank[b.priority];
      })
      .slice(0, 6);
  }, [actionItems]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-24 animate-pulse" />
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 h-64 animate-pulse" />
      </div>
    );
  }

  if (meetings.length === 0 && actionItems.length === 0 && decisions.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 sm:p-14 text-center max-w-2xl mx-auto mt-8">
        <h2 className="font-display text-xl font-bold text-slate-900">
          Your StudyMEDIC workspace is ready
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Log your first meeting to track agendas, session duration, collective tasks, and decisions—or load sample data to explore the workflow.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {canCreateMeetings && (
            <button
              type="button"
              onClick={onOpenNewMeeting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log First Meeting</span>
            </button>
          )}
          {!seededDemo && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedDemo}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-slate-500" />
              <span>{seeding ? 'Loading Sample Data...' : 'Load Sample Workspace'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Upcoming Sessions</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {metrics.upcomingCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Scheduled from today</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Open Action Items</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {metrics.openActions}
          </p>
          <p className={`mt-1 text-xs ${metrics.overdueActions > 0 ? 'text-red-600 font-medium' : 'text-slate-500'}`}>
            {metrics.overdueActions > 0
              ? `${metrics.overdueActions} overdue`
              : 'All due dates on track'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Decisions Logged</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {metrics.decisionsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across {meetings.length} meetings</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">This Week&apos;s Load</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {metrics.weekHours}h
          </p>
          <p className="mt-1 text-xs text-slate-500">Mon–Sun planned time</p>
        </div>
      </div>

      {/* Weekly Meeting Load Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Weekly Meeting Load
            </h2>
            <p className="text-xs text-slate-500">
              Planned meeting hours per day for the current week
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Week of {formatShortDate(weekStart)}
          </span>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64748B', fontSize: 12 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64748B', fontSize: 12 }}
                unit="h"
              />
              <Tooltip
                cursor={{ fill: '#F1F5F9' }}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
                formatter={(value) => [`${value} hrs`, 'Meeting Time']}
              />
              <Bar dataKey="hours" fill="#1E293B" radius={[4, 4, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2-Column Operational Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left: Upcoming Schedule with Direct Google Calendar Link */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Upcoming Schedule
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('meetings')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              View all meetings
            </button>
          </div>

          {upcomingMeetings.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No upcoming sessions scheduled.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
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
                    className="px-6 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{m.title}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums">
                          {m.scheduledDate === today ? 'Today' : formatShortDate(m.scheduledDate)} · {formatTime12h(m.scheduledTime)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{m.tier || 'Leadership & Managers'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatDurationMins(m.durationMins)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <a
                        href={gcalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Schedule on Google Calendar"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        <CalendarPlus className="w-3 h-3" />
                        <span className="hidden sm:inline">Google Calendar</span>
                      </a>
                      <MeetingStatusLabel status={m.status} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Priority Action Items */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Open Collective &amp; Action Tasks
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('collective')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              Open Collective Board
            </button>
          </div>

          {priorityActions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              All action items are completed.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {priorityActions.map((item) => {
                const isOverdue = Boolean(item.dueDate && item.dueDate < today);
                return (
                  <div
                    key={item.id}
                    onClick={() => onSelectTask(item)}
                    className="px-6 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-50/60 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleActionStatus(item, 'Completed');
                        }}
                        aria-label={`Complete ${item.title}`}
                        className="mt-0.5 w-5 h-5 rounded border border-slate-300 bg-white hover:border-emerald-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer group"
                      >
                        <Check className="w-3.5 h-3.5 text-transparent group-hover:text-emerald-600" />
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{item.assignee}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.status}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-mono tabular-nums ${isOverdue ? 'text-red-600 font-medium' : ''}`}>
                            {item.dueDate
                              ? isOverdue
                                ? `Overdue (${formatShortDate(item.dueDate)})`
                                : `Due ${formatShortDate(item.dueDate)}`
                              : 'No due date'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                        item.priority === 'High'
                          ? 'text-red-600'
                          : item.priority === 'Medium'
                            ? 'text-amber-700'
                            : 'text-slate-500'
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
      </div>
    </div>
  );
};
