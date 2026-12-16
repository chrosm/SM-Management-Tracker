import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  CalendarPlus,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { buildGoogleCalendarUrl } from '../lib/calendarUtils';
import { formatDurationMins, formatShortDate, formatTime12h } from '../lib/dateUtils';
import { deleteWordFile, downloadWordAttachment, saveWordFile } from '../lib/wordStore';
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
  onAttachWordFile: (meetingId: string, wordKey: string, wordName: string) => Promise<void>;
}

export const MeetingsView: React.FC<MeetingsViewProps> = ({
  loading,
  meetings,
  canCreateMeetings,
  onSelectMeeting,
  onOpenNewMeeting,
  onOpenHistoricalImport,
  onAttachWordFile,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | MeetingStatus>('All');
  const [tierFilter, setTierFilter] = useState<'All' | MeetingTier>('All');
  const [sortAsc, setSortAsc] = useState(false);
  const [wordNotice, setWordNotice] = useState<string | null>(null);
  const [attachingMeetingId, setAttachingMeetingId] = useState<string | null>(null);
  const wordPickerRef = useRef<HTMLInputElement | null>(null);
  const targetMeetingRef = useRef<Meeting | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return meetings
      .filter((m) => {
        if (statusFilter !== 'All' && m.status !== statusFilter) return false;
        if (tierFilter !== 'All' && m.tier !== tierFilter) return false;
        if (q) {
          const hay = `${m.title} ${m.location} ${(m.assignedEmails || []).join(' ')} ${m.attendees.join(' ')} ${m.notes} ${m.wordName || ''}`.toLowerCase();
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

  const triggerWordPicker = (m: Meeting) => {
    targetMeetingRef.current = m;
    wordPickerRef.current?.click();
  };

  const handleWordFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = targetMeetingRef.current;
    e.target.value = '';
    if (!file || !target) return;

    setWordNotice(null);
    setAttachingMeetingId(target.id);
    try {
      const { wordKey, wordName } = await saveWordFile(file);
      await onAttachWordFile(target.id, wordKey, wordName);
      if (target.wordKey) {
        await deleteWordFile(target.wordKey);
      }
      setWordNotice(`Attached "${wordName}" to "${target.title}".`);
    } catch (err) {
      setWordNotice(err instanceof Error ? err.message : 'Unable to attach Word file.');
    } finally {
      setAttachingMeetingId(null);
    }
  };

  const handleDownloadWord = async (m: Meeting) => {
    if (!m.wordKey || !m.wordName) return;
    setWordNotice(null);
    try {
      await downloadWordAttachment(m.wordKey, m.wordName);
    } catch (err) {
      setWordNotice(
        err instanceof Error
          ? err.message
          : 'Word document unavailable in this browser. Upload it again or restore a backup.'
      );
    }
  };

  if (loading) {
    return (
      <div className="cmd-card p-6 space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-11 bg-[#f6f1ff] rounded animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <input
        ref={wordPickerRef}
        type="file"
        accept=".doc,.docx"
        onChange={handleWordFilePicked}
        className="hidden"
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[1.45px] text-[#6031c2]">
            Executive Office
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#271c3b]">
            Minutes &amp; Meetings
          </h2>
          <p className="mt-1 text-xs text-[#655b76]">
            Attach one Word document (.doc/.docx) per session, manage C-Team confidential notes, and sync directly with Google Calendar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreateMeetings && (
            <>
              <button
                type="button"
                onClick={onOpenHistoricalImport}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#543688] bg-[#f0eaff] hover:bg-[#e5d9ff] border border-[#e5d9fa] rounded-lg transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Import Historical</span>
              </button>
              <button
                type="button"
                onClick={onOpenNewMeeting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg shadow-[0_4px_12px_#6733d422] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Minutes / Meeting</span>
              </button>
            </>
          )}
        </div>
      </div>

      {wordNotice && (
        <div className="px-4 py-2.5 rounded-lg border-l-[3px] border-[#6936dc] bg-[#f6f1ff] text-xs text-[#543688] flex items-center justify-between">
          <span>{wordNotice}</span>
          <button
            type="button"
            onClick={() => setWordNotice(null)}
            className="font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="cmd-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-[#655b76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, attendee, summary..."
              aria-label="Search meetings"
              className="w-full pl-9 pr-3 py-2 text-xs text-[#271c3b] bg-[#f6f1ff] border border-[#e5d9fa] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#f6f1ff] rounded-lg overflow-x-auto">
            {(['All', ...MEETING_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-[#271c3b] shadow-sm'
                    : 'text-[#655b76] hover:text-[#271c3b]'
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
            className="px-3 py-2 text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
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
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg hover:bg-[#f6f1ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#6031c2]" />
            <span>{sortAsc ? 'Oldest First' : 'Newest First'}</span>
          </button>
        </div>
      </div>

      {/* Meetings Data Table */}
      <div className="cmd-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-[#271c3b]">
              {meetings.length === 0 ? 'No meetings or minutes logged yet' : 'No meetings match your filters'}
            </p>
            <p className="mt-1 text-xs text-[#655b76]">
              {meetings.length === 0
                ? 'Select Add Minutes / Meeting or import historical records to get started.'
                : 'Adjust your search query or status filters.'}
            </p>
            {meetings.length === 0 && canCreateMeetings && (
              <button
                type="button"
                onClick={onOpenNewMeeting}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log First Meeting</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#e9e3f3] bg-[#faf7ff] text-[10px] uppercase tracking-wider font-semibold text-[#695e7b]">
                  <th className="py-3 px-5 whitespace-nowrap">Date &amp; Time</th>
                  <th className="py-3 px-4">Meeting &amp; Tier</th>
                  <th className="py-3 px-4 whitespace-nowrap">Assigned Users</th>
                  <th className="py-3 px-4 whitespace-nowrap">Word Document</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0ebf8] text-xs">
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
                      className="hover:bg-[#faf7ff] transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5 font-mono tabular-nums text-[11px] text-[#655b76] whitespace-nowrap">
                        <div>{formatShortDate(m.scheduledDate)}</div>
                        <div>
                          {formatTime12h(m.scheduledTime)} · {formatDurationMins(m.durationMins)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#271c3b]">{m.title}</p>
                        <p className="text-[11px] text-[#655b76] truncate max-w-md">
                          {m.tier || 'Leadership & Managers'}
                          {m.location ? ` · ${m.location}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-[11px] text-[#655b76]">
                        {(m.assignedEmails || []).length > 0 ? (
                          <span className="truncate block max-w-[180px]">
                            {m.assignedEmails.slice(0, 2).join(', ')}
                            {m.assignedEmails.length > 2 ? ` +${m.assignedEmails.length - 2}` : ''}
                          </span>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                      <td
                        className="py-3.5 px-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {m.wordKey && m.wordName ? (
                          <div className="space-y-1">
                            <p className="font-semibold text-[#271c3b] flex items-center gap-1 max-w-[170px] truncate">
                              <FileText className="w-3.5 h-3.5 text-[#6936dc] shrink-0" />
                              <span className="truncate">{m.wordName}</span>
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleDownloadWord(m)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6031c2] hover:underline cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Download</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => triggerWordPicker(m)}
                                className="text-[11px] font-semibold text-[#655b76] hover:text-[#271c3b] cursor-pointer"
                              >
                                Replace
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={attachingMeetingId === m.id}
                            onClick={() => triggerWordPicker(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#543688] bg-[#f0eaff] hover:bg-[#e5d9ff] rounded-md transition-colors cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            <span>
                              {attachingMeetingId === m.id ? 'Attaching...' : 'Upload Word file'}
                            </span>
                          </button>
                        )}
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#543688] bg-[#f0eaff] hover:bg-[#e5d9ff] border border-[#e5d9fa] rounded-md transition-colors"
                        >
                          <CalendarPlus className="w-3 h-3" />
                          <span>Google Calendar</span>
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
