import React, { useMemo, useState } from 'react';
import { ArrowUpDown, CalendarPlus, FileSpreadsheet, Plus, Search } from 'lucide-react';
import { buildGoogleCalendarUrl } from '../lib/calendarUtils';
import { formatDurationMins, formatShortDate, formatTime12h } from '../lib/dateUtils';
import {
  Meeting,
  MEETING_STATUSES,
  MEETING_TIERS,
  MeetingStatus,
  MeetingTier,
} from '../types/meeting';
import { MeetingStatusLabel } from './StatusText';

interface MeetingsViewProps {
  loading: boolean;
  meetings: Meeting[];
  canCreateMeetings: boolean;
  onSelectMeeting: (meeting: Meeting) => void;
  onOpenNewMeeting: () => void;
  onOpenHistoricalImport: () => void;
}

export const MeetingsView: React.FC<MeetingsViewProps> = ({
  loading,
  meetings,
  canCreateMeetings,
  onSelectMeeting,
  onOpenNewMeeting,
  onOpenHistoricalImport,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | MeetingStatus>('All');
  const [tierFilter, setTierFilter] = useState<'All' | MeetingTier>('All');
  const [sortAsc, setSortAsc] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return meetings
      .filter((m) => {
        if (statusFilter !== 'All' && m.status !== statusFilter) return false;
        if (tierFilter !== 'All' && m.tier !== tierFilter) return false;
        if (q) {
          const hay = `${m.title} ${m.location} ${(m.assignedEmails || []).join(' ')} ${m.attendees.join(' ')} ${m.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp =
          a.scheduledDate.localeCompare(b.scheduledDate) ||
          a.scheduledTime.localeCompare(b.scheduledTime);
        return sortAsc ? cmp : -cmp;
      });
  }, [meetings, search, statusFilter, tierFilter, sortAsc]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, attendee, summary..."
              aria-label="Search meetings"
              className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(['All', ...MEETING_STATUSES] as const).map((status) => (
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

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by meeting tier"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as 'All' | MeetingTier)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          >
            <option value="All">All Tiers</option>
            {MEETING_TIERS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSortAsc((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <span>{sortAsc ? 'Oldest First' : 'Newest First'}</span>
          </button>

          {canCreateMeetings && (
            <button
              type="button"
              onClick={onOpenHistoricalImport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
              <span>Import Historical</span>
            </button>
          )}
        </div>
      </div>

      {/* Meetings Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              {meetings.length === 0 ? 'No meetings logged yet' : 'No meetings match your filters'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {meetings.length === 0
                ? 'Schedule a session or import historical meeting records.'
                : 'Adjust your search query or status filters.'}
            </p>
            {meetings.length === 0 && canCreateMeetings && (
              <button
                type="button"
                onClick={onOpenNewMeeting}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log First Meeting</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 whitespace-nowrap">Date &amp; Time</th>
                  <th className="py-3 px-4">Meeting</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tier</th>
                  <th className="py-3 px-4 whitespace-nowrap">Assigned Users</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Duration</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Calendar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((m) => {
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
                    <tr
                      key={m.id}
                      onClick={() => onSelectMeeting(m)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatShortDate(m.scheduledDate)} · {formatTime12h(m.scheduledTime)}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{m.title}</p>
                        {m.location && (
                          <p className="text-xs text-slate-500 truncate max-w-md">{m.location}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {m.tier || 'Leadership & Managers'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        {(m.assignedEmails || []).length > 0 ? (
                          <span className="truncate block max-w-[200px]">
                            {m.assignedEmails.slice(0, 2).join(', ')}
                            {m.assignedEmails.length > 2 ? ` +${m.assignedEmails.length - 2}` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatDurationMins(m.durationMins)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <MeetingStatusLabel status={m.status} />
                      </td>
                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={gcalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors"
                        >
                          <CalendarPlus className="w-3 h-3" />
                          <span>Schedule</span>
                        </a>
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
