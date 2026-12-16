import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getTodayISO } from '../lib/dateUtils';
import { MeetingInput } from '../lib/firestoreService';
import {
  LIMITS,
  Meeting,
  MEETING_STATUSES,
  MEETING_TYPES,
  MeetingStatus,
  MeetingType,
} from '../types/meeting';

interface MeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: MeetingInput) => Promise<void>;
  initialMeeting?: Meeting | null;
  defaultDurationMins?: number;
}

export const MeetingModal: React.FC<MeetingModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialMeeting,
  defaultDurationMins = 30,
}) => {
  const [title, setTitle] = useState('');
  const [meetingType, setMeetingType] = useState<MeetingType>('Team Sync');
  const [status, setStatus] = useState<MeetingStatus>('Scheduled');
  const [scheduledDate, setScheduledDate] = useState(getTodayISO());
  const [scheduledTime, setScheduledTime] = useState('10:00');
  const [durationMins, setDurationMins] = useState(defaultDurationMins);
  const [location, setLocation] = useState('');
  const [attendeesText, setAttendeesText] = useState('');
  const [agenda, setAgenda] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialMeeting) {
      setTitle(initialMeeting.title);
      setMeetingType(initialMeeting.meetingType);
      setStatus(initialMeeting.status);
      setScheduledDate(initialMeeting.scheduledDate);
      setScheduledTime(initialMeeting.scheduledTime);
      setDurationMins(initialMeeting.durationMins);
      setLocation(initialMeeting.location);
      setAttendeesText(initialMeeting.attendees.join(', '));
      setAgenda(initialMeeting.agenda);
    } else {
      setTitle('');
      setMeetingType('Team Sync');
      setStatus('Scheduled');
      setScheduledDate(getTodayISO());
      setScheduledTime('10:00');
      setDurationMins(defaultDurationMins);
      setLocation('');
      setAttendeesText('');
      setAgenda('');
    }
  }, [isOpen, initialMeeting, defaultDurationMins]);

  if (!isOpen) return null;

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
      const attendees = attendeesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, LIMITS.ATTENDEES_MAX_COUNT);

      await onSubmit({
        title: trimmedTitle.slice(0, LIMITS.MEETING_TITLE_MAX),
        meetingType,
        status,
        scheduledDate,
        scheduledTime,
        durationMins: Math.min(LIMITS.DURATION_MAX, Math.max(LIMITS.DURATION_MIN, Number(durationMins) || 30)),
        actualDurationSecs: initialMeeting?.actualDurationSecs ?? 0,
        location: location.trim().slice(0, LIMITS.LOCATION_MAX),
        attendees,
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
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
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
              placeholder="e.g. Q1 Product Architecture Review"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="meeting-type" className="block text-xs font-medium text-slate-700 mb-1.5">
                Meeting Type
              </label>
              <select
                id="meeting-type"
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value as MeetingType)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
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
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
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
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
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
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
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
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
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
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label htmlFor="meeting-attendees" className="block text-xs font-medium text-slate-700 mb-1.5">
              Attendees (comma-separated, up to 20)
            </label>
            <input
              id="meeting-attendees"
              type="text"
              value={attendeesText}
              onChange={(e) => setAttendeesText(e.target.value)}
              placeholder="e.g. Elena Vance, Marcus Chen, Priya Patel"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label htmlFor="meeting-agenda" className="block text-xs font-medium text-slate-700 mb-1.5">
              Agenda Outline
            </label>
            <textarea
              id="meeting-agenda"
              rows={3}
              maxLength={LIMITS.AGENDA_MAX}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="1. Review current metrics&#10;2. Align on Q1 milestones&#10;3. Assign follow-up owners"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 resize-y"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-3">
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
        </form>
      </div>
    </div>
  );
};
