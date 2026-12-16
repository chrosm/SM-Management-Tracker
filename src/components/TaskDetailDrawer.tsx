import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { AtSign, Send, Tag, Trash2, X } from 'lucide-react';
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
  onPostComment,
  onDeleteTask,
  onOpenMeetingById,
}) => {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [selectedMentionEmails, setSelectedMentionEmails] = useState<string[]>([]);
  const [posting, setPosting] = useState(false);

  // @mention autocomplete state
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

  // Candidates for @mention (prioritize assigned users, then directory users)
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

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setPosting(true);
    try {
      // Also detect any @FullName typed manually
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
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-drawer-title"
    >
      <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{task.tier}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  task.priority === 'High'
                    ? 'text-red-600 font-medium'
                    : task.priority === 'Medium'
                      ? 'text-amber-700 font-medium'
                      : 'text-slate-500'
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
            <h2 id="task-drawer-title" className="mt-1 font-display text-lg font-bold text-slate-900">
              {task.title}
            </h2>
            {task.meetingId && task.meetingTitle && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMeetingById(task.meetingId);
                }}
                className="mt-1 text-xs text-blue-700 hover:underline cursor-pointer"
              >
                From meeting: {task.meetingTitle}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await onDeleteTask(task.id);
                onClose();
              }}
              aria-label="Delete task"
              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close task drawer"
              className="p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Stage & Multi-Select Tag Bar */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="task-stage-select" className="text-xs font-medium text-slate-600">
                Stage:
              </label>
              <select
                id="task-stage-select"
                value={task.status}
                onChange={(e) => onChangeStatus(task, e.target.value as ActionStatus)}
                className="px-3 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5 text-slate-500" />
                <span>Tag Users ({(task.taggedEmails || []).length})</span>
              </button>

              {tagDropdownOpen && (
                <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-lg z-20 p-2 max-h-56 overflow-y-auto">
                  <p className="px-2 py-1 text-[11px] font-medium text-slate-500">
                    Notify &amp; tag teammates
                  </p>
                  {directoryUsers.map((u) => {
                    const checked = (task.taggedEmails || []).includes(u.email.toLowerCase());
                    return (
                      <label
                        key={u.id}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-xs cursor-pointer"
                      >
                        <span className="truncate text-slate-800">{u.fullName}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleTagUser(u.email)}
                          className="rounded border-slate-300"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span>Owner: <strong className="font-medium text-slate-900">{task.assignee}</strong></span>
            {(task.taggedEmails || []).length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500">Tagged:</span>
                {task.taggedEmails.map((em) => {
                  const u = userByEmail.get(em.toLowerCase());
                  return (
                    <span
                      key={em}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-800 rounded text-[11px] font-medium"
                    >
                      @{u ? u.fullName : em.split('@')[0]}
                    </span>
                  );
                })}
              </>
            )}
          </div>

          {task.description && (
            <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-200/70">
              {task.description}
            </p>
          )}
        </div>

        {/* Threaded Activity & Comments */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Activity &amp; Comments ({comments.length})
          </h3>

          {comments.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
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
                    className={`flex items-start gap-3 ${isStatus ? 'bg-slate-50 border border-slate-200/70 rounded-lg p-3' : ''}`}
                  >
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-[11px] font-semibold shrink-0"
                      style={{ backgroundColor: authorDir?.avatarColor || '#334155' }}
                    >
                      {getInitials(c.authorName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-900">{c.authorName}</span>
                        <span className="text-[11px] font-medium text-slate-500">
                          {c.authorRole}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {formatCommentTime(c.createdAt)}
                        </span>
                      </div>
                      <p className={`mt-1 text-xs leading-relaxed ${isStatus ? 'text-slate-600 italic' : 'text-slate-800'}`}>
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
        <form onSubmit={handlePost} className="p-4 border-t border-slate-200 bg-white relative">
          {mentionQuery !== null && mentionCandidates.length > 0 && (
            <div className="absolute bottom-full left-4 right-4 mb-2 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-20">
              <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <AtSign className="w-3 h-3" />
                <span>Tag teammate</span>
              </div>
              {mentionCandidates.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => insertMention(u)}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                >
                  <span className="font-medium text-slate-900">{u.fullName}</span>
                  <span className="text-slate-500">{u.role} · {u.email}</span>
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
              className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setCommentBody((prev) => (prev ? `${prev} @` : '@'));
                  setMentionQuery('');
                  textareaRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
              >
                <AtSign className="w-3.5 h-3.5" />
                <span>Mention</span>
              </button>

              <button
                type="submit"
                disabled={posting || !commentBody.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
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
