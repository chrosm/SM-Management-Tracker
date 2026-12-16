import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { AtSign, CalendarClock, Plus, Send, Tag, Trash2, X } from 'lucide-react';
import { formatShortDate } from '../lib/dateUtils';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ACTION_STATUSES,
  ActionItem,
  ActionStatus,
  DirectoryUser,
  LIMITS,
  TaskComment,
  UserRole,
} from '../types/meeting';
import { getInitials } from './MyProfileModal';

interface TaskDetailDrawerProps {
  task: ActionItem | null;
  directoryUsers: DirectoryUser[];
  currentActor: {
    uid: string;
    name: string;
    email: string;
    role: UserRole;
  };
  onClose: () => void;
  onChangeStatus: (task: ActionItem, nextStatus: ActionStatus) => Promise<void>;
  onUpdateTags: (task: ActionItem, taggedEmails: string[]) => Promise<void>;
  onUpdateFollowupDates: (task: ActionItem, followupDates: string[]) => Promise<void>;
  onPostComment: (task: ActionItem, body: string, mentionedEmails: string[]) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onOpenMeetingById: (meetingId: string) => void;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  task,
  directoryUsers,
  currentActor,
  onClose,
  onChangeStatus,
  onUpdateTags,
  onUpdateFollowupDates,
  onPostComment,
  onDeleteTask,
  onOpenMeetingById,
}) => {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [selectedMentionEmails, setSelectedMentionEmails] = useState<string[]>([]);
  const [posting, setPosting] = useState(false);

  const [newFollowupDate, setNewFollowupDate] = useState('');
  const [savingFollowup, setSavingFollowup] = useState(false);

  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [tagDropdownOpen, setTagDropdownOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!task) {
      setComments([]);
      return;
    }
    const q = query(
      collection(db, 'actionItems', task.id, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: TaskComment[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TaskComment, 'id'>),
        }));
        setComments(rows);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `actionItems/${task.id}/comments`);
      }
    );
    return unsub;
  }, [task?.id]);

  const userByEmail = useMemo(() => {
    const map = new Map<string, DirectoryUser>();
    for (const u of directoryUsers) {
      map.set(u.email.toLowerCase(), u);
    }
    return map;
  }, [directoryUsers]);

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return directoryUsers
      .filter(
        (u) =>
          u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [directoryUsers, mentionQuery]);

  if (!task) return null;

  const handleCommentChange = (val: string) => {
    setCommentBody(val);
    const cursor = textareaRef.current?.selectionStart ?? val.length;
    const beforeCursor = val.slice(0, cursor);
    const match = beforeCursor.match(/(?:^|\s)@([a-zA-Z0-9._-]*)$/);
    if (match) {
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const insertMention = (member: DirectoryUser) => {
    const cursor = textareaRef.current?.selectionStart ?? commentBody.length;
    const beforeCursor = commentBody.slice(0, cursor);
    const afterCursor = commentBody.slice(cursor);
    const replacedBefore = beforeCursor.replace(/@([a-zA-Z0-9._-]*)$/, `@${member.fullName} `);
    setCommentBody(replacedBefore + afterCursor);
    setMentionQuery(null);
    if (!selectedMentionEmails.includes(member.email.toLowerCase())) {
      setSelectedMentionEmails((prev) => [...prev, member.email.toLowerCase()]);
    }
    textareaRef.current?.focus();
  };

  const handleToggleTagUser = async (email: string) => {
    const norm = email.toLowerCase();
    const current = task.taggedEmails || [];
    const next = current.includes(norm)
      ? current.filter((e) => e !== norm)
      : [...current, norm];
    await onUpdateTags(task, next);
  };

  const handleAddFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFollowupDate.trim();
    if (!trimmed) return;
    setSavingFollowup(true);
    try {
      const next = [...(task.followupDates || []), trimmed];
      await onUpdateFollowupDates(task, next);
      setNewFollowupDate('');
    } finally {
      setSavingFollowup(false);
    }
  };

  const handleRemoveFollowup = async (idx: number) => {
    const next = (task.followupDates || []).filter((_, i) => i !== idx);
    await onUpdateFollowupDates(task, next);
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setPosting(true);
    try {
      const detected = new Set<string>(selectedMentionEmails);
      for (const u of directoryUsers) {
        if (commentBody.toLowerCase().includes(`@${u.fullName.toLowerCase()}`)) {
          detected.add(u.email.toLowerCase());
        }
      }
      await onPostComment(task, commentBody, Array.from(detected));
      setCommentBody('');
      setSelectedMentionEmails([]);
      setMentionQuery(null);
    } finally {
      setPosting(false);
    }
  };

  const formatCommentTime = (ts: TaskComment['createdAt']) => {
    if (!ts) return 'Just now';
    const d = ts.toDate();
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#271c3b]/40 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-drawer-title"
    >
      <div className="w-full max-w-xl bg-white h-full border-l border-[#e9e3f3] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#e9e3f3] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#655b76]">
              <span className="font-semibold text-[#5b2cd1]">{task.tier}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  task.priority === 'High'
                    ? 'text-[#b52762] font-bold'
                    : task.priority === 'Medium'
                      ? 'text-[#87481c] font-semibold'
                      : 'text-[#655b76]'
                }
              >
                {task.priority} Priority
              </span>
              {task.dueDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Due {formatShortDate(task.dueDate)}</span>
                </>
              )}
            </div>
            <h2 id="task-drawer-title" className="mt-1 text-lg font-extrabold text-[#271c3b]">
              {task.title}
            </h2>
            {task.meetingId && task.meetingTitle && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMeetingById(task.meetingId);
                }}
                className="mt-1 text-xs font-semibold text-[#6936dc] hover:underline cursor-pointer"
              >
                From meeting: {task.meetingTitle}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await onDeleteTask(task.id);
                onClose();
              }}
              aria-label="Delete task"
              className="p-2 text-[#655b76] hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close task drawer"
              className="p-2 text-[#655b76] hover:text-[#271c3b] bg-[#f6f1ff] hover:bg-[#e5d9fa] rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Stage, Tags & Follow-up History */}
        <div className="px-6 py-4 bg-[#faf7ff] border-b border-[#e9e3f3] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="task-stage-select" className="text-xs font-semibold text-[#655b76]">
                Stage:
              </label>
              <select
                id="task-stage-select"
                value={task.status}
                onChange={(e) => onChangeStatus(task, e.target.value as ActionStatus)}
                className="px-3 py-1.5 text-xs font-semibold text-[#271c3b] bg-white border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
              >
                {ACTION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setTagDropdownOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#5b2cd1] bg-[#f0eaff] hover:bg-[#e5d9fa] rounded-xl transition-colors cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Tag Users ({(task.taggedEmails || []).length})</span>
              </button>

              {tagDropdownOpen && (
                <div className="absolute right-0 mt-1.5 w-64 bg-white border border-[#e9e3f3] rounded-2xl shadow-xl z-20 p-2 max-h-56 overflow-y-auto">
                  <p className="px-2 py-1 text-[11px] font-semibold text-[#655b76]">
                    Notify &amp; tag teammates
                  </p>
                  {directoryUsers.map((u) => {
                    const checked = (task.taggedEmails || []).includes(u.email.toLowerCase());
                    return (
                      <label
                        key={u.id}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#faf7ff] text-xs cursor-pointer"
                      >
                        <span className="truncate text-[#271c3b]">{u.fullName}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleTagUser(u.email)}
                          className="rounded border-[#d9ceee] accent-[#6936dc]"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#655b76]">
            <span>
              Owner: <strong className="font-semibold text-[#271c3b]">{task.assignee}</strong>
            </span>
            {(task.taggedEmails || []).length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#655b76]">Tagged:</span>
                {task.taggedEmails.map((em) => {
                  const u = userByEmail.get(em.toLowerCase());
                  return (
                    <span
                      key={em}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#e5d9ff] text-[#452490] rounded-lg text-[11px] font-semibold"
                    >
                      @{u ? u.fullName : em.split('@')[0]}
                    </span>
                  );
                })}
              </>
            )}
          </div>

          {task.description && (
            <p className="text-xs text-[#54466b] leading-relaxed pt-2 border-t border-[#e9e3f3]">
              {task.description}
            </p>
          )}

          {/* Previous Follow-up Dates Log */}
          <div className="pt-2 border-t border-[#e9e3f3] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#655b76]">
                <CalendarClock className="w-3.5 h-3.5 text-[#6936dc]" />
                <span>Previous Follow-ups ({(task.followupDates || []).length})</span>
              </span>
            </div>

            {task.followupDates && task.followupDates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {task.followupDates.map((d, idx) => (
                  <span
                    key={`${d}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#dfd4f4] rounded-lg text-[11px] font-mono text-[#271c3b]"
                  >
                    <span>{d}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFollowup(idx)}
                      aria-label={`Remove follow-up ${d}`}
                      className="text-[#8a7ea1] hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <form onSubmit={handleAddFollowup} className="flex items-center gap-2">
              <input
                type="date"
                value={newFollowupDate}
                onChange={(e) => setNewFollowupDate(e.target.value)}
                aria-label="Add follow-up date"
                className="px-2.5 py-1.5 text-xs font-mono text-[#271c3b] bg-white border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0]"
              />
              <button
                type="submit"
                disabled={savingFollowup || !newFollowupDate}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#5b2cd1] bg-[#f0eaff] hover:bg-[#e5d9fa] disabled:opacity-45 rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>{savingFollowup ? 'Logging...' : 'Log Follow-up'}</span>
              </button>
            </form>
          </div>
        </div>

        {/* Threaded Activity & Comments */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <h3 className="text-xs font-bold text-[#655b76] uppercase tracking-wider">
            Activity &amp; Comments ({comments.length})
          </h3>

          {comments.length === 0 ? (
            <p className="text-xs text-[#655b76] py-6 text-center">
              No comments yet. Use @ to mention teammates and notify them immediately.
            </p>
          ) : (
            <div className="space-y-4">
              {comments.map((c) => {
                const authorDir = userByEmail.get(c.authorEmail.toLowerCase());
                const isStatus = c.type === 'status_change';
                return (
                  <div
                    key={c.id}
                    className={`flex items-start gap-3 ${
                      isStatus ? 'bg-[#faf7ff] border border-[#e9e3f3] rounded-2xl p-3' : ''
                    }`}
                  >
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-[11px] font-bold shrink-0"
                      style={{ backgroundColor: authorDir?.avatarColor || '#6936dc' }}
                    >
                      {getInitials(c.authorName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#271c3b]">{c.authorName}</span>
                        <span className="text-[11px] font-semibold text-[#6936dc]">
                          {c.authorRole}
                        </span>
                        <span aria-hidden="true" className="text-[#d4c8eb]">·</span>
                        <span className="text-[11px] text-[#7a6f8f] font-mono tabular-nums">
                          {formatCommentTime(c.createdAt)}
                        </span>
                      </div>
                      <p
                        className={`mt-1 text-xs leading-relaxed ${
                          isStatus ? 'text-[#655b76] italic' : 'text-[#271c3b]'
                        }`}
                      >
                        {c.body}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Comment Composer with @Mention Autocomplete */}
        <form onSubmit={handlePost} className="p-4 border-t border-[#e9e3f3] bg-white relative">
          {mentionQuery !== null && mentionCandidates.length > 0 && (
            <div className="absolute bottom-full left-4 right-4 mb-2 bg-white border border-[#e9e3f3] rounded-2xl shadow-xl overflow-hidden z-20">
              <div className="px-3 py-1.5 bg-[#faf7ff] border-b border-[#e9e3f3] text-[11px] font-semibold text-[#655b76] flex items-center gap-1.5">
                <AtSign className="w-3 h-3" />
                <span>Tag teammate</span>
              </div>
              {mentionCandidates.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => insertMention(u)}
                  className="w-full px-3 py-2 text-left hover:bg-[#faf7ff] flex items-center justify-between gap-2 text-xs cursor-pointer"
                >
                  <span className="font-semibold text-[#271c3b]">{u.fullName}</span>
                  <span className="text-[#655b76]">
                    {u.role} · {u.email}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <textarea
              ref={textareaRef}
              rows={2}
              maxLength={LIMITS.COMMENT_MAX}
              value={commentBody}
              onChange={(e) => handleCommentChange(e.target.value)}
              placeholder={`Comment as ${currentActor.name} (${currentActor.role}) — type @ to tag teammates...`}
              className="w-full px-3.5 py-2 text-sm text-[#271c3b] bg-white border border-[#d9ceee] rounded-xl focus:outline-2 focus:outline-[#8851e0] resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setCommentBody((prev) => (prev ? `${prev} @` : '@'));
                  setMentionQuery('');
                  textareaRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#5b2cd1] bg-[#f6f1ff] hover:bg-[#e5d9fa] rounded-lg transition-colors cursor-pointer"
              >
                <AtSign className="w-3.5 h-3.5" />
                <span>Mention</span>
              </button>

              <button
                type="submit"
                disabled={posting || !commentBody.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#6936dc] hover:bg-[#5728c4] disabled:opacity-40 rounded-xl shadow-[0_6px_16px_rgba(105,54,220,0.28)] transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{posting ? 'Posting...' : 'Post Comment'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
