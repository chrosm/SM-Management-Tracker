import React, { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, FileText, X } from 'lucide-react';
import { buildGoogleCalendarUrl } from '../lib/calendarUtils';
import { getTodayISO } from '../lib/dateUtils';
import { MeetingInput } from '../lib/firestoreService';
import { deleteWordFile, isValidWordFilename, saveWordFile } from '../lib/wordStore';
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
  const [wordFile, setWordFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setWordFile(null);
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
    if (wordFile && (!isValidWordFilename(wordFile.name) || wordFile.size === 0)) {
      setError('Choose a non-empty .doc or .docx file.');
      return;
    }

    setSaving(true);
    setError(null);
    let uploadedKey: string | undefined;
    let uploadedName: string | undefined;
    try {
      if (wordFile) {
        const res = await saveWordFile(wordFile);
        uploadedKey = res.wordKey;
        uploadedName = res.wordName;
      }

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
        wordKey: uploadedKey ?? initialMeeting?.wordKey,
        wordName: uploadedName ?? initialMeeting?.wordName,
      });

      if (uploadedKey && initialMeeting?.wordKey) {
        await deleteWordFile(initialMeeting.wordKey);
      }
      onClose();
    } catch (err) {
      if (uploadedKey) await deleteWordFile(uploadedKey);
      setError(err instanceof Error ? err.message : 'Unable to save meeting.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#271c3b]/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meeting-modal-title"
    >
      <div className="cmd-card w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-center justify-between gap-4">
          <h2 id="meeting-modal-title" className="font-display text-base font-bold text-[#271c3b]">
            {initialMeeting ? 'Edit Meeting & Minutes' : 'Log New Meeting / Minutes'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-[#655b76] hover:text-[#271c3b] rounded-lg hover:bg-[#f6f1ff] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="border border-[#ffd9ec] bg-[#fff0f5] rounded-lg px-3.5 py-2.5 text-xs text-[#892154]">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="meeting-title" className="block text-xs font-semibold text-[#655b76] mb-1.5">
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
              className="w-full px-3.5 py-2 text-sm text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="meeting-tier" className="block text-xs font-semibold text-[#655b76] mb-1.5">
                Access Tier
              </label>
              <select
                id="meeting-tier"
                value={tier}
                onChange={(e) => setTier(e.target.value as MeetingTier)}
                className="w-full px-3 py-2 text-sm text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              >
                {MEETING_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="meeting-type" className="block text-xs font-semibold text-[#655b76] mb-1.5">
                Meeting Type
              </label>
              <select
                id="meeting-type"
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value as MeetingType)}
                className="w-full px-3 py-2 text-sm text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              >
                {MEETING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="meeting-status" className="block text-xs font-semibold text-[#655b76] mb-1.5">
                Status
              </label>
              <select
                id="meeting-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as MeetingStatus)}
                className="w-full px-3 py-2 text-sm text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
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
              <label htmlFor="meeting-date" className="block text-xs font-semibold text-[#655b76] mb-1.5">
                Date
              </label>
              <input
                id="meeting-date"
                type="date"
                required
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              />
            </div>
            <div>
              <label htmlFor="meeting-time" className="block text-xs font-semibold text-[#655b76] mb-1.5">
                Start Time
              </label>
              <input
                id="meeting-time"
                type="time"
                required
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              />
            </div>
            <div>
              <label htmlFor="meeting-duration" className="block text-xs font-semibold text-[#655b76] mb-1.5">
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
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="meeting-location" className="block text-xs font-semibold text-[#655b76] mb-1.5">
              Location or Call Link
            </label>
            <input
              id="meeting-location"
              type="text"
              maxLength={LIMITS.LOCATION_MAX}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Boardroom B or Google Meet"
              className="w-full px-3.5 py-2 text-sm text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
            />
          </div>

          {/* Assigned Users Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#655b76]">
              Assigned Users ({combinedAssignedEmails.length} selected)
            </label>
            {directoryUsers.length > 0 && (
              <div className="border border-[#e9e3f3] rounded-lg p-2.5 max-h-32 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-[#faf7ff]">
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
                        className="rounded border-[#c7bade] accent-[#6936dc]"
                      />
                      <span className="truncate font-semibold text-[#271c3b]">{u.fullName}</span>
                      <span className="text-[11px] text-[#655b76] shrink-0">{u.role}</span>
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
              className="w-full px-3.5 py-2 text-xs text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
            />
          </div>

          <div>
            <label htmlFor="meeting-agenda" className="block text-xs font-semibold text-[#655b76] mb-1.5">
              General Discussion Agenda
            </label>
            <textarea
              id="meeting-agenda"
              rows={3}
              maxLength={LIMITS.AGENDA_MAX}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="1. Review current metrics&#10;2. Align on Q1 milestones&#10;3. Assign follow-up owners"
              className="w-full px-3.5 py-2 text-sm text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0] resize-y"
            />
          </div>

          {/* Optional Word Minutes Attachment */}
          <div className="p-3.5 rounded-xl bg-[#f6f1ff] border border-[#e5d9fa] space-y-2">
            <label htmlFor="meeting-word-doc" className="flex items-center gap-1.5 text-xs font-semibold text-[#543688]">
              <FileText className="w-3.5 h-3.5" />
              <span>
                {initialMeeting?.wordName
                  ? `Replace Word Minutes (${initialMeeting.wordName})`
                  : 'Attach Word Minutes Document (.doc or .docx)'}
              </span>
            </label>
            <input
              id="meeting-word-doc"
              type="file"
              accept=".doc,.docx"
              onChange={(e) => setWordFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#655b76] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#6936dc] file:text-white hover:file:bg-[#5123ba] cursor-pointer"
            />
            <p className="text-[10px] text-[#655b76]">
              Stored locally in browser IndexedDB and included when you Export Backup.
            </p>
          </div>

          <div className="pt-3 border-t border-[#e9e3f3] flex flex-wrap items-center justify-between gap-3">
            <a
              href={googleCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#543688] bg-[#f0eaff] hover:bg-[#e5d9ff] border border-[#e5d9fa] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Schedule on Google Calendar</span>
            </a>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg hover:bg-[#f6f1ff] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] rounded-lg hover:bg-[#5123ba] disabled:opacity-60 transition-colors cursor-pointer"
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
