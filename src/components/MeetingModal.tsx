import React, { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, X } from 'lucide-react';
import { buildGoogleCalendarUrl } from '../lib/calendarUtils';
import { getTodayISO } from '../lib/dateUtils';
import { MeetingInput } from '../lib/firestoreService';
import {
  DirectoryUser,
  LIMITS,
  Meeting,
  MEETING_STATUSES,
  MEETING_TIERS,
  MEETING_TYPES,
  MeetingStatus,
  MeetingTier,
  MeetingType,
} from '../types/meeting';

interface MeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: MeetingInput) => Promise<void>;
  initialMeeting?: Meeting | null;
  defaultDurationMins?: number;
  directoryUsers: DirectoryUser[];
  currentUserEmail: string;
}

export const MeetingModal: React.FC<MeetingModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialMeeting,
  defaultDurationMins = 30,
  directoryUsers,
  currentUserEmail,
}) => {
  const [title, setTitle] = useState('');
  const [meetingType, setMeetingType] = useState<MeetingType>('Team Sync');
  const [tier, setTier] = useState<MeetingTier>('Leadership & Managers');
  const [status, setStatus] = useState<MeetingStatus>('Scheduled');
  const [scheduledDate, setScheduledDate] = useState(getTodayISO());
  const [scheduledTime, setScheduledTime] = useState('10:00');
  const [durationMins, setDurationMins] = useState(defaultDurationMins);
  const [location, setLocation] = useState('');
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [extraEmailsText, setExtraEmailsText] = useState('');
  const [agenda, setAgenda] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialMeeting) {
      setTitle(initialMeeting.title);
      setMeetingType(initialMeeting.meetingType);
      setTier(initialMeeting.tier || 'Leadership & Managers');
      setStatus(initialMeeting.status);
      setScheduledDate(initialMeeting.scheduledDate);
      setScheduledTime(initialMeeting.scheduledTime);
      setDurationMins(initialMeeting.durationMins);
      setLocation(initialMeeting.location);
      const knownSet = new Set(directoryUsers.map((u) => u.email.toLowerCase()));
      const inDir = (initialMeeting.assignedEmails || []).filter((e) =>
        knownSet.has(e.toLowerCase())
      );
      const extras = (initialMeeting.assignedEmails || []).filter(
        (e) => !knownSet.has(e.toLowerCase())
      );
      setSelectedEmails(inDir);
      setExtraEmailsText(extras.join(', '));
      setAgenda(initialMeeting.agenda);
    } else {
      setTitle('');
      setMeetingType('Team Sync');
      setTier('Leadership & Managers');
      setStatus('Scheduled');
      setScheduledDate(getTodayISO());
      setScheduledTime('10:00');
      setDurationMins(defaultDurationMins);
      setLocation('');
      setSelectedEmails(currentUserEmail ? [currentUserEmail.toLowerCase()] : []);
      setExtraEmailsText('');
      setAgenda('');
    }
  }, [isOpen, initialMeeting, defaultDurationMins, directoryUsers, currentUserEmail]);

  const combinedAssignedEmails = useMemo(() => {
    const extras = extraEmailsText
      .split(/[,;\n]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => LIMITS.EMAIL_PATTERN.test(s));
    return Array.from(new Set([...selectedEmails, ...extras])).slice(
      0,
      LIMITS.ASSIGNED_EMAILS_MAX
    );
  }, [selectedEmails, extraEmailsText]);

  const googleCalendarUrl = useMemo(
    () =>
      buildGoogleCalendarUrl({
        title: title.trim() || 'StudyMEDIC Meeting',
        scheduledDate,
        scheduledTime,
        durationMins,
        location,
        agenda,
        assignedEmails: combinedAssignedEmails,
        tier,
      }),
    [title, scheduledDate, scheduledTime, durationMins, location, agenda, combinedAssignedEmails, tier]
  );

  if (!isOpen) return null;

  const toggleUserEmail = (email: string) => {
    const norm = email.toLowerCase();
    setSelectedEmails((prev) =>
      prev.includes(norm) ? prev.filter((e) => e !== norm) : [...prev, norm]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a meeting title.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const dirMap = new Map(directoryUsers.map((u) => [u.email.toLowerCase(), u.fullName]));
      const attendees = combinedAssignedEmails
        .map((em) => dirMap.get(em) || em.split('@')[0])
        .slice(0, LIMITS.ATTENDEES_MAX_COUNT);

      await onSubmit({
        title: trimmedTitle.slice(0, LIMITS.MEETING_TITLE_MAX),
        meetingType,
        tier,
        status,
        scheduledDate,
        scheduledTime,
        durationMins: Math.min(
          LIMITS.DURATION_MAX,
          Math.max(LIMITS.DURATION_MIN, Number(durationMins) || 30)
        ),
        actualDurationSecs: initialMeeting?.actualDurationSecs ?? 0,
        location: location.trim().slice(0, LIMITS.LOCATION_MAX),
        attendees,
        assignedEmails: combinedAssignedEmails,
        agenda: agenda.slice(0, LIMITS.AGENDA_MAX),
        notes: initialMeeting?.notes ?? '',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save meeting.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meeting-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="meeting-modal-title" className="font-display text-base font-semibold text-slate-900">
            {initialMeeting ? 'Edit Meeting Details' : 'Log New Meeting'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="border border-red-200 bg-red-50 rounded-lg px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="meeting-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Meeting Title
            </label>
            <input
              id="meeting-title"
              type="text"
              required
              maxLength={LIMITS.MEETING_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Q1 Executive Curriculum Alignment"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="meeting-tier" className="block text-xs font-medium text-slate-700 mb-1.5">
                Access Tier
              </label>
              <select
                id="meeting-tier"
                value={tier}
                onChange={(e) => setTier(e.target.value as MeetingTier)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              >
                {MEETING_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="meeting-type" className="block text-xs font-medium text-slate-700 mb-1.5">
                Meeting Type
              </label>
              <select
                id="meeting-type"
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value as MeetingType)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              >
                {MEETING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="meeting-status" className="block text-xs font-medium text-slate-700 mb-1.5">
                Status
              </label>
              <select
                id="meeting-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as MeetingStatus)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              >
                {MEETING_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="meeting-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                Date
              </label>
              <input
                id="meeting-date"
                type="date"
                required
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="meeting-time" className="block text-xs font-medium text-slate-700 mb-1.5">
                Start Time
              </label>
              <input
                id="meeting-time"
                type="time"
                required
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="meeting-duration" className="block text-xs font-medium text-slate-700 mb-1.5">
                Duration (mins)
              </label>
              <input
                id="meeting-duration"
                type="number"
                min={LIMITS.DURATION_MIN}
                max={LIMITS.DURATION_MAX}
                required
                value={durationMins}
                onChange={(e) => setDurationMins(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="meeting-location" className="block text-xs font-medium text-slate-700 mb-1.5">
              Location or Call Link
            </label>
            <input
              id="meeting-location"
              type="text"
              maxLength={LIMITS.LOCATION_MAX}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Boardroom B or Google Meet"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          {/* Assigned Users Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Assigned Users ({combinedAssignedEmails.length} selected)
            </label>
            {directoryUsers.length > 0 && (
              <div className="border border-slate-200 rounded-lg p-2.5 max-h-32 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-50/50">
                {directoryUsers.map((u) => {
                  const norm = u.email.toLowerCase();
                  const checked = selectedEmails.includes(norm);
                  return (
                    <label
                      key={u.id}
                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-white text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleUserEmail(norm)}
                        className="rounded border-slate-300"
                      />
                      <span className="truncate font-medium text-slate-800">{u.fullName}</span>
                      <span className="text-[11px] text-slate-400 shrink-0">{u.role}</span>
                    </label>
                  );
                })}
              </div>
            )}
            <input
              type="text"
              value={extraEmailsText}
              onChange={(e) => setExtraEmailsText(e.target.value)}
              placeholder="Additional assigned emails (comma-separated)..."
              className="w-full px-3.5 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="meeting-agenda" className="block text-xs font-medium text-slate-700 mb-1.5">
              General Discussion Agenda
            </label>
            <textarea
              id="meeting-agenda"
              rows={3}
              maxLength={LIMITS.AGENDA_MAX}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="1. Review current metrics&#10;2. Align on Q1 milestones&#10;3. Assign follow-up owners"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 resize-y"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <a
              href={googleCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Schedule on Google Calendar</span>
            </a>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : initialMeeting ? 'Save Changes' : 'Create Meeting'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
