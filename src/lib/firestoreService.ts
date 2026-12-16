import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getTodayISO } from './dateUtils';
import { db, handleFirestoreError, OperationType } from './firebase';
import { ParsedHistoricalRow, ParsedUserRow } from './spreadsheetUtils';
import { isValidWordFilename, saveWordFileDataUrl } from './wordStore';
import {
  ActionItem,
  ActionStatus,
  AVATAR_COLORS,
  CalendarEvent,
  CalendarEventType,
  ConfidentialMeetingNotes,
  Decision,
  DepartmentPulse,
  DirectoryUser,
  ExpenseCategory,
  ExpenseItem,
  ExpenseStatus,
  LIMITS,
  Meeting,
  MeetingStatus,
  MeetingTier,
  MeetingType,
  PriorityLevel,
  Stakeholder,
  UserProfile,
  UserRole,
} from '../types/meeting';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'chro@studymedic.com';

export function emailToSafeId(email: string): string {
  const normalized = email.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return normalized.slice(0, LIMITS.UID_MAX) || 'user';
}

function sanitizeEmails(raw: string[], maxCount: number = LIMITS.ASSIGNED_EMAILS_MAX): string[] {
  return Array.from(
    new Set(
      raw
        .map((s) => s.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX))
        .filter((s) => LIMITS.EMAIL_PATTERN.test(s))
    )
  ).slice(0, maxCount);
}

function sanitizeAttendees(raw: string[]): string[] {
  return raw
    .map((s) => s.trim().slice(0, LIMITS.ATTENDEE_NAME_MAX))
    .filter((s) => s.length > 0)
    .slice(0, LIMITS.ATTENDEES_MAX_COUNT);
}

function clampInt(val: number, min: number, max: number): number {
  const rounded = Math.round(Number(val));
  if (Number.isNaN(rounded)) return min;
  return Math.min(max, Math.max(min, rounded));
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const displayName =
      (user.displayName || user.email?.split('@')[0] || 'Workspace User')
        .trim()
        .slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Workspace User';
    const email = (user.email || 'user@example.com').trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);

    const payload = {
      uid: user.uid,
      email,
      displayName,
      defaultDurationMins: 30,
      seededDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const createdSnap = await getDoc(ref);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureDirectoryUser(user: User): Promise<DirectoryUser> {
  const email = (user.email || '').trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
  const safeId = emailToSafeId(email || user.uid);
  const path = `directoryUsers/${safeId}`;
  const ref = doc(db, 'directoryUsers', safeId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as Omit<DirectoryUser, 'id'>;
      if (!existing.uid) {
        await updateDoc(ref, {
          uid: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
      return { id: snap.id, ...existing, uid: existing.uid || user.uid };
    }

    const isBootAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified;
    const fullName =
      (user.displayName || email.split('@')[0] || 'Workspace Member')
        .trim()
        .slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Workspace Member';

    const payload = {
      uid: user.uid,
      fullName,
      email,
      role: (isBootAdmin ? 'Admin' : 'Manager') as UserRole,
      department: isBootAdmin ? 'Executive Leadership' : 'Operations',
      designation: isBootAdmin ? 'CHRO & Workspace Admin' : 'Team Manager',
      phoneOrSlack: '',
      avatarColor: AVATAR_COLORS[isBootAdmin ? 0 : 1].hex,
      canCreateMeetings: true,
      canViewCTeamConfidential: isBootAdmin,
      assignedDirectReports: [] as string[],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const createdSnap = await getDoc(ref);
    return { id: createdSnap.id, ...(createdSnap.data() as Omit<DirectoryUser, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface MyProfileUpdates {
  fullName: string;
  designation: string;
  department: string;
  email: string;
  phoneOrSlack: string;
  avatarColor: string;
}

export async function updateMyProfile(
  memberId: string,
  uid: string,
  updates: MyProfileUpdates
): Promise<void> {
  const path = `directoryUsers/${memberId}`;
  const fullName = updates.fullName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX);
  const email = updates.email.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
  if (!fullName || !LIMITS.EMAIL_PATTERN.test(email)) {
    throw new Error('Full Name and a valid Email Address are required.');
  }
  try {
    await updateDoc(doc(db, 'directoryUsers', memberId), {
      uid,
      fullName,
      designation: updates.designation.trim().slice(0, LIMITS.DESIGNATION_MAX),
      department: updates.department.trim().slice(0, LIMITS.DEPARTMENT_MAX),
      email,
      phoneOrSlack: updates.phoneOrSlack.trim().slice(0, LIMITS.PHONE_SLACK_MAX),
      avatarColor: updates.avatarColor.slice(0, 20) || AVATAR_COLORS[0].hex,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface AdminUserUpdate {
  fullName: string;
  email: string;
  role: UserRole;
  department: string;
  designation: string;
  canCreateMeetings: boolean;
  canViewCTeamConfidential: boolean;
  assignedDirectReports: string[];
}

export async function upsertDirectoryUserAsAdmin(
  input: AdminUserUpdate,
  existingMember?: DirectoryUser | null
): Promise<void> {
  const email = input.email.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
  const safeId = existingMember?.id || emailToSafeId(email);
  const path = `directoryUsers/${safeId}`;
  const ref = doc(db, 'directoryUsers', safeId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        fullName: input.fullName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Team Member',
        email,
        role: input.role,
        department: input.department.trim().slice(0, LIMITS.DEPARTMENT_MAX),
        designation: input.designation.trim().slice(0, LIMITS.DESIGNATION_MAX),
        canCreateMeetings: Boolean(input.canCreateMeetings),
        canViewCTeamConfidential: Boolean(input.canViewCTeamConfidential),
        assignedDirectReports: sanitizeEmails(input.assignedDirectReports, LIMITS.DIRECT_REPORTS_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: '',
        fullName: input.fullName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Team Member',
        email,
        role: input.role,
        department: input.department.trim().slice(0, LIMITS.DEPARTMENT_MAX),
        designation: input.designation.trim().slice(0, LIMITS.DESIGNATION_MAX),
        phoneOrSlack: '',
        avatarColor: AVATAR_COLORS[input.role === 'Admin' ? 0 : input.role === 'C-Team' ? 4 : 1].hex,
        canCreateMeetings: Boolean(input.canCreateMeetings),
        canViewCTeamConfidential: Boolean(input.canViewCTeamConfidential),
        assignedDirectReports: sanitizeEmails(input.assignedDirectReports, LIMITS.DIRECT_REPORTS_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function bulkUpsertDirectoryUsers(rows: ParsedUserRow[]): Promise<number> {
  const validRows = rows.filter((r) => r.valid);
  if (validRows.length === 0) return 0;

  let count = 0;
  for (const row of validRows) {
    await upsertDirectoryUserAsAdmin({
      fullName: row.fullName,
      email: row.email,
      role: row.role,
      department: row.department,
      designation: row.role === 'C-Team' ? 'Executive Leadership' : row.role === 'Admin' ? 'Administrator' : 'Manager',
      canCreateMeetings: row.canCreateMeetings,
      canViewCTeamConfidential: row.canViewCTeamConfidential,
      assignedDirectReports: row.assignedDirectReports,
    });
    count += 1;
  }
  return count;
}

export async function deleteDirectoryUser(memberId: string): Promise<void> {
  const path = `directoryUsers/${memberId}`;
  try {
    await deleteDoc(doc(db, 'directoryUsers', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Meetings & Confidential C-Team Notes ──────────────────────────────────────

export interface MeetingInput {
  title: string;
  meetingType: MeetingType;
  tier: MeetingTier;
  status: MeetingStatus;
  scheduledDate: string;
  scheduledTime: string;
  durationMins: number;
  actualDurationSecs?: number;
  location: string;
  attendees: string[];
  assignedEmails: string[];
  agenda: string;
  notes: string;
  wordKey?: string;
  wordName?: string;
}

export async function createMeeting(
  uid: string,
  ownerEmail: string,
  input: MeetingInput
): Promise<string> {
  const path = 'meetings';
  const title = input.title.trim().slice(0, LIMITS.MEETING_TITLE_MAX);
  if (!title) {
    throw new Error('Meeting title is required.');
  }

  const normalizedOwnerEmail = ownerEmail.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
  const assignedEmails = sanitizeEmails([normalizedOwnerEmail, ...input.assignedEmails]);
  const scheduledDate = LIMITS.DATE_PATTERN.test(input.scheduledDate)
    ? input.scheduledDate
    : getTodayISO();
  const scheduledTime = LIMITS.TIME_PATTERN.test(input.scheduledTime)
    ? input.scheduledTime
    : '09:00';

  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      ownerEmail: normalizedOwnerEmail,
      title,
      meetingType: input.meetingType,
      tier: input.tier,
      status: input.status,
      scheduledDate,
      scheduledTime,
      durationMins: clampInt(input.durationMins, LIMITS.DURATION_MIN, LIMITS.DURATION_MAX),
      actualDurationSecs: clampInt(input.actualDurationSecs ?? 0, 0, LIMITS.ACTUAL_SECS_MAX),
      location: input.location.trim().slice(0, LIMITS.LOCATION_MAX),
      attendees: sanitizeAttendees(input.attendees),
      assignedEmails,
      agenda: input.agenda.slice(0, LIMITS.AGENDA_MAX),
      notes: input.notes.slice(0, LIMITS.NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.wordKey) payload.wordKey = input.wordKey.slice(0, LIMITS.UID_MAX);
    if (input.wordName) payload.wordName = input.wordName.slice(0, LIMITS.WORD_NAME_MAX);
    const docRef = await addDoc(collection(db, path), payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMeetingDetails(meetingId: string, input: MeetingInput): Promise<void> {
  const path = `meetings/${meetingId}`;
  const title = input.title.trim().slice(0, LIMITS.MEETING_TITLE_MAX);
  if (!title) {
    throw new Error('Meeting title is required.');
  }

  const scheduledDate = LIMITS.DATE_PATTERN.test(input.scheduledDate)
    ? input.scheduledDate
    : getTodayISO();
  const scheduledTime = LIMITS.TIME_PATTERN.test(input.scheduledTime)
    ? input.scheduledTime
    : '09:00';

  try {
    const payload: Record<string, unknown> = {
      title,
      meetingType: input.meetingType,
      tier: input.tier,
      status: input.status,
      scheduledDate,
      scheduledTime,
      durationMins: clampInt(input.durationMins, LIMITS.DURATION_MIN, LIMITS.DURATION_MAX),
      actualDurationSecs: clampInt(input.actualDurationSecs ?? 0, 0, LIMITS.ACTUAL_SECS_MAX),
      location: input.location.trim().slice(0, LIMITS.LOCATION_MAX),
      attendees: sanitizeAttendees(input.attendees),
      assignedEmails: sanitizeEmails(input.assignedEmails),
      agenda: input.agenda.slice(0, LIMITS.AGENDA_MAX),
      notes: input.notes.slice(0, LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    };
    if (input.wordKey !== undefined) payload.wordKey = input.wordKey.slice(0, LIMITS.UID_MAX);
    if (input.wordName !== undefined) payload.wordName = input.wordName.slice(0, LIMITS.WORD_NAME_MAX);
    await updateDoc(doc(db, 'meetings', meetingId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMeetingWordAttachment(
  meetingId: string,
  wordKey: string,
  wordName: string
): Promise<void> {
  const path = `meetings/${meetingId}`;
  try {
    await updateDoc(doc(db, 'meetings', meetingId), {
      wordKey: wordKey.slice(0, LIMITS.UID_MAX),
      wordName: wordName.slice(0, LIMITS.WORD_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMeetingStatus(
  meetingId: string,
  status: MeetingStatus,
  actualDurationSecs: number
): Promise<void> {
  const path = `meetings/${meetingId}`;
  try {
    await updateDoc(doc(db, 'meetings', meetingId), {
      status,
      actualDurationSecs: clampInt(actualDurationSecs, 0, LIMITS.ACTUAL_SECS_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMeetingNotes(
  meetingId: string,
  agenda: string,
  notes: string
): Promise<void> {
  const path = `meetings/${meetingId}`;
  try {
    await updateDoc(doc(db, 'meetings', meetingId), {
      agenda: agenda.slice(0, LIMITS.AGENDA_MAX),
      notes: notes.slice(0, LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getConfidentialNotes(meetingId: string): Promise<ConfidentialMeetingNotes | null> {
  const path = `meetings/${meetingId}/confidential/notes`;
  try {
    const snap = await getDoc(doc(db, 'meetings', meetingId, 'confidential', 'notes'));
    if (!snap.exists()) return null;
    return snap.data() as ConfidentialMeetingNotes;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveConfidentialNotes(
  meetingId: string,
  confidentialNotes: string,
  userEmail: string
): Promise<void> {
  const path = `meetings/${meetingId}/confidential/notes`;
  try {
    await setDoc(doc(db, 'meetings', meetingId, 'confidential', 'notes'), {
      confidentialNotes: confidentialNotes.slice(0, LIMITS.NOTES_MAX),
      updatedByEmail: userEmail.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMeetingWithLinks(
  meetingId: string,
  linkedDecisions: Decision[],
  linkedActions: ActionItem[]
): Promise<void> {
  const path = `meetings/${meetingId}`;
  try {
    const batch = writeBatch(db);
    for (const dec of linkedDecisions) {
      batch.delete(doc(db, 'decisions', dec.id));
    }
    for (const act of linkedActions) {
      batch.update(doc(db, 'actionItems', act.id), {
        meetingId: '',
        meetingTitle: '',
        updatedAt: serverTimestamp(),
      });
    }
    batch.delete(doc(db, 'meetings', meetingId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Action Items, Collective Board Tasks, Comments & Notifications ────────────

export interface ActionItemInput {
  meetingId: string;
  meetingTitle: string;
  tier: MeetingTier;
  title: string;
  description?: string;
  assignee: string;
  ownerEmail: string;
  assignedEmails: string[];
  taggedEmails?: string[];
  isCollective: boolean;
  dueDate: string;
  priority: PriorityLevel;
  status: ActionStatus;
  followupDates?: string[];
}

function sanitizeFollowupDates(raw?: string[]): string[] {
  if (!raw || raw.length === 0) return [];
  return Array.from(
    new Set(raw.map((s) => s.trim().slice(0, 40)).filter((s) => s.length > 0))
  ).slice(0, LIMITS.FOLLOWUP_DATES_MAX);
}

export async function createActionItem(uid: string, input: ActionItemInput): Promise<string> {
  const path = 'actionItems';
  const title = input.title.trim().slice(0, LIMITS.ACTION_TITLE_MAX);
  const assignee = input.assignee.trim().slice(0, LIMITS.ASSIGNEE_MAX);
  if (!title || !assignee) {
    throw new Error('Action item title and assignee are required.');
  }

  const dueDate =
    input.dueDate && LIMITS.DATE_PATTERN.test(input.dueDate) ? input.dueDate : '';
  const ownerEmail = input.ownerEmail.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
  const assignedEmails = sanitizeEmails(
    ownerEmail ? [ownerEmail, ...input.assignedEmails] : input.assignedEmails
  );
  const taggedEmails = sanitizeEmails(input.taggedEmails || []);
  const followupDates = sanitizeFollowupDates(input.followupDates);

  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      ownerEmail,
      meetingId: input.meetingId.trim().slice(0, LIMITS.UID_MAX),
      meetingTitle: input.meetingTitle.trim().slice(0, LIMITS.MEETING_TITLE_MAX),
      tier: input.tier,
      title,
      description: (input.description || '').trim().slice(0, LIMITS.ACTION_DESC_MAX),
      assignee,
      assignedEmails,
      taggedEmails,
      isCollective: Boolean(input.isCollective),
      dueDate,
      priority: input.priority,
      status: input.status,
      followupDates,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateActionItemStatus(
  itemId: string,
  status: ActionStatus,
  actor?: { uid: string; name: string; email: string; role: UserRole; prevStatus?: string }
): Promise<void> {
  const path = `actionItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'actionItems', itemId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (actor && actor.prevStatus !== status) {
      await addDoc(collection(db, 'actionItems', itemId, 'comments'), {
        authorUid: actor.uid,
        authorName: actor.name.slice(0, LIMITS.DISPLAY_NAME_MAX) || 'User',
        authorEmail: actor.email.toLowerCase().slice(0, LIMITS.EMAIL_MAX),
        authorRole: actor.role,
        body: `Moved task status from "${actor.prevStatus || 'previous stage'}" to "${status}".`,
        mentions: [],
        type: 'status_change',
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateActionItemDetails(
  itemId: string,
  input: ActionItemInput
): Promise<void> {
  const path = `actionItems/${itemId}`;
  const title = input.title.trim().slice(0, LIMITS.ACTION_TITLE_MAX);
  const assignee = input.assignee.trim().slice(0, LIMITS.ASSIGNEE_MAX);
  if (!title || !assignee) {
    throw new Error('Action item title and assignee are required.');
  }
  const dueDate =
    input.dueDate && LIMITS.DATE_PATTERN.test(input.dueDate) ? input.dueDate : '';
  const ownerEmail = input.ownerEmail.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
  const assignedEmails = sanitizeEmails(
    ownerEmail ? [ownerEmail, ...input.assignedEmails] : input.assignedEmails
  );

  try {
    await updateDoc(doc(db, 'actionItems', itemId), {
      meetingId: input.meetingId.trim().slice(0, LIMITS.UID_MAX),
      meetingTitle: input.meetingTitle.trim().slice(0, LIMITS.MEETING_TITLE_MAX),
      tier: input.tier,
      title,
      description: (input.description || '').trim().slice(0, LIMITS.ACTION_DESC_MAX),
      assignee,
      ownerEmail,
      assignedEmails,
      taggedEmails: sanitizeEmails(input.taggedEmails || []),
      isCollective: Boolean(input.isCollective),
      dueDate,
      priority: input.priority,
      status: input.status,
      followupDates: sanitizeFollowupDates(input.followupDates),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateActionItemFollowupDates(
  itemId: string,
  followupDates: string[]
): Promise<void> {
  const path = `actionItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'actionItems', itemId), {
      followupDates: sanitizeFollowupDates(followupDates),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateActionItemTags(
  task: ActionItem,
  taggedEmails: string[],
  actor?: { uid: string; name: string; email: string }
): Promise<void> {
  const path = `actionItems/${task.id}`;
  const cleanTags = sanitizeEmails(taggedEmails);
  try {
    await updateDoc(doc(db, 'actionItems', task.id), {
      taggedEmails: cleanTags,
      updatedAt: serverTimestamp(),
    });
    if (actor) {
      const newlyAdded = cleanTags.filter((e) => !task.taggedEmails.includes(e) && e !== actor.email.toLowerCase());
      for (const recipientEmail of newlyAdded) {
        await addDoc(collection(db, 'notifications'), {
          recipientEmail,
          senderUid: actor.uid,
          senderName: actor.name.slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Teammate',
          senderEmail: actor.email.toLowerCase().slice(0, LIMITS.EMAIL_MAX),
          taskId: task.id,
          taskTitle: task.title.slice(0, LIMITS.ACTION_TITLE_MAX),
          message: `${actor.name} tagged you on "${task.title}"`,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addTaskCommentAndNotify(
  task: ActionItem,
  actor: { uid: string; name: string; email: string; role: UserRole },
  body: string,
  mentionedEmails: string[]
): Promise<void> {
  const trimmed = body.trim().slice(0, LIMITS.COMMENT_MAX);
  if (!trimmed) return;

  const cleanMentions = sanitizeEmails(mentionedEmails);
  const path = `actionItems/${task.id}/comments`;

  try {
    await addDoc(collection(db, 'actionItems', task.id, 'comments'), {
      authorUid: actor.uid,
      authorName: actor.name.slice(0, LIMITS.DISPLAY_NAME_MAX) || 'User',
      authorEmail: actor.email.toLowerCase().slice(0, LIMITS.EMAIL_MAX),
      authorRole: actor.role,
      body: trimmed,
      mentions: cleanMentions,
      type: 'comment',
      createdAt: serverTimestamp(),
    });

    if (cleanMentions.length > 0) {
      const mergedTags = sanitizeEmails([...(task.taggedEmails || []), ...cleanMentions]);
      await updateDoc(doc(db, 'actionItems', task.id), {
        taggedEmails: mergedTags,
        updatedAt: serverTimestamp(),
      });

      for (const recipientEmail of cleanMentions) {
        if (recipientEmail === actor.email.toLowerCase()) continue;
        await addDoc(collection(db, 'notifications'), {
          recipientEmail,
          senderUid: actor.uid,
          senderName: actor.name.slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Teammate',
          senderEmail: actor.email.toLowerCase().slice(0, LIMITS.EMAIL_MAX),
          taskId: task.id,
          taskTitle: task.title.slice(0, LIMITS.ACTION_TITLE_MAX),
          message: `${actor.name} mentioned you in "${task.title}": ${trimmed.slice(0, 120)}`,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(notifs: { id: string; read: boolean }[]): Promise<void> {
  const unread = notifs.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread.slice(0, 50)) {
      batch.update(doc(db, 'notifications', n.id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteActionItem(itemId: string): Promise<void> {
  const path = `actionItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'actionItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Decisions ─────────────────────────────────────────────────────────────────

export interface DecisionInput {
  meetingId: string;
  meetingTitle: string;
  assignedEmails: string[];
  summary: string;
  rationale: string;
  decidedBy: string;
  decidedDate: string;
  impact: PriorityLevel;
}

export async function createDecision(uid: string, input: DecisionInput): Promise<string> {
  const path = 'decisions';
  const summary = input.summary.trim().slice(0, LIMITS.DECISION_SUMMARY_MAX);
  const decidedBy = input.decidedBy.trim().slice(0, LIMITS.ASSIGNEE_MAX);
  const meetingTitle = input.meetingTitle.trim().slice(0, LIMITS.MEETING_TITLE_MAX);
  if (!summary || !decidedBy || !input.meetingId || !meetingTitle) {
    throw new Error('Decision summary, owner, and meeting are required.');
  }

  const decidedDate = LIMITS.DATE_PATTERN.test(input.decidedDate)
    ? input.decidedDate
    : getTodayISO();

  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      meetingId: input.meetingId,
      meetingTitle,
      assignedEmails: sanitizeEmails(input.assignedEmails),
      summary,
      rationale: input.rationale.trim().slice(0, LIMITS.DECISION_RATIONALE_MAX),
      decidedBy,
      decidedDate,
      impact: input.impact,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDecision(decisionId: string): Promise<void> {
  const path = `decisions/${decisionId}`;
  try {
    await deleteDoc(doc(db, 'decisions', decisionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Module 3: Historical Meetings & Tasks Bulk Importer ──────────────────────

export async function importHistoricalMeetingsAndTasks(
  uid: string,
  importerEmail: string,
  rows: ParsedHistoricalRow[],
  directoryUsers: DirectoryUser[]
): Promise<{ meetingsCreated: number; tasksCreated: number }> {
  const validRows = rows.filter((r) => r.valid);
  if (validRows.length === 0) return { meetingsCreated: 0, tasksCreated: 0 };

  const normImporter = importerEmail.trim().toLowerCase();
  const dirMap = new Map(directoryUsers.map((u) => [u.email.toLowerCase(), u.fullName]));

  // Group rows by Meeting Title + Date + Tier
  const groups = new Map<
    string,
    {
      title: string;
      date: string;
      tier: MeetingTier;
      assignedEmails: Set<string>;
      summary: string;
      tasks: ParsedHistoricalRow[];
    }
  >();

  for (const row of validRows) {
    const key = `${row.meetingTitle.toLowerCase()}__${row.date}__${row.tier}`;
    if (!groups.has(key)) {
      groups.set(key, {
        title: row.meetingTitle,
        date: row.date,
        tier: row.tier,
        assignedEmails: new Set<string>([normImporter, ...row.assignedUserEmails]),
        summary: row.generalSummary,
        tasks: [],
      });
    }
    const g = groups.get(key)!;
    for (const em of row.assignedUserEmails) g.assignedEmails.add(em);
    if (row.generalSummary && !g.summary) g.summary = row.generalSummary;
    if (row.taskDescription) {
      if (row.taskOwnerEmail) g.assignedEmails.add(row.taskOwnerEmail);
      g.tasks.push(row);
    }
  }

  // Step 1: Create meetings first so ownsOrAssignedMeeting() passes in rules
  const meetingBatch = writeBatch(db);
  const createdMeetings: Array<{
    meetingId: string;
    title: string;
    tier: MeetingTier;
    assignedEmails: string[];
    tasks: ParsedHistoricalRow[];
  }> = [];

  for (const group of groups.values()) {
    const ref = doc(collection(db, 'meetings'));
    const assigned = sanitizeEmails(Array.from(group.assignedEmails));
    const attendees = assigned.map((em) => dirMap.get(em) || em.split('@')[0]).slice(0, 20);

    meetingBatch.set(ref, {
      ownerId: uid,
      ownerEmail: normImporter,
      title: group.title.slice(0, LIMITS.MEETING_TITLE_MAX),
      meetingType: 'Planning',
      tier: group.tier,
      status: 'Completed',
      scheduledDate: group.date,
      scheduledTime: '10:00',
      durationMins: 45,
      actualDurationSecs: 2700,
      location: 'Imported Record',
      attendees,
      assignedEmails: assigned,
      agenda: '',
      notes: group.summary.slice(0, LIMITS.NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    createdMeetings.push({
      meetingId: ref.id,
      title: group.title,
      tier: group.tier,
      assignedEmails: assigned,
      tasks: group.tasks,
    });
  }

  try {
    await meetingBatch.commit();

    // Step 2: Create linked tasks
    let tasksCreated = 0;
    const taskBatch = writeBatch(db);
    for (const m of createdMeetings) {
      for (const t of m.tasks) {
        const ownerEm = t.taskOwnerEmail || normImporter;
        const assigneeName = dirMap.get(ownerEm) || ownerEm.split('@')[0] || 'Team Member';
        const taskAssigned = sanitizeEmails([ownerEm, ...m.assignedEmails]);
        taskBatch.set(doc(collection(db, 'actionItems')), {
          ownerId: uid,
          ownerEmail: ownerEm,
          meetingId: m.meetingId,
          meetingTitle: m.title.slice(0, LIMITS.MEETING_TITLE_MAX),
          tier: m.tier,
          title: t.taskDescription.slice(0, LIMITS.ACTION_TITLE_MAX),
          description: '',
          assignee: assigneeName.slice(0, LIMITS.ASSIGNEE_MAX),
          assignedEmails: taskAssigned,
          taggedEmails: [],
          isCollective: taskAssigned.length > 1,
          dueDate: t.dueDate,
          priority: t.priority,
          status: t.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tasksCreated += 1;
      }
    }

    if (tasksCreated > 0) {
      await taskBatch.commit();
    }

    return { meetingsCreated: createdMeetings.length, tasksCreated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meetings/import');
  }
}

// ── Calendar Events (Year Calendar & Schedule) ─────────────────────────────────

export interface CalendarEventInput {
  title: string;
  date: string;
  time: string;
  eventType: CalendarEventType;
  notes: string;
  assignedEmails: string[];
}

export async function createCalendarEvent(
  uid: string,
  ownerEmail: string,
  input: CalendarEventInput
): Promise<string> {
  const path = 'calendarEvents';
  const title = input.title.trim().slice(0, LIMITS.ACTION_TITLE_MAX);
  if (!title) throw new Error('Event title is required.');
  const date = LIMITS.DATE_PATTERN.test(input.date) ? input.date : getTodayISO();
  const time = LIMITS.TIME_PATTERN.test(input.time) ? input.time : '10:00';
  const normOwner = ownerEmail.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);

  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      ownerEmail: normOwner,
      title,
      date,
      time,
      eventType: input.eventType,
      notes: input.notes.trim().slice(0, LIMITS.ACTION_DESC_MAX),
      assignedEmails: sanitizeEmails([normOwner, ...input.assignedEmails]),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCalendarEvent(
  eventId: string,
  input: CalendarEventInput
): Promise<void> {
  const path = `calendarEvents/${eventId}`;
  const title = input.title.trim().slice(0, LIMITS.ACTION_TITLE_MAX);
  if (!title) throw new Error('Event title is required.');
  const date = LIMITS.DATE_PATTERN.test(input.date) ? input.date : getTodayISO();
  const time = LIMITS.TIME_PATTERN.test(input.time) ? input.time : '10:00';

  try {
    await updateDoc(doc(db, 'calendarEvents', eventId), {
      title,
      date,
      time,
      eventType: input.eventType,
      notes: input.notes.trim().slice(0, LIMITS.ACTION_DESC_MAX),
      assignedEmails: sanitizeEmails(input.assignedEmails),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  const path = `calendarEvents/${eventId}`;
  try {
    await deleteDoc(doc(db, 'calendarEvents', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Expenses Register ─────────────────────────────────────────────────────────

export interface ExpenseInput {
  title: string;
  category: ExpenseCategory;
  date: string;
  amount: string;
  status: ExpenseStatus;
  notes: string;
}

export async function createExpenseItem(
  uid: string,
  ownerEmail: string,
  input: ExpenseInput
): Promise<string> {
  const path = 'expenses';
  const title = input.title.trim().slice(0, LIMITS.ACTION_TITLE_MAX);
  if (!title) throw new Error('Expense description is required.');
  const date = input.date && LIMITS.DATE_PATTERN.test(input.date) ? input.date : '';
  const normOwner = ownerEmail.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);

  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      ownerEmail: normOwner,
      title,
      category: input.category,
      date,
      amount: input.amount.trim().slice(0, LIMITS.EXPENSE_AMOUNT_MAX),
      status: input.status,
      notes: input.notes.trim().slice(0, LIMITS.ACTION_DESC_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpenseItem(
  expenseId: string,
  input: ExpenseInput
): Promise<void> {
  const path = `expenses/${expenseId}`;
  const title = input.title.trim().slice(0, LIMITS.ACTION_TITLE_MAX);
  if (!title) throw new Error('Expense description is required.');
  const date = input.date && LIMITS.DATE_PATTERN.test(input.date) ? input.date : '';

  try {
    await updateDoc(doc(db, 'expenses', expenseId), {
      title,
      category: input.category,
      date,
      amount: input.amount.trim().slice(0, LIMITS.EXPENSE_AMOUNT_MAX),
      status: input.status,
      notes: input.notes.trim().slice(0, LIMITS.ACTION_DESC_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpenseItem(expenseId: string): Promise<void> {
  const path = `expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Department Pulse ──────────────────────────────────────────────────────────

export async function createDepartmentPulse(
  uid: string,
  name: string,
  coverage: number
): Promise<string> {
  const path = 'departmentPulse';
  const cleanName = name.trim().slice(0, LIMITS.DEPARTMENT_MAX);
  if (!cleanName) throw new Error('Department name is required.');
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      name: cleanName,
      coverage: clampInt(coverage, 0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDepartmentPulse(
  pulseId: string,
  name: string,
  coverage: number
): Promise<void> {
  const path = `departmentPulse/${pulseId}`;
  const cleanName = name.trim().slice(0, LIMITS.DEPARTMENT_MAX);
  if (!cleanName) throw new Error('Department name is required.');
  try {
    await updateDoc(doc(db, 'departmentPulse', pulseId), {
      name: cleanName,
      coverage: clampInt(coverage, 0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDepartmentPulse(pulseId: string): Promise<void> {
  const path = `departmentPulse/${pulseId}`;
  try {
    await deleteDoc(doc(db, 'departmentPulse', pulseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Stakeholders Directory ────────────────────────────────────────────────────

export interface StakeholderInput {
  name: string;
  role: string;
  department: string;
  email: string;
  phone: string;
  notes: string;
}

export async function createStakeholder(
  uid: string,
  input: StakeholderInput
): Promise<string> {
  const path = 'stakeholders';
  const name = input.name.trim().slice(0, LIMITS.STAKEHOLDER_NAME_MAX);
  if (!name) throw new Error('Stakeholder name is required.');
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      name,
      role: input.role.trim().slice(0, LIMITS.STAKEHOLDER_ROLE_MAX),
      department: input.department.trim().slice(0, LIMITS.DEPARTMENT_MAX),
      email: input.email.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX),
      phone: input.phone.trim().slice(0, LIMITS.STAKEHOLDER_PHONE_MAX),
      notes: input.notes.trim().slice(0, LIMITS.ACTION_DESC_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStakeholder(
  stakeholderId: string,
  input: StakeholderInput
): Promise<void> {
  const path = `stakeholders/${stakeholderId}`;
  const name = input.name.trim().slice(0, LIMITS.STAKEHOLDER_NAME_MAX);
  if (!name) throw new Error('Stakeholder name is required.');
  try {
    await updateDoc(doc(db, 'stakeholders', stakeholderId), {
      name,
      role: input.role.trim().slice(0, LIMITS.STAKEHOLDER_ROLE_MAX),
      department: input.department.trim().slice(0, LIMITS.DEPARTMENT_MAX),
      email: input.email.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX),
      phone: input.phone.trim().slice(0, LIMITS.STAKEHOLDER_PHONE_MAX),
      notes: input.notes.trim().slice(0, LIMITS.ACTION_DESC_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStakeholder(stakeholderId: string): Promise<void> {
  const path = `stakeholders/${stakeholderId}`;
  try {
    await deleteDoc(doc(db, 'stakeholders', stakeholderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ── Workspace JSON Backup Restore ─────────────────────────────────────────────

export interface WorkspaceBackupPayload {
  exportedAt?: string;
  meetings?: Array<Partial<Meeting> & { wordData?: string }>;
  actionItems?: Array<Partial<ActionItem>>;
  tasks?: Array<Partial<ActionItem> & { due?: string; owner?: string; notes?: string }>;
  calendarEvents?: Array<Partial<CalendarEvent>>;
  events?: Array<Partial<CalendarEvent> & { type?: CalendarEventType }>;
  expenses?: Array<Partial<ExpenseItem>>;
  departmentPulse?: Array<Partial<DepartmentPulse>>;
  pulse?: Array<Partial<DepartmentPulse>>;
  stakeholders?: Array<Partial<Stakeholder>>;
  contacts?: Array<Partial<Stakeholder> & { displayName?: string }>;
}

export async function restoreWorkspaceBackup(
  uid: string,
  userEmail: string,
  backup: WorkspaceBackupPayload
): Promise<number> {
  const normEmail = userEmail.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
  let importedCount = 0;

  try {
    const meetingList = Array.isArray(backup.meetings) ? backup.meetings : [];
    for (const m of meetingList.slice(0, 50)) {
      if (!m.title) continue;
      let wordKey = '';
      let wordName = '';
      if (m.wordData && m.wordName && isValidWordFilename(m.wordName)) {
        try {
          wordKey = await saveWordFileDataUrl(m.wordData);
          wordName = m.wordName;
        } catch {
          wordKey = '';
          wordName = '';
        }
      }
      await createMeeting(uid, normEmail, {
        title: String(m.title),
        meetingType: m.meetingType || 'Planning',
        tier: m.tier || 'Leadership & Managers',
        status: m.status || 'Scheduled',
        scheduledDate: m.scheduledDate || (m as { date?: string }).date || getTodayISO(),
        scheduledTime: m.scheduledTime || (m as { time?: string }).time || '10:00',
        durationMins: Number(m.durationMins) || 45,
        actualDurationSecs: Number(m.actualDurationSecs) || 0,
        location: String(m.location || ''),
        attendees: Array.isArray(m.attendees) ? m.attendees : [],
        assignedEmails: Array.isArray(m.assignedEmails) ? m.assignedEmails : [normEmail],
        agenda: String(m.agenda || ''),
        notes: String(m.notes || ''),
        ...(wordKey && wordName ? { wordKey, wordName } : {}),
      });
      importedCount += 1;
    }

    const actionList = Array.isArray(backup.actionItems)
      ? backup.actionItems
      : Array.isArray(backup.tasks)
        ? backup.tasks
        : [];
    for (const t of actionList.slice(0, 100)) {
      if (!t.title) continue;
      const legacy = t as Partial<ActionItem> & { due?: string; owner?: string; notes?: string };
      await createActionItem(uid, {
        meetingId: '',
        meetingTitle: String(t.meetingTitle || ''),
        tier: t.tier || 'Leadership & Managers',
        title: String(t.title),
        description: String(t.description || legacy.notes || ''),
        assignee: String(t.assignee || legacy.owner || 'Team Member'),
        ownerEmail: String(t.ownerEmail || normEmail),
        assignedEmails: Array.isArray(t.assignedEmails) ? t.assignedEmails : [normEmail],
        taggedEmails: Array.isArray(t.taggedEmails) ? t.taggedEmails : [],
        isCollective: t.isCollective ?? true,
        dueDate: String(t.dueDate || legacy.due || ''),
        priority: (t.priority === 'High' || t.priority === 'Low' || t.priority === 'Medium'
          ? t.priority
          : 'Medium') as PriorityLevel,
        status: t.status || 'To Do / Not Started',
        followupDates: Array.isArray(t.followupDates) ? t.followupDates : [],
      });
      importedCount += 1;
    }

    const eventList = Array.isArray(backup.calendarEvents)
      ? backup.calendarEvents
      : Array.isArray(backup.events)
        ? backup.events
        : [];
    for (const ev of eventList.slice(0, 100)) {
      if (!ev.title) continue;
      const legacyEv = ev as Partial<CalendarEvent> & { type?: CalendarEventType };
      await createCalendarEvent(uid, normEmail, {
        title: String(ev.title),
        date: String(ev.date || getTodayISO()),
        time: String(ev.time || '10:00'),
        eventType: ev.eventType || legacyEv.type || 'Meeting',
        notes: String(ev.notes || ''),
        assignedEmails: Array.isArray(ev.assignedEmails) ? ev.assignedEmails : [normEmail],
      });
      importedCount += 1;
    }

    const expList = Array.isArray(backup.expenses) ? backup.expenses : [];
    for (const ex of expList.slice(0, 100)) {
      if (!ex.title) continue;
      await createExpenseItem(uid, normEmail, {
        title: String(ex.title),
        category: ex.category || 'Office',
        date: String(ex.date || ''),
        amount: String(ex.amount ?? ''),
        status: ex.status || 'Pending',
        notes: String(ex.notes || ''),
      });
      importedCount += 1;
    }

    const pulseList = Array.isArray(backup.departmentPulse)
      ? backup.departmentPulse
      : Array.isArray(backup.pulse)
        ? backup.pulse
        : [];
    for (const p of pulseList.slice(0, 30)) {
      if (!p.name) continue;
      await createDepartmentPulse(uid, String(p.name), Number(p.coverage) || 0);
      importedCount += 1;
    }

    const stkList = Array.isArray(backup.stakeholders)
      ? backup.stakeholders
      : Array.isArray(backup.contacts)
        ? backup.contacts
        : [];
    for (const s of stkList.slice(0, 100)) {
      const legacyS = s as Partial<Stakeholder> & { displayName?: string };
      const name = String(legacyS.displayName || s.name || '').trim();
      if (!name) continue;
      await createStakeholder(uid, {
        name,
        role: String(s.role || ''),
        department: String(s.department || ''),
        email: String(s.email || ''),
        phone: String(s.phone || ''),
        notes: String(s.notes || ''),
      });
      importedCount += 1;
    }

    return importedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'backup/restore');
  }
}
