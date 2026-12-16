import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ActionItemInput } from '../lib/firestoreService';
import {
  ACTION_STATUSES,
  ActionItem,
  ActionStatus,
  DirectoryUser,
  LIMITS,
  Meeting,
  MEETING_TIERS,
  MeetingTier,
  PRIORITY_LEVELS,
  PriorityLevel,
} from '../types/meeting';

interface ActionItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: ActionItemInput) => Promise<void>;
  meetings: Meeting[];
  directoryUsers: DirectoryUser[];
  initialItem?: ActionItem | null;
  defaultAssignee?: string;
  defaultOwnerEmail?: string;
}

export const ActionItemModal: React.FC<ActionItemModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  meetings,
  directoryUsers,
  initialItem,
  defaultAssignee = '',
  defaultOwnerEmail = '',
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignee, setAssignee] = useState(defaultAssignee);
  const [ownerEmail, setOwnerEmail] = useState(defaultOwnerEmail);
  const [assignedEmails, setAssignedEmails] = useState<string[]>([]);
  const [isCollective, setIsCollective] = useState(true);
  const [tier, setTier] = useState<MeetingTier>('Leadership & Managers');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('Medium');
  const [status, setStatus] = useState<ActionStatus>('To Do / Not Started');
  const [meetingId, setMeetingId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialItem) {
      setTitle(initialItem.title);
      setDescription(initialItem.description || '');
      setAssignee(initialItem.assignee);
      setOwnerEmail(initialItem.ownerEmail || defaultOwnerEmail);
      setAssignedEmails(initialItem.assignedEmails || []);
      setIsCollective(Boolean(initialItem.isCollective));
      setTier(initialItem.tier || 'Leadership & Managers');
      setDueDate(initialItem.dueDate);
      setPriority(initialItem.priority);
      setStatus(initialItem.status);
      setMeetingId(initialItem.meetingId);
    } else {
      setTitle('');
      setDescription('');
      setAssignee(defaultAssignee);
      setOwnerEmail(defaultOwnerEmail);
      setAssignedEmails(defaultOwnerEmail ? [defaultOwnerEmail.toLowerCase()] : []);
      setIsCollective(true);
      setTier('Leadership & Managers');
      setDueDate('');
      setPriority('Medium');
      setStatus('To Do / Not Started');
      setMeetingId('');
    }
  }, [isOpen, initialItem, defaultAssignee, defaultOwnerEmail]);

  if (!isOpen) return null;

  const toggleEmail = (em: string) => {
    const norm = em.toLowerCase();
    setAssignedEmails((prev) =>
      prev.includes(norm) ? prev.filter((x) => x !== norm) : [...prev, norm]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !assignee.trim()) {
      setError('Task title and owner name are required.');
      return;
    }

    const linkedMeeting = meetings.find((m) => m.id === meetingId);
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        meetingId: linkedMeeting ? linkedMeeting.id : '',
        meetingTitle: linkedMeeting ? linkedMeeting.title : '',
        tier,
        title: title.trim().slice(0, LIMITS.ACTION_TITLE_MAX),
        description: description.trim().slice(0, LIMITS.ACTION_DESC_MAX),
        assignee: assignee.trim().slice(0, LIMITS.ASSIGNEE_MAX),
        ownerEmail: ownerEmail.trim().toLowerCase(),
        assignedEmails,
        taggedEmails: initialItem?.taggedEmails || [],
        isCollective,
        dueDate,
        priority,
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="action-modal-title" className="font-display text-base font-semibold text-slate-900">
            {initialItem ? 'Edit Task' : 'New Collective / Action Task'}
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
            <label htmlFor="action-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Task Title
            </label>
            <input
              id="action-title"
              type="text"
              required
              maxLength={LIMITS.ACTION_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Finalize Q1 cohort capacity sheet"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="action-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
              Details / Acceptance Criteria
            </label>
            <textarea
              id="action-desc"
              rows={2}
              maxLength={LIMITS.ACTION_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context for collaborators..."
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="action-assignee" className="block text-xs font-medium text-slate-700 mb-1.5">
                Primary Owner Name
              </label>
              <input
                id="action-assignee"
                type="text"
                required
                maxLength={LIMITS.ASSIGNEE_MAX}
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="action-owner-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Owner Email
              </label>
              <input
                id="action-owner-email"
                type="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="action-priority" className="block text-xs font-medium text-slate-700 mb-1.5">
                Priority
              </label>
              <select
                id="action-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="action-status" className="block text-xs font-medium text-slate-700 mb-1.5">
                Stage
              </label>
              <select
                id="action-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ActionStatus)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              >
                {ACTION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="action-due" className="block text-xs font-medium text-slate-700 mb-1.5">
                Due Date
              </label>
              <input
                id="action-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="action-tier" className="block text-xs font-medium text-slate-700 mb-1.5">
                Visibility Tier
              </label>
              <select
                id="action-tier"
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
              <label htmlFor="action-meeting" className="block text-xs font-medium text-slate-700 mb-1.5">
                Source Meeting (Optional)
              </label>
              <select
                id="action-meeting"
                value={meetingId}
                onChange={(e) => setMeetingId(e.target.value)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              >
                <option value="">Collective / Standalone task</option>
                {meetings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.scheduledDate})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {directoryUsers.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Assigned Collaborators ({assignedEmails.length})
              </label>
              <div className="border border-slate-200 rounded-lg p-2.5 max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-50/50">
                {directoryUsers.map((u) => {
                  const norm = u.email.toLowerCase();
                  return (
                    <label
                      key={u.id}
                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-white text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={assignedEmails.includes(norm)}
                        onChange={() => toggleEmail(norm)}
                        className="rounded border-slate-300"
                      />
                      <span className="truncate text-slate-800">{u.fullName}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isCollective}
              onChange={(e) => setIsCollective(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Shared / Collective Board responsibility</span>
          </label>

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
              {saving ? 'Saving...' : initialItem ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
