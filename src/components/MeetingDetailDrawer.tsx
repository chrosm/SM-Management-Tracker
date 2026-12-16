import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Lock,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { buildGoogleCalendarUrl } from '../lib/calendarUtils';
import {
  formatDurationMins,
  formatElapsedTimer,
  formatFullDate,
  formatShortDate,
  formatTime12h,
  getTodayISO,
} from '../lib/dateUtils';
import {
  ActionItemInput,
  DecisionInput,
  getConfidentialNotes,
  saveConfidentialNotes,
} from '../lib/firestoreService';
import { deleteWordFile, downloadWordAttachment, saveWordFile } from '../lib/wordStore';
import {
  ActionItem,
  ActionStatus,
  Decision,
  LIMITS,
  Meeting,
  MEETING_STATUSES,
  MeetingStatus,
  PRIORITY_LEVELS,
  PriorityLevel,
} from '../types/meeting';

interface MeetingDetailDrawerProps {
  meeting: Meeting | null;
  actionItems: ActionItem[];
  decisions: Decision[];
  userName: string;
  userEmail: string;
  canViewCTeamConfidential: boolean;
  onClose: () => void;
  onEditMeeting: (meeting: Meeting) => void;
  onDeleteMeeting: (
    meeting: Meeting,
    linkedDecisions: Decision[],
    linkedActions: ActionItem[]
  ) => Promise<void>;
  onSaveNotes: (meetingId: string, agenda: string, notes: string) => Promise<void>;
  onUpdateStatus: (
    meetingId: string,
    status: MeetingStatus,
    actualDurationSecs: number
  ) => Promise<void>;
  onAttachWordFile: (meetingId: string, wordKey: string, wordName: string) => Promise<void>;
  onCreateActionItem: (input: ActionItemInput) => Promise<void>;
  onToggleActionStatus: (itemId: string, nextStatus: ActionStatus, prevStatus: ActionStatus) => Promise<void>;
  onDeleteActionItem: (itemId: string) => Promise<void>;
  onCreateDecision: (input: DecisionInput) => Promise<void>;
  onDeleteDecision: (decisionId: string) => Promise<void>;
}

export const MeetingDetailDrawer: React.FC<MeetingDetailDrawerProps> = ({
  meeting,
  actionItems,
  decisions,
  userName,
  userEmail,
  canViewCTeamConfidential,
  onClose,
  onEditMeeting,
  onDeleteMeeting,
  onSaveNotes,
  onUpdateStatus,
  onAttachWordFile,
  onCreateActionItem,
  onToggleActionStatus,
  onDeleteActionItem,
  onCreateDecision,
  onDeleteDecision,
}) => {
  const [activeTab, setActiveTab] = useState<'notes' | 'actions' | 'decisions'>('notes');
  const [agendaDraft, setAgendaDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSavedNotice, setNotesSavedNotice] = useState(false);
  const [wordStatusMsg, setWordStatusMsg] = useState<string | null>(null);
  const wordInputRef = useRef<HTMLInputElement | null>(null);

  // Confidential C-Team notes (strictly isolated subcollection)
  const [confDraft, setConfDraft] = useState('');
  const [confLoadedValue, setConfLoadedValue] = useState('');
  const [confLoading, setConfLoading] = useState(false);
  const [savingConf, setSavingConf] = useState(false);
  const [confSavedNotice, setConfSavedNotice] = useState(false);

  // Live timer state
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSecs, setElapsedSecs] = useState(0);

  // Delete confirmation state
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Inline Action Item form
  const [newActionTitle, setNewActionTitle] = useState('');
  const [newActionAssignee, setNewActionAssignee] = useState(userName);
  const [newActionOwnerEmail, setNewActionOwnerEmail] = useState(userEmail);
  const [newActionDue, setNewActionDue] = useState('');
  const [newActionPriority, setNewActionPriority] = useState<PriorityLevel>('Medium');
  const [addingAction, setAddingAction] = useState(false);

  // Inline Decision form
  const [newDecisionSummary, setNewDecisionSummary] = useState('');
  const [newDecisionRationale, setNewDecisionRationale] = useState('');
  const [newDecisionBy, setNewDecisionBy] = useState(userName);
  const [newDecisionImpact, setNewDecisionImpact] = useState<PriorityLevel>('Medium');
  const [addingDecision, setAddingDecision] = useState(false);

  const linkedActions = useMemo(
    () => (meeting ? actionItems.filter((a) => a.meetingId === meeting.id) : []),
    [actionItems, meeting]
  );

  const linkedDecisions = useMemo(
    () => (meeting ? decisions.filter((d) => d.meetingId === meeting.id) : []),
    [decisions, meeting]
  );

  useEffect(() => {
    if (!meeting) return;
    setAgendaDraft(meeting.agenda);
    setNotesDraft(meeting.notes);
    setElapsedSecs(meeting.actualDurationSecs || 0);
    setTimerRunning(false);
    setConfirmDelete(false);
    setNotesSavedNotice(false);
    setConfSavedNotice(false);
    setWordStatusMsg(null);
    setNewActionAssignee(meeting.attendees[0] || userName);
    setNewActionOwnerEmail(meeting.assignedEmails?.[0] || userEmail);
    setNewDecisionBy(meeting.attendees[0] || userName);

    if (canViewCTeamConfidential) {
      setConfLoading(true);
      getConfidentialNotes(meeting.id)
        .then((res) => {
          const val = res?.confidentialNotes || '';
          setConfDraft(val);
          setConfLoadedValue(val);
        })
        .catch(() => {
          setConfDraft('');
          setConfLoadedValue('');
        })
        .finally(() => setConfLoading(false));
    } else {
      setConfDraft('');
      setConfLoadedValue('');
    }
  }, [meeting?.id, canViewCTeamConfidential]);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setElapsedSecs((prev) => Math.min(LIMITS.ACTUAL_SECS_MAX, prev + 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  if (!meeting) return null;

  const isLocked = meeting.status === 'Cancelled';
  const notesDirty = agendaDraft !== meeting.agenda || notesDraft !== meeting.notes;
  const confDirty = confDraft !== confLoadedValue;

  const calendarUrl = buildGoogleCalendarUrl({
    title: meeting.title,
    scheduledDate: meeting.scheduledDate,
    scheduledTime: meeting.scheduledTime,
    durationMins: meeting.durationMins,
    location: meeting.location,
    agenda: agendaDraft,
    notes: notesDraft,
    assignedEmails: meeting.assignedEmails || [],
    tier: meeting.tier,
  });

  const handleSaveNotes = async () => {
    if (isLocked) return;
    setSavingNotes(true);
    try {
      await onSaveNotes(meeting.id, agendaDraft, notesDraft);
      setNotesSavedNotice(true);
      window.setTimeout(() => setNotesSavedNotice(false), 2000);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleSaveConfidential = async () => {
    if (isLocked || !canViewCTeamConfidential) return;
    setSavingConf(true);
    try {
      await saveConfidentialNotes(meeting.id, confDraft, userEmail);
      setConfLoadedValue(confDraft);
      setConfSavedNotice(true);
      window.setTimeout(() => setConfSavedNotice(false), 2000);
    } finally {
      setSavingConf(false);
    }
  };

  const handleStartSession = async () => {
    if (isLocked) return;
    setTimerRunning(true);
    if (meeting.status === 'Scheduled') {
      await onUpdateStatus(meeting.id, 'In Progress', elapsedSecs);
    }
  };

  const handlePauseSession = async () => {
    setTimerRunning(false);
    if (!isLocked) {
      await onUpdateStatus(meeting.id, meeting.status, elapsedSecs);
    }
  };

  const handleCompleteSession = async () => {
    setTimerRunning(false);
    if (!isLocked) {
      await onUpdateStatus(meeting.id, 'Completed', elapsedSecs);
    }
  };

  const handleStatusChange = async (nextStatus: MeetingStatus) => {
    if (isLocked) return;
    if (nextStatus === 'Completed' || nextStatus === 'Cancelled') {
      setTimerRunning(false);
    }
    await onUpdateStatus(meeting.id, nextStatus, elapsedSecs);
  };

  const handleUploadWord = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setWordStatusMsg(null);
    try {
      const { wordKey, wordName } = await saveWordFile(file);
      await onAttachWordFile(meeting.id, wordKey, wordName);
      if (meeting.wordKey) {
        await deleteWordFile(meeting.wordKey);
      }
      setWordStatusMsg(`Attached "${wordName}".`);
    } catch (err) {
      setWordStatusMsg(err instanceof Error ? err.message : 'Unable to attach Word file.');
    }
  };

  const handleDownloadWord = async () => {
    if (!meeting.wordKey || !meeting.wordName) return;
    try {
      await downloadWordAttachment(meeting.wordKey, meeting.wordName);
    } catch (err) {
      setWordStatusMsg(
        err instanceof Error
          ? err.message
          : 'File unavailable in this browser. Upload it again or restore a backup.'
      );
    }
  };

  const handleExportMinutes = () => {
    const lines: string[] = [
      `# ${meeting.title}`,
      '',
      `- Tier: ${meeting.tier || 'Leadership & Managers'}`,
      `- Date: ${formatFullDate(meeting.scheduledDate)} at ${formatTime12h(meeting.scheduledTime)}`,
      `- Type: ${meeting.meetingType}`,
      `- Status: ${meeting.status}`,
      `- Planned Duration: ${formatDurationMins(meeting.durationMins)}`,
      `- Tracked Duration: ${formatElapsedTimer(elapsedSecs)}`,
      meeting.location ? `- Location: ${meeting.location}` : '',
      meeting.assignedEmails?.length ? `- Assigned Users: ${meeting.assignedEmails.join(', ')}` : '',
      '',
      '## General Agenda',
      agendaDraft || '_No agenda recorded._',
      '',
      '## General Discussion Notes',
      notesDraft || '_No notes recorded._',
      '',
      '## Decisions Logged',
      ...(linkedDecisions.length
        ? linkedDecisions.map(
            (d) =>
              `- **${d.summary}** (${d.impact} impact · Decided by ${d.decidedBy} on ${d.decidedDate})${
                d.rationale ? `\n  Rationale: ${d.rationale}` : ''
              }`
          )
        : ['_No decisions logged._']),
      '',
      '## Action Items',
      ...(linkedActions.length
        ? linkedActions.map(
            (a) =>
              `- [${a.status === 'Completed' ? 'x' : ' '}] ${a.title} — Owner: ${a.assignee}${
                a.dueDate ? ` (Due ${a.dueDate})` : ''
              } [${a.priority} · ${a.status}]`
          )
        : ['_No action items assigned._']),
    ].filter((line) => line !== undefined);

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug =
      meeting.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meeting';
    a.download = `${meeting.scheduledDate}-${slug}-minutes.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleAddAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActionTitle.trim() || !newActionAssignee.trim()) return;
    setAddingAction(true);
    try {
      await onCreateActionItem({
        meetingId: meeting.id,
        meetingTitle: meeting.title,
        tier: meeting.tier || 'Leadership & Managers',
        title: newActionTitle.trim(),
        description: '',
        assignee: newActionAssignee.trim(),
        ownerEmail: newActionOwnerEmail.trim().toLowerCase() || userEmail,
        assignedEmails: meeting.assignedEmails || [userEmail],
        taggedEmails: [],
        isCollective: (meeting.assignedEmails || []).length > 1,
        dueDate: newActionDue,
        priority: newActionPriority,
        status: 'To Do / Not Started',
      });
      setNewActionTitle('');
      setNewActionDue('');
    } finally {
      setAddingAction(false);
    }
  };

  const handleAddDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDecisionSummary.trim() || !newDecisionBy.trim()) return;
    setAddingDecision(true);
    try {
      await onCreateDecision({
        meetingId: meeting.id,
        meetingTitle: meeting.title,
        assignedEmails: meeting.assignedEmails || [userEmail],
        summary: newDecisionSummary.trim(),
        rationale: newDecisionRationale.trim(),
        decidedBy: newDecisionBy.trim(),
        decidedDate: getTodayISO(),
        impact: newDecisionImpact,
      });
      setNewDecisionSummary('');
      setNewDecisionRationale('');
    } finally {
      setAddingDecision(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteMeeting(meeting, linkedDecisions, linkedActions);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[#271c3b]/45 backdrop-blur-[1px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-meeting-title"
    >
      <div className="w-full max-w-2xl bg-white h-full border-l border-[#e9e3f3] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Drawer Bar */}
        <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#655b76]">
              <span className="font-semibold text-[#6031c2]">
                {meeting.tier || 'Leadership & Managers'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{meeting.meetingType}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatFullDate(meeting.scheduledDate)} · {formatTime12h(meeting.scheduledTime)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatDurationMins(meeting.durationMins)}</span>
            </div>
            <h2
              id="drawer-meeting-title"
              className="mt-1 font-display text-xl font-bold text-[#271c3b] tracking-tight [text-wrap:balance]"
            >
              {meeting.title}
            </h2>
            {(meeting.location || (meeting.assignedEmails || []).length > 0) && (
              <p className="mt-1.5 text-xs text-[#655b76] leading-relaxed">
                {meeting.location ? meeting.location : ''}
                {meeting.location && (meeting.assignedEmails || []).length > 0 ? ' · ' : ''}
                {(meeting.assignedEmails || []).length > 0
                  ? `Assigned: ${meeting.assignedEmails.join(', ')}`
                  : ''}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace"
            className="p-2 text-[#655b76] hover:text-[#271c3b] hover:bg-[#f6f1ff] rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Session Controls & Timer Strip */}
        <div className="px-6 py-3 bg-[#faf7ff] border-b border-[#e9e3f3] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Meeting status"
              value={meeting.status}
              disabled={isLocked}
              onChange={(e) => handleStatusChange(e.target.value as MeetingStatus)}
              className="px-3 py-1.5 text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0] disabled:opacity-60"
            >
              {MEETING_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2 pl-3 border-l border-[#e9e3f3]">
              <span className="font-mono tabular-nums text-sm font-semibold text-[#271c3b]">
                {formatElapsedTimer(elapsedSecs)}
              </span>
              {!isLocked && (
                <>
                  {!timerRunning ? (
                    <button
                      type="button"
                      onClick={handleStartSession}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#543688] bg-[#f0eaff] hover:bg-[#e5d9ff] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{elapsedSecs > 0 ? 'Resume' : 'Start Timer'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handlePauseSession}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#83380c] bg-[#ffdfca] hover:opacity-90 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  )}
                  {meeting.status !== 'Completed' && (
                    <button
                      type="button"
                      onClick={handleCompleteSession}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#065c48] bg-[#c5f6e7] hover:opacity-90 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      <span>Complete</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={calendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#543688] bg-[#f0eaff] border border-[#e5d9fa] rounded-lg hover:bg-[#e5d9ff] transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Schedule on Google Calendar</span>
            </a>

            {!isLocked && (
              <button
                type="button"
                onClick={() => onEditMeeting(meeting)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg hover:bg-[#f6f1ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportMinutes}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg hover:bg-[#f6f1ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete meeting"
                className="p-1.5 text-[#655b76] hover:text-[#892154] hover:bg-[#ffd9ec]/40 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-[#892154] hover:opacity-90 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1 text-xs text-[#655b76] hover:text-[#271c3b] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {isLocked && (
          <div className="px-6 py-2.5 bg-[#fff0f5] border-b border-[#ffd9ec] text-xs text-[#892154]">
            This meeting was cancelled and is read-only.
          </div>
        )}

        {/* Section Segmented Tabs */}
        <div className="px-6 pt-4 border-b border-[#e9e3f3] flex items-center gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className={`pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'notes'
                ? 'border-[#6936dc] text-[#271c3b]'
                : 'border-transparent text-[#655b76] hover:text-[#271c3b]'
            }`}
          >
            Agenda &amp; Notes
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('actions')}
            className={`pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'actions'
                ? 'border-[#6936dc] text-[#271c3b]'
                : 'border-transparent text-[#655b76] hover:text-[#271c3b]'
            }`}
          >
            Action Items (<span className="font-mono tabular-nums">{linkedActions.length}</span>)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('decisions')}
            className={`pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'decisions'
                ? 'border-[#6936dc] text-[#271c3b]'
                : 'border-transparent text-[#655b76] hover:text-[#271c3b]'
            }`}
          >
            Decisions (<span className="font-mono tabular-nums">{linkedDecisions.length}</span>)
          </button>
        </div>

        {/* Workspace Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'notes' && (
            <div className="space-y-6">
              {/* Word Document Attachment Bar */}
              <div className="p-4 rounded-xl bg-[#f6f1ff] border border-[#e5d9fa] flex flex-wrap items-center justify-between gap-3">
                <input
                  ref={wordInputRef}
                  type="file"
                  accept=".doc,.docx"
                  onChange={handleUploadWord}
                  className="hidden"
                />
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-[#6936dc] text-white grid place-items-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#271c3b] truncate">
                      {meeting.wordName || 'No Word minutes attached'}
                    </p>
                    <p className="text-[11px] text-[#655b76]">
                      {wordStatusMsg || 'Attach a .doc or .docx minutes file (kept locally in browser storage)'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {meeting.wordKey && meeting.wordName && (
                    <button
                      type="button"
                      onClick={handleDownloadWord}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#543688] bg-white border border-[#e5d9fa] hover:bg-[#e5d9ff] rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  )}
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() => wordInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{meeting.wordKey ? 'Replace Word File' : 'Upload Word File'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="drawer-agenda" className="text-xs font-semibold text-[#655b76]">
                    General Discussion Agenda (shared on Google Calendar)
                  </label>
                  <span className="text-xs font-mono tabular-nums text-[#655b76]">
                    {agendaDraft.length}/{LIMITS.AGENDA_MAX}
                  </span>
                </div>
                <textarea
                  id="drawer-agenda"
                  rows={4}
                  disabled={isLocked}
                  maxLength={LIMITS.AGENDA_MAX}
                  value={agendaDraft}
                  onChange={(e) => setAgendaDraft(e.target.value)}
                  placeholder="Outline discussion topics and time allocations..."
                  className="w-full px-3.5 py-2.5 text-sm text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0] disabled:bg-[#faf7ff] resize-y"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="drawer-notes" className="text-xs font-semibold text-[#655b76]">
                    General Summary &amp; Minutes
                  </label>
                  <span className="text-xs font-mono tabular-nums text-[#655b76]">
                    {notesDraft.length}/{LIMITS.NOTES_MAX}
                  </span>
                </div>
                <textarea
                  id="drawer-notes"
                  rows={6}
                  disabled={isLocked}
                  maxLength={LIMITS.NOTES_MAX}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Record key takeaways, open questions, and context..."
                  className="w-full px-3.5 py-2.5 text-sm text-[#271c3b] leading-relaxed bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0] disabled:bg-[#faf7ff] resize-y"
                />
              </div>

              {!isLocked && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-[#655b76]">
                    {notesSavedNotice
                      ? 'General minutes saved.'
                      : notesDirty
                        ? 'Unsaved edits in general agenda or notes.'
                        : 'General minutes synced.'}
                  </span>
                  <button
                    type="button"
                    disabled={!notesDirty || savingNotes}
                    onClick={handleSaveNotes}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                  >
                    {savingNotes ? 'Saving...' : 'Save General Minutes'}
                  </button>
                </div>
              )}

              {/* Isolated C-Team Confidential Notes Section */}
              <div className="pt-5 border-t border-[#e9e3f3]">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#271c3b]">
                    <Lock className="w-3.5 h-3.5 text-[#6031c2]" />
                    <span>C-Team Confidential Notes (Never included in Calendar invites)</span>
                  </div>
                </div>

                {!canViewCTeamConfidential ? (
                  <div className="border border-[#e9e3f3] bg-[#faf7ff] rounded-lg p-4 text-xs text-[#655b76]">
                    Access restricted. Only Admin or users granted C-Team Confidential visibility can view or edit confidential notes.
                  </div>
                ) : confLoading ? (
                  <div className="h-24 bg-[#f6f1ff] rounded-lg animate-pulse" />
                ) : (
                  <div className="space-y-3">
                    <textarea
                      rows={4}
                      disabled={isLocked}
                      maxLength={LIMITS.NOTES_MAX}
                      value={confDraft}
                      onChange={(e) => setConfDraft(e.target.value)}
                      placeholder="Confidential executive discussion, compensation, or strategic notes..."
                      className="w-full px-3.5 py-2.5 text-sm text-[#271c3b] bg-[#ffdfca]/25 border border-[#ffdfca] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#83380c] disabled:bg-[#faf7ff] resize-y"
                    />
                    {!isLocked && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-[#655b76]">
                          {confSavedNotice
                            ? 'Confidential notes saved.'
                            : confDirty
                              ? 'Unsaved confidential edits.'
                              : 'Confidential vault synced.'}
                        </span>
                        <button
                          type="button"
                          disabled={!confDirty || savingConf}
                          onClick={handleSaveConfidential}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                        >
                          {savingConf ? 'Saving...' : 'Save Confidential Notes'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'actions' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddAction}
                className="border border-[#e9e3f3] rounded-xl p-4 bg-[#faf7ff] space-y-3"
              >
                <p className="text-xs font-semibold text-[#271c3b]">Assign Follow-up Action Item</p>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.ACTION_TITLE_MAX}
                  value={newActionTitle}
                  onChange={(e) => setNewActionTitle(e.target.value)}
                  placeholder="What needs to be done?"
                  className="w-full px-3 py-2 text-sm text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.ASSIGNEE_MAX}
                    value={newActionAssignee}
                    onChange={(e) => setNewActionAssignee(e.target.value)}
                    placeholder="Owner Name"
                    className="px-3 py-1.5 text-xs text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                  <input
                    type="email"
                    value={newActionOwnerEmail}
                    onChange={(e) => setNewActionOwnerEmail(e.target.value)}
                    placeholder="Owner Email"
                    className="px-3 py-1.5 text-xs text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                  <input
                    type="date"
                    value={newActionDue}
                    onChange={(e) => setNewActionDue(e.target.value)}
                    className="px-3 py-1.5 text-xs font-mono tabular-nums text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                  <select
                    value={newActionPriority}
                    onChange={(e) => setNewActionPriority(e.target.value as PriorityLevel)}
                    className="px-3 py-1.5 text-xs text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  >
                    {PRIORITY_LEVELS.map((p) => (
                      <option key={p} value={p}>
                        {p} Priority
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingAction}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{addingAction ? 'Adding...' : 'Add Action Item'}</span>
                  </button>
                </div>
              </form>

              {linkedActions.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#655b76]">
                  No action items assigned from this meeting yet.
                </div>
              ) : (
                <div className="divide-y divide-[#f0ebf8] border border-[#e9e3f3] rounded-xl bg-white">
                  {linkedActions.map((item) => {
                    const isDone = item.status === 'Completed';
                    return (
                      <div key={item.id} className="p-4 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              onToggleActionStatus(
                                item.id,
                                isDone ? 'To Do / Not Started' : 'Completed',
                                item.status
                              )
                            }
                            aria-label={isDone ? 'Mark To Do' : 'Mark Completed'}
                            className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              isDone
                                ? 'bg-[#065c48] border-[#065c48] text-white'
                                : 'bg-white border-[#c7bade] hover:border-[#6936dc]'
                            }`}
                          >
                            {isDone && <Check className="w-3.5 h-3.5" />}
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium ${
                                isDone ? 'line-through text-[#655b76]' : 'text-[#271c3b]'
                              }`}
                            >
                              {item.title}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#655b76]">
                              <span>{item.assignee}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.status}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {item.dueDate ? `Due ${formatShortDate(item.dueDate)}` : 'No due date'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteActionItem(item.id)}
                          aria-label="Delete action item"
                          className="p-1.5 text-[#655b76] hover:text-[#892154] rounded-md transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'decisions' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddDecision}
                className="border border-[#e9e3f3] rounded-xl p-4 bg-[#faf7ff] space-y-3"
              >
                <p className="text-xs font-semibold text-[#271c3b]">Record a Decision</p>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.DECISION_SUMMARY_MAX}
                  value={newDecisionSummary}
                  onChange={(e) => setNewDecisionSummary(e.target.value)}
                  placeholder="What was decided?"
                  className="w-full px-3 py-2 text-sm text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                />
                <textarea
                  rows={2}
                  maxLength={LIMITS.DECISION_RATIONALE_MAX}
                  value={newDecisionRationale}
                  onChange={(e) => setNewDecisionRationale(e.target.value)}
                  placeholder="Rationale or trade-offs considered (optional)"
                  className="w-full px-3 py-2 text-xs text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0] resize-y"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.ASSIGNEE_MAX}
                    value={newDecisionBy}
                    onChange={(e) => setNewDecisionBy(e.target.value)}
                    placeholder="Decided by"
                    className="px-3 py-1.5 text-xs text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  />
                  <select
                    value={newDecisionImpact}
                    onChange={(e) => setNewDecisionImpact(e.target.value as PriorityLevel)}
                    className="px-3 py-1.5 text-xs text-[#271c3b] bg-white border border-[#e9e3f3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8851e0]"
                  >
                    {PRIORITY_LEVELS.map((p) => (
                      <option key={p} value={p}>
                        {p} Impact
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingDecision}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5123ba] rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{addingDecision ? 'Recording...' : 'Log Decision'}</span>
                  </button>
                </div>
              </form>

              {linkedDecisions.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#655b76]">
                  No formal decisions recorded in this meeting yet.
                </div>
              ) : (
                <div className="divide-y divide-[#f0ebf8] border border-[#e9e3f3] rounded-xl bg-white">
                  {linkedDecisions.map((dec) => (
                    <div key={dec.id} className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-medium text-[#271c3b]">
                          <CheckCircle2 className="w-4 h-4 text-[#065c48] shrink-0" />
                          <span>{dec.summary}</span>
                        </div>
                        {dec.rationale && (
                          <p className="mt-1.5 text-xs text-[#655b76] leading-relaxed pl-6">
                            {dec.rationale}
                          </p>
                        )}
                        <div className="mt-1.5 pl-6 flex flex-wrap items-center gap-2 text-xs text-[#655b76]">
                          <span>Decided by {dec.decidedBy}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatShortDate(dec.decidedDate)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{dec.impact} Impact</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteDecision(dec.id)}
                        aria-label="Delete decision"
                        className="p-1.5 text-[#655b76] hover:text-[#892154] rounded-md transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
