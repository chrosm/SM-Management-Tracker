import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ActionItemInput } from '../lib/firestoreService';
import {
  ACTION_STATUSES,
  ActionItem,
  ActionStatus,
  LIMITS,
  Meeting,
  PRIORITY_LEVELS,
  PriorityLevel,
} from '../types/meeting';

interface ActionItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: ActionItemInput) => Promise<void>;
  meetings: Meeting[];
  initialItem?: ActionItem | null;
  defaultAssignee?: string;
}

export const ActionItemModal: React.FC<ActionItemModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  meetings,
  initialItem,
  defaultAssignee = '',
}) => {
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState(defaultAssignee);
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('Medium');
  const [status, setStatus] = useState<ActionStatus>('Open');
  const [meetingId, setMeetingId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialItem) {
      setTitle(initialItem.title);
      setAssignee(initialItem.assignee);
      setDueDate(initialItem.dueDate);
      setPriority(initialItem.priority);
      setStatus(initialItem.status);
      setMeetingId(initialItem.meetingId);
    } else {
      setTitle('');
      setAssignee(defaultAssignee);
      setDueDate('');
      setPriority('Medium');
      setStatus('Open');
      setMeetingId('');
    }
  }, [isOpen, initialItem, defaultAssignee]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !assignee.trim()) {
      setError('Task description and owner are required.');
      return;
    }

    const linkedMeeting = meetings.find((m) => m.id === meetingId);
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        meetingId: linkedMeeting ? linkedMeeting.id : '',
        meetingTitle: linkedMeeting ? linkedMeeting.title : '',
        title: title.trim().slice(0, LIMITS.ACTION_TITLE_MAX),
        assignee: assignee.trim().slice(0, LIMITS.ASSIGNEE_MAX),
        dueDate,
        priority,
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save action item.');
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
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="action-modal-title" className="font-display text-base font-semibold text-slate-900">
            {initialItem ? 'Edit Action Item' : 'New Action Item'}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="border border-red-200 bg-red-50 rounded-lg px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="action-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Action Description
            </label>
            <input
              id="action-title"
              type="text"
              required
              maxLength={LIMITS.ACTION_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Share updated SLA metrics with Northstar"
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="action-assignee" className="block text-xs font-medium text-slate-700 mb-1.5">
                Owner
              </label>
              <input
                id="action-assignee"
                type="text"
                required
                maxLength={LIMITS.ASSIGNEE_MAX}
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                placeholder="e.g. Marcus Chen"
                className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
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
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="action-priority" className="block text-xs font-medium text-slate-700 mb-1.5">
                Priority
              </label>
              <select
                id="action-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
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
                Status
              </label>
              <select
                id="action-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ActionStatus)}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              >
                {ACTION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="action-meeting" className="block text-xs font-medium text-slate-700 mb-1.5">
              Source Meeting (Optional)
            </label>
            <select
              id="action-meeting"
              value={meetingId}
              onChange={(e) => setMeetingId(e.target.value)}
              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            >
              <option value="">Standalone action item</option>
              {meetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.scheduledDate})
                </option>
              ))}
            </select>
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
              {saving ? 'Saving...' : initialItem ? 'Save Changes' : 'Add Action Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
