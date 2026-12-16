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
import { addDaysISO, getTodayISO } from './dateUtils';
import { db, handleFirestoreError, OperationType } from './firebase';
import { ParsedHistoricalRow, ParsedUserRow } from './spreadsheetUtils';
import {
  ActionItem,
  ActionStatus,
  AVATAR_COLORS,
  ConfidentialMeetingNotes,
  Decision,
  DirectoryUser,
  LIMITS,
  Meeting,
  MeetingStatus,
  MeetingTier,
  MeetingType,
  PriorityLevel,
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
    const docRef = await addDoc(collection(db, path), {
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
    });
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
    await updateDoc(doc(db, 'meetings', meetingId), {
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

// ── User-Triggered Sample Workspace Seeding ───────────────────────────────────

export async function seedDemoWorkspace(
  uid: string,
  userEmail: string,
  displayName: string
): Promise<void> {
  const today = getTodayISO();
  const normEmail = userEmail.trim().toLowerCase();
  const userShort = displayName.split(' ')[0] || 'Alex';

  // Seed directory teammates first so assignment & @mentions work immediately
  const sampleDirectory: AdminUserUpdate[] = [
    {
      fullName: 'Dr. Elena Vance',
      email: 'elena.vance@studymedic.com',
      role: 'C-Team',
      department: 'Academic Operations',
      designation: 'Chief Academic Officer',
      canCreateMeetings: true,
      canViewCTeamConfidential: true,
      assignedDirectReports: ['marcus.chen@studymedic.com', 'priya.patel@studymedic.com'],
    },
    {
      fullName: 'Marcus Chen',
      email: 'marcus.chen@studymedic.com',
      role: 'Manager',
      department: 'Platform Engineering',
      designation: 'Engineering Manager',
      canCreateMeetings: true,
      canViewCTeamConfidential: false,
      assignedDirectReports: [],
    },
    {
      fullName: 'Priya Patel',
      email: 'priya.patel@studymedic.com',
      role: 'Manager',
      department: 'Product Design',
      designation: 'Design Lead',
      canCreateMeetings: true,
      canViewCTeamConfidential: false,
      assignedDirectReports: [],
    },
  ];

  for (const teammate of sampleDirectory) {
    if (teammate.email !== normEmail) {
      await upsertDirectoryUserAsAdmin(teammate);
    }
  }

  const meetingsBatch = writeBatch(db);
  const m1Ref = doc(collection(db, 'meetings'));
  const m2Ref = doc(collection(db, 'meetings'));
  const m3Ref = doc(collection(db, 'meetings'));
  const m4Ref = doc(collection(db, 'meetings'));

  const seedMeetings: Array<{
    ref: typeof m1Ref;
    data: Omit<Meeting, 'id' | 'createdAt' | 'updatedAt'>;
  }> = [
    {
      ref: m1Ref,
      data: {
        ownerId: uid,
        ownerEmail: normEmail,
        title: 'Q1 Executive Roadmap & Clinical Capacity Sync',
        meetingType: 'Planning',
        tier: 'C-Team Executive',
        status: 'Completed',
        scheduledDate: addDaysISO(today, -2),
        scheduledTime: '10:00',
        durationMins: 60,
        actualDurationSecs: 3420,
        location: 'Boardroom A / Google Meet',
        attendees: [userShort, 'Dr. Elena Vance', 'Marcus Chen', 'Priya Patel'],
        assignedEmails: sanitizeEmails([
          normEmail,
          'elena.vance@studymedic.com',
          'marcus.chen@studymedic.com',
          'priya.patel@studymedic.com',
        ]),
        agenda: '1. Review Q4 cohort delivery velocity\n2. Lock Q1 engineering commitments\n3. Confirm onboarding rollout dates',
        notes: 'Agreed to prioritize automated student onboarding and latency improvements before expanding third-party connectors.',
      },
    },
    {
      ref: m2Ref,
      data: {
        ownerId: uid,
        ownerEmail: normEmail,
        title: 'Weekly Engineering & Design Standup',
        meetingType: 'Team Sync',
        tier: 'Leadership & Managers',
        status: 'Scheduled',
        scheduledDate: today,
        scheduledTime: '11:00',
        durationMins: 30,
        actualDurationSecs: 0,
        location: 'Google Meet',
        attendees: [userShort, 'Marcus Chen', 'Priya Patel'],
        assignedEmails: sanitizeEmails([
          normEmail,
          'marcus.chen@studymedic.com',
          'priya.patel@studymedic.com',
        ]),
        agenda: '1. Sprint blockers check-in\n2. Release candidate sign-off\n3. Mobile QA walkthrough',
        notes: '',
      },
    },
    {
      ref: m3Ref,
      data: {
        ownerId: uid,
        ownerEmail: normEmail,
        title: 'Hospital Partner — Annual SLA & Renewal Review',
        meetingType: 'Client',
        tier: 'Leadership & Managers',
        status: 'Scheduled',
        scheduledDate: today,
        scheduledTime: '14:30',
        durationMins: 45,
        actualDurationSecs: 0,
        location: 'Zoom Room #412',
        attendees: [userShort, 'Dr. Elena Vance'],
        assignedEmails: sanitizeEmails([normEmail, 'elena.vance@studymedic.com']),
        agenda: '1. Q4 uptime & SLA metrics walkthrough\n2. Multi-campus rollout timeline\n3. Seat expansion proposal',
        notes: '',
      },
    },
    {
      ref: m4Ref,
      data: {
        ownerId: uid,
        ownerEmail: normEmail,
        title: '1:1 Leadership Check-in — Dr. Elena Vance',
        meetingType: '1:1',
        tier: 'C-Team Executive',
        status: 'Completed',
        scheduledDate: addDaysISO(today, -1),
        scheduledTime: '15:00',
        durationMins: 30,
        actualDurationSecs: 1680,
        location: 'Executive Room 304',
        attendees: [userShort, 'Dr. Elena Vance'],
        assignedEmails: sanitizeEmails([normEmail, 'elena.vance@studymedic.com']),
        agenda: '1. Academic ops hiring rubric\n2. Mentor onboarding cadence',
        notes: 'Elena will lead the clinical faculty interview rubric calibration next week.',
      },
    },
  ];

  for (const m of seedMeetings) {
    meetingsBatch.set(m.ref, {
      ...m.data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await meetingsBatch.commit();

    const childBatch = writeBatch(db);
    const seedActions: Array<Omit<ActionItem, 'id' | 'createdAt' | 'updatedAt'>> = [
      {
        ownerId: uid,
        ownerEmail: normEmail,
        meetingId: m1Ref.id,
        meetingTitle: 'Q1 Executive Roadmap & Clinical Capacity Sync',
        tier: 'C-Team Executive',
        title: 'Publish finalized Q1 engineering capacity brief',
        description: 'Align sprint allocation across platform, curriculum, and partner integrations.',
        assignee: userShort,
        assignedEmails: sanitizeEmails([normEmail, 'elena.vance@studymedic.com', 'marcus.chen@studymedic.com']),
        taggedEmails: sanitizeEmails(['elena.vance@studymedic.com']),
        isCollective: true,
        dueDate: addDaysISO(today, 1),
        priority: 'High',
        status: 'In Progress',
      },
      {
        ownerId: uid,
        ownerEmail: 'priya.patel@studymedic.com',
        meetingId: m1Ref.id,
        meetingTitle: 'Q1 Executive Roadmap & Clinical Capacity Sync',
        tier: 'Leadership & Managers',
        title: 'Deliver finalized student onboarding Figma specs',
        description: 'Include mobile breakpoints and accessibility annotations for engineering handoff.',
        assignee: 'Priya Patel',
        assignedEmails: sanitizeEmails([normEmail, 'priya.patel@studymedic.com', 'marcus.chen@studymedic.com']),
        taggedEmails: sanitizeEmails(['marcus.chen@studymedic.com']),
        isCollective: true,
        dueDate: addDaysISO(today, 3),
        priority: 'Medium',
        status: 'Under Review',
      },
      {
        ownerId: uid,
        ownerEmail: 'marcus.chen@studymedic.com',
        meetingId: m3Ref.id,
        meetingTitle: 'Hospital Partner — Annual SLA & Renewal Review',
        tier: 'Leadership & Managers',
        title: 'Export 90-day uptime compliance report',
        description: 'Prepare PDF summary for hospital IT governance review.',
        assignee: 'Marcus Chen',
        assignedEmails: sanitizeEmails([normEmail, 'marcus.chen@studymedic.com']),
        taggedEmails: [],
        isCollective: true,
        dueDate: today,
        priority: 'High',
        status: 'To Do / Not Started',
      },
      {
        ownerId: uid,
        ownerEmail: 'elena.vance@studymedic.com',
        meetingId: m4Ref.id,
        meetingTitle: '1:1 Leadership Check-in — Dr. Elena Vance',
        tier: 'C-Team Executive',
        title: 'Share calibrated faculty interview rubric',
        description: 'Distribute final scoring sheet to department heads.',
        assignee: 'Dr. Elena Vance',
        assignedEmails: sanitizeEmails([normEmail, 'elena.vance@studymedic.com']),
        taggedEmails: [],
        isCollective: false,
        dueDate: addDaysISO(today, 4),
        priority: 'Medium',
        status: 'Completed',
      },
    ];

    for (const act of seedActions) {
      childBatch.set(doc(collection(db, 'actionItems')), {
        ...act,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const seedDecisions: Array<Omit<Decision, 'id' | 'createdAt' | 'updatedAt'>> = [
      {
        ownerId: uid,
        meetingId: m1Ref.id,
        meetingTitle: 'Q1 Executive Roadmap & Clinical Capacity Sync',
        assignedEmails: sanitizeEmails([
          normEmail,
          'elena.vance@studymedic.com',
          'marcus.chen@studymedic.com',
          'priya.patel@studymedic.com',
        ]),
        summary: 'Prioritize automated student onboarding over third-party CRM sync in Q1',
        rationale: 'Activation drop-off occurs primarily during initial workspace setup; CRM sync follows in Q2.',
        decidedBy: 'C-Team & Engineering Leads',
        decidedDate: addDaysISO(today, -2),
        impact: 'High',
      },
      {
        ownerId: uid,
        meetingId: m4Ref.id,
        meetingTitle: '1:1 Leadership Check-in — Dr. Elena Vance',
        assignedEmails: sanitizeEmails([normEmail, 'elena.vance@studymedic.com']),
        summary: 'Adopt weekly rotating mentor shadow pairing for new academic coordinators',
        rationale: 'Shortens ramp-up time and standardizes partner escalation quality.',
        decidedBy: 'Dr. Elena Vance',
        decidedDate: addDaysISO(today, -1),
        impact: 'Medium',
      },
    ];

    for (const dec of seedDecisions) {
      childBatch.set(doc(collection(db, 'decisions')), {
        ...dec,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    childBatch.update(doc(db, 'users', uid), {
      seededDemo: true,
      updatedAt: serverTimestamp(),
    });

    await childBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meetings/seed');
  }
}
