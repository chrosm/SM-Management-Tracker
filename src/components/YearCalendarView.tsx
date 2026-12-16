import React, { useMemo, useState } from 'react';
import { CalendarPlus, ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { buildGoogleCalendarUrl } from '../lib/calendarUtils';
import { formatFullDate, formatTime12h, getTodayISO } from '../lib/dateUtils';
import { CalendarEventInput } from '../lib/firestoreService';
import {
  CALENDAR_EVENT_TYPES,
  CalendarEvent,
  CalendarEventType,
  LIMITS,
  Meeting,
} from '../types/meeting';

interface YearCalendarViewProps {
  loading: boolean;
  calendarEvents: CalendarEvent[];
  meetings: Meeting[];
  currentUserEmail: string;
  onCreateEvent: (input: CalendarEventInput) => Promise<void>;
  onUpdateEvent: (eventId: string, input: CalendarEventInput) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onSelectMeeting: (meeting: Meeting) => void;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const YearCalendarView: React.FC<YearCalendarViewProps> = ({
  loading,
  calendarEvents,
  meetings,
  currentUserEmail,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onSelectMeeting,
}) => {
  const today = getTodayISO();
  const [calendarYear, setCalendarYear] = useState<number>(new Date().getFullYear());
  const [selectedDate, setSelectedDate] = useState<string>(today);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('10:00');
  const [eventType, setEventType] = useState<CalendarEventType>('Meeting');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const itemsByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of calendarEvents) {
      counts.set(ev.date, (counts.get(ev.date) || 0) + 1);
    }
    for (const m of meetings) {
      if (m.status !== 'Cancelled') {
        counts.set(m.scheduledDate, (counts.get(m.scheduledDate) || 0) + 1);
      }
    }
    return counts;
  }, [calendarEvents, meetings]);

  const selectedDayEvents = useMemo(
    () =>
      calendarEvents
        .filter((e) => e.date === selectedDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [calendarEvents, selectedDate]
  );

  const selectedDayMeetings = useMemo(
    () =>
      meetings
        .filter((m) => m.scheduledDate === selectedDate && m.status !== 'Cancelled')
        .sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime)),
    [meetings, selectedDate]
  );

  const openAddModal = (prefillDate: string) => {
    setEditingEvent(null);
    setTitle('');
    setDate(prefillDate || today);
    setTime('10:00');
    setEventType('Meeting');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setTitle(ev.title);
    setDate(ev.date);
    setTime(ev.time);
    setEventType(ev.eventType);
    setNotes(ev.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload: CalendarEventInput = {
        title: title.trim(),
        date,
        time,
        eventType,
        notes,
        assignedEmails: editingEvent?.assignedEmails?.length
          ? editingEvent.assignedEmails
          : currentUserEmail
            ? [currentUserEmail]
            : [],
      };
      if (editingEvent) {
        await onUpdateEvent(editingEvent.id, payload);
      } else {
        await onCreateEvent(payload);
      }
      setSelectedDate(date);
      setCalendarYear(Number(date.slice(0, 4)) || calendarYear);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="cmd-card p-4 h-56 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Year Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[1.45px] text-[#6031c2]">
            Executive Office
          </p>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#271c3b]">
            Year Calendar
          </h2>
          <p className="mt-1 text-xs text-[#655b76]">
            View all 12 months, meetings, and executive commitments. Select any day to inspect or add schedules.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 cmd-card px-2 py-1">
            <button
              type="button"
              onClick={() => {
                const next = calendarYear - 1;
                setCalendarYear(next);
                setSelectedDate(`${next}-01-01`);
              }}
              aria-label="Previous year"
              className="p-1.5 rounded-lg hover:bg-[#f6f1ff] text-[#655b76] hover:text-[#271c3b] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <strong className="font-display text-sm font-bold text-[#271c3b] px-2 min-w-[56px] text-center">
              {calendarYear}
            </strong>
            <button
              type="button"
              onClick={() => {
                const next = calendarYear + 1;
                setCalendarYear(next);
                setSelectedDate(`${next}-01-01`);
              }}
              aria-label="Next year"
              className="p-1.5 rounded-lg hover:bg-[#f6f1ff] text-[#655b76] hover:text-[#271c3b] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCalendarYear(new Date().getFullYear());
                setSelectedDate(today);
              }}
              className="ml-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#f0eaff] text-[#543688] hover:bg-[#e5d9ff] cursor-pointer"
            >
              Today
            </button>
          </div>

          <button
            type="button"
            onClick={() => openAddModal(selectedDate)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg shadow-[0_4px_12px_#6733d422] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Schedule</span>
          </button>
        </div>
      </div>

      {/* 12-Month Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 12 }, (_, mIdx) => {
          const first = new Date(calendarYear, mIdx, 1);
          const offset = (first.getDay() + 6) % 7;
          const daysInMonth = new Date(calendarYear, mIdx + 1, 0).getDate();
          const monthLabel = first.toLocaleDateString('en-US', { month: 'long' });

          return (
            <section key={mIdx} className="cmd-card p-3.5 min-w-0">
              <h3 className="font-display text-xs font-bold text-[#271c3b] mb-2.5">{monthLabel}</h3>
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAYS.map((wd, idx) => (
                  <div
                    key={idx}
                    className="text-center text-[10px] font-medium text-[#695e7b] py-1"
                  >
                    {wd}
                  </div>
                ))}
                {Array.from({ length: offset }).map((_, emptyIdx) => (
                  <div key={`e-${emptyIdx}`} className="min-h-[30px]" />
                ))}
                {Array.from({ length: daysInMonth }, (_, dIdx) => {
                  const day = dIdx + 1;
                  const iso = `${calendarYear}-${String(mIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const count = itemsByDate.get(iso) || 0;
                  const isToday = iso === today;
                  const isSelected = iso === selectedDate;

                  let cellClasses =
                    'text-[#342846] hover:bg-[#f5f0ff] hover:text-[#32184d]';
                  if (isSelected) {
                    cellClasses = 'bg-[#6836d9] text-white font-bold';
                  } else if (count > 0) {
                    cellClasses = 'bg-[#c5f6e7] text-[#065c48] font-semibold';
                  }

                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => setSelectedDate(iso)}
                      aria-label={`${iso}, ${count} schedules`}
                      className={`min-h-[30px] rounded-md text-[11px] flex flex-col items-center justify-center transition-colors cursor-pointer ${cellClasses} ${
                        isToday && !isSelected ? 'ring-2 ring-inset ring-[#af59e4] text-[#60259a] font-bold' : ''
                      }`}
                    >
                      <span>{day}</span>
                      {count > 0 && (
                        <span className="text-[8px] leading-none opacity-80">{count} •</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Selected Day Schedule Panel */}
      <section className="cmd-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#271c3b]">
              {formatFullDate(selectedDate)}
            </h3>
            <p className="text-xs text-[#655b76]">
              {selectedDayMeetings.length} meeting{selectedDayMeetings.length === 1 ? '' : 's'} &amp;{' '}
              {selectedDayEvents.length} calendar item{selectedDayEvents.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAddModal(selectedDate)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Schedule</span>
          </button>
        </div>

        {selectedDayMeetings.length === 0 && selectedDayEvents.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#655b76] border border-dashed border-[#e9e3f3] rounded-xl">
            No schedules for this date yet. Add one to get started.
          </div>
        ) : (
          <div className="space-y-2.5">
            {selectedDayMeetings.map((m) => {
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
                  className="flex flex-wrap items-center justify-between gap-3 border border-[#e9e3f3] rounded-xl px-4 py-3 hover:bg-[#f5f0ff]/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <time className="font-mono tabular-nums text-xs font-semibold text-[#6031c2] min-w-[68px]">
                      {formatTime12h(m.scheduledTime)}
                    </time>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#271c3b] truncate">{m.title}</p>
                      <p className="text-[11px] text-[#655b76] truncate">
                        Meeting · {m.tier} {m.location ? `· ${m.location}` : ''}
                      </p>
                    </div>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <a
                      href={gcalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#f0eaff] text-[#543688] hover:bg-[#e5d9ff] rounded-md transition-colors"
                    >
                      <CalendarPlus className="w-3 h-3" />
                      <span>Google Calendar</span>
                    </a>
                  </div>
                </div>
              );
            })}

            {selectedDayEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 border border-[#e9e3f3] rounded-xl px-4 py-3 hover:bg-[#f5f0ff]/50 transition-colors"
              >
                <div
                  onClick={() => openEditModal(ev)}
                  className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                >
                  <time className="font-mono tabular-nums text-xs font-semibold text-[#065c48] min-w-[68px]">
                    {formatTime12h(ev.time)}
                  </time>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-[#271c3b] truncate">{ev.title}</p>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#c5f6e7] text-[#065c48]">
                        {ev.eventType}
                      </span>
                    </div>
                    {ev.notes && <p className="text-[11px] text-[#655b76] mt-0.5">{ev.notes}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(ev)}
                    className="text-xs font-semibold text-[#6031c2] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEvent(ev.id)}
                    aria-label="Delete schedule item"
                    className="p-1.5 text-[#655b76] hover:text-[#892154] hover:bg-[#ffd9ec]/40 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add / Edit Schedule Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#271c3b]/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="cmd-card w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#271c3b]">
                {editingEvent ? 'Edit Schedule Item' : 'Add Schedule Item'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#655b76] hover:text-[#271c3b] rounded-lg hover:bg-[#f6f1ff] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                  Commitment / Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.ACTION_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Board Briefing or Contract Deadline"
                  className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Time
                  </label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                    Type
                  </label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as CalendarEventType)}
                    className="w-full px-3 py-2 text-sm border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  >
                    {CALENDAR_EVENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#655b76] mb-1.5">
                  Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={LIMITS.ACTION_DESC_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional agenda, participants, or preparation details..."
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
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
