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
import {
  ActionItem,
  ActionStatus,
  Decision,
  LIMITS,
  Meeting,
  MeetingStatus,
  MeetingType,
  PriorityLevel,
  UserProfile,
} from '../types/meeting';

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
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Workspace User')
      .trim()
      .slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Workspace User';
    const email = (user.email || 'user@example.com').trim().slice(0, LIMITS.EMAIL_MAX);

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

export async function updateUserDefaultDuration(uid: string, defaultDurationMins: number) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      defaultDurationMins: clampInt(defaultDurationMins, 5, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface MeetingInput {
  title: string;
  meetingType: MeetingType;
  status: MeetingStatus;
  scheduledDate: string;
  scheduledTime: string;
  durationMins: number;
  actualDurationSecs?: number;
  location: string;
  attendees: string[];
  agenda: string;
  notes: string;
}

export async function createMeeting(uid: string, input: MeetingInput): Promise<string> {
  const path = 'meetings';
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
    const docRef = await addDoc(collection(db, path), {
      ownerId: uid,
      title,
      meetingType: input.meetingType,
      status: input.status,
      scheduledDate,
      scheduledTime,
      durationMins: clampInt(input.durationMins, LIMITS.DURATION_MIN, LIMITS.DURATION_MAX),
      actualDurationSecs: clampInt(input.actualDurationSecs ?? 0, 0, LIMITS.ACTUAL_SECS_MAX),
      location: input.location.trim().slice(0, LIMITS.LOCATION_MAX),
      attendees: sanitizeAttendees(input.attendees),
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
      status: input.status,
      scheduledDate,
      scheduledTime,
      durationMins: clampInt(input.durationMins, LIMITS.DURATION_MIN, LIMITS.DURATION_MAX),
      actualDurationSecs: clampInt(input.actualDurationSecs ?? 0, 0, LIMITS.ACTUAL_SECS_MAX),
      location: input.location.trim().slice(0, LIMITS.LOCATION_MAX),
      attendees: sanitizeAttendees(input.attendees),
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

export interface ActionItemInput {
  meetingId: string;
  meetingTitle: string;
  title: string;
  assignee: string;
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

  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      meetingId: input.meetingId.trim().slice(0, LIMITS.UID_MAX),
      meetingTitle: input.meetingTitle.trim().slice(0, LIMITS.MEETING_TITLE_MAX),
      title,
      assignee,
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
  status: ActionStatus
): Promise<void> {
  const path = `actionItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'actionItems', itemId), {
      status,
      updatedAt: serverTimestamp(),
    });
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

  try {
    await updateDoc(doc(db, 'actionItems', itemId), {
      meetingId: input.meetingId.trim().slice(0, LIMITS.UID_MAX),
      meetingTitle: input.meetingTitle.trim().slice(0, LIMITS.MEETING_TITLE_MAX),
      title,
      assignee,
      dueDate,
      priority: input.priority,
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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

export interface DecisionInput {
  meetingId: string;
  meetingTitle: string;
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

export async function seedDemoWorkspace(uid: string, displayName: string): Promise<void> {
  const today = getTodayISO();
  const userShort = displayName.split(' ')[0] || 'Alex';

  const meetingsBatch = writeBatch(db);
  const m1Ref = doc(collection(db, 'meetings'));
  const m2Ref = doc(collection(db, 'meetings'));
  const m3Ref = doc(collection(db, 'meetings'));
  const m4Ref = doc(collection(db, 'meetings'));
  const m5Ref = doc(collection(db, 'meetings'));

  const seedMeetings: Array<{ ref: typeof m1Ref; data: Omit<Meeting, 'id' | 'createdAt' | 'updatedAt'> }> = [
    {
      ref: m1Ref,
      data: {
        ownerId: uid,
        title: 'Q1 Product Roadmap & Capacity Sync',
        meetingType: 'Planning',
        status: 'Completed',
        scheduledDate: addDaysISO(today, -2),
        scheduledTime: '10:00',
        durationMins: 60,
        actualDurationSecs: 3420,
        location: 'Boardroom A / Google Meet',
        attendees: [userShort, 'Elena Vance', 'Marcus Chen', 'Priya Patel'],
        agenda: '1. Review Q4 delivery velocity\n2. Lock Q1 top 3 engineering commitments\n3. Confirm design QA handoff dates',
        notes: 'Agreed to prioritize onboarding automation and latency reduction before expanding integration connectors. Design freezes for billing module on Jan 12.',
      },
    },
    {
      ref: m2Ref,
      data: {
        ownerId: uid,
        title: 'Weekly Engineering & Design Standup',
        meetingType: 'Team Sync',
        status: 'Scheduled',
        scheduledDate: today,
        scheduledTime: '11:00',
        durationMins: 30,
        actualDurationSecs: 0,
        location: 'Google Meet',
        attendees: [userShort, 'Marcus Chen', 'Samira Al-Mansoor'],
        agenda: '1. Sprint blockers check-in\n2. Release candidate sign-off\n3. Mobile responsive QA review',
        notes: '',
      },
    },
    {
      ref: m3Ref,
      data: {
        ownerId: uid,
        title: 'Northstar Logistics — Renewal & SLA Review',
        meetingType: 'Client',
        status: 'Scheduled',
        scheduledDate: today,
        scheduledTime: '14:30',
        durationMins: 45,
        actualDurationSecs: 0,
        location: 'Zoom Link #412',
        attendees: [userShort, 'David Kowalski', 'Hannah Lindqvist'],
        agenda: '1. Q4 uptime & SLA metrics walkthrough\n2. Multi-region rollout timeline\n3. Enterprise seat expansion proposal',
        notes: '',
      },
    },
    {
      ref: m4Ref,
      data: {
        ownerId: uid,
        title: '1:1 Check-in — Elena Vance',
        meetingType: '1:1',
        status: 'Completed',
        scheduledDate: addDaysISO(today, -1),
        scheduledTime: '15:00',
        durationMins: 30,
        actualDurationSecs: 1680,
        location: 'Room 304',
        attendees: [userShort, 'Elena Vance'],
        agenda: '1. Platform reliability backlog\n2. Team hiring loop feedback\n3. Q1 mentorship goals',
        notes: 'Elena will lead the staff engineer interview rubric calibration next week. Discussed reducing on-call handoff friction.',
      },
    },
    {
      ref: m5Ref,
      data: {
        ownerId: uid,
        title: 'Release 4.2 Post-Launch Retrospective',
        meetingType: 'Retrospective',
        status: 'Scheduled',
        scheduledDate: addDaysISO(today, 2),
        scheduledTime: '16:00',
        durationMins: 45,
        actualDurationSecs: 0,
        location: 'Main Studio / Meet',
        attendees: [userShort, 'Elena Vance', 'Marcus Chen', 'Priya Patel', 'Samira Al-Mansoor'],
        agenda: '1. What shipped smoothly\n2. Where staging parity fell short\n3. Concrete CI guardrails for next cycle',
        notes: '',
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
    // Commit parent meetings first so security rules ownsMeeting() resolves cleanly
    await meetingsBatch.commit();

    const childBatch = writeBatch(db);
    const seedActions: Array<Omit<ActionItem, 'id' | 'createdAt' | 'updatedAt'>> = [
      {
        ownerId: uid,
        meetingId: m1Ref.id,
        meetingTitle: 'Q1 Product Roadmap & Capacity Sync',
        title: 'Publish finalized Q1 engineering capacity brief',
        assignee: userShort,
        dueDate: addDaysISO(today, 1),
        priority: 'High',
        status: 'In Progress',
      },
      {
        ownerId: uid,
        meetingId: m1Ref.id,
        meetingTitle: 'Q1 Product Roadmap & Capacity Sync',
        title: 'Deliver finalized billing module Figma specs',
        assignee: 'Priya Patel',
        dueDate: addDaysISO(today, 3),
        priority: 'Medium',
        status: 'Open',
      },
      {
        ownerId: uid,
        meetingId: m3Ref.id,
        meetingTitle: 'Northstar Logistics — Renewal & SLA Review',
        title: 'Export 90-day uptime compliance report for Northstar',
        assignee: 'Marcus Chen',
        dueDate: today,
        priority: 'High',
        status: 'Open',
      },
      {
        ownerId: uid,
        meetingId: m4Ref.id,
        meetingTitle: '1:1 Check-in — Elena Vance',
        title: 'Share calibrated interview rubric with hiring panel',
        assignee: 'Elena Vance',
        dueDate: addDaysISO(today, 4),
        priority: 'Medium',
        status: 'Open',
      },
      {
        ownerId: uid,
        meetingId: m1Ref.id,
        meetingTitle: 'Q1 Product Roadmap & Capacity Sync',
        title: 'Audit API rate-limit telemetry before onboarding launch',
        assignee: 'Marcus Chen',
        dueDate: addDaysISO(today, -1),
        priority: 'Low',
        status: 'Done',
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
        meetingTitle: 'Q1 Product Roadmap & Capacity Sync',
        summary: 'Prioritize automated onboarding flow over third-party CRM sync in Q1',
        rationale: 'Customer activation drop-off occurs primarily during initial workspace setup; CRM sync can follow in Q2.',
        decidedBy: 'Product & Engineering Leads',
        decidedDate: addDaysISO(today, -2),
        impact: 'High',
      },
      {
        ownerId: uid,
        meetingId: m4Ref.id,
        meetingTitle: '1:1 Check-in — Elena Vance',
        summary: 'Adopt weekly rotating on-call shadow pairing for new platform hires',
        rationale: 'Reduces escalation anxiety and cuts mean-time-to-triage during evening incidents.',
        decidedBy: 'Elena Vance',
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
