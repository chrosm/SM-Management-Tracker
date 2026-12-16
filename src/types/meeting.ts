import { Timestamp } from 'firebase/firestore';

export type UserRole = 'Admin' | 'C-Team' | 'Manager';
export type MeetingType = '1:1' | 'Team Sync' | 'Client' | 'Planning' | 'Retrospective' | 'Other';
export type MeetingTier = 'C-Team Executive' | 'Leadership & Managers' | 'Departmental';
export type MeetingStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';
export type PriorityLevel = 'Low' | 'Medium' | 'High';
export type ActionStatus =
  | 'To Do / Not Started'
  | 'In Progress'
  | 'Under Review'
  | 'Completed';

export type CalendarEventType = 'Meeting' | 'Deadline' | 'Reminder' | 'Event';
export type ExpenseCategory = 'Office' | 'Meeting' | 'Event' | 'Software' | 'Other';
export type ExpenseStatus = 'Pending' | 'Submitted' | 'Approved' | 'Paid' | 'Rejected';

export const USER_ROLES: UserRole[] = ['Admin', 'C-Team', 'Manager'];

export const MEETING_TYPES: MeetingType[] = [
  '1:1',
  'Team Sync',
  'Client',
  'Planning',
  'Retrospective',
  'Other',
];

export const MEETING_TIERS: MeetingTier[] = [
  'C-Team Executive',
  'Leadership & Managers',
  'Departmental',
];

export const MEETING_STATUSES: MeetingStatus[] = [
  'Scheduled',
  'In Progress',
  'Completed',
  'Cancelled',
];

export const PRIORITY_LEVELS: PriorityLevel[] = ['Low', 'Medium', 'High'];

export const ACTION_STATUSES: ActionStatus[] = [
  'To Do / Not Started',
  'In Progress',
  'Under Review',
  'Completed',
];

export const CALENDAR_EVENT_TYPES: CalendarEventType[] = [
  'Meeting',
  'Deadline',
  'Reminder',
  'Event',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Office',
  'Meeting',
  'Event',
  'Software',
  'Other',
];

export const EXPENSE_STATUSES: ExpenseStatus[] = [
  'Pending',
  'Submitted',
  'Approved',
  'Paid',
  'Rejected',
];

export const AVATAR_COLORS = [
  { label: 'Plum', hex: '#6836D9' },
  { label: 'Mint', hex: '#065C48' },
  { label: 'Slate', hex: '#271C3B' },
  { label: 'Berry', hex: '#892154' },
  { label: 'Amber', hex: '#83380C' },
  { label: 'Teal', hex: '#20B995' },
] as const;

export function normalizeActionStatus(raw: string): ActionStatus {
  const s = raw.trim().toLowerCase();
  if (s === 'completed' || s === 'done') return 'Completed';
  if (s === 'in progress' || s === 'in-progress') return 'In Progress';
  if (s === 'under review' || s === 'review' || s === 'follow-up stage') return 'Under Review';
  return 'To Do / Not Started';
}

// Blueprint Validation Constants (Synced with firebase-blueprint.json & firestore.rules)
export const LIMITS = {
  UID_MAX: 128,
  EMAIL_MAX: 254,
  DISPLAY_NAME_MAX: 100,
  DEPARTMENT_MAX: 100,
  DESIGNATION_MAX: 100,
  PHONE_SLACK_MAX: 100,
  MEETING_TITLE_MAX: 160,
  LOCATION_MAX: 240,
  ATTENDEES_MAX_COUNT: 20,
  ASSIGNED_EMAILS_MAX: 20,
  DIRECT_REPORTS_MAX: 50,
  ATTENDEE_NAME_MAX: 100,
  AGENDA_MAX: 4000,
  NOTES_MAX: 15000,
  WORD_NAME_MAX: 200,
  DURATION_MIN: 1,
  DURATION_MAX: 480,
  ACTUAL_SECS_MAX: 86400,
  ACTION_TITLE_MAX: 200,
  ACTION_DESC_MAX: 2000,
  ASSIGNEE_MAX: 100,
  FOLLOWUP_DATES_MAX: 20,
  COMMENT_MAX: 2000,
  DECISION_SUMMARY_MAX: 500,
  DECISION_RATIONALE_MAX: 2000,
  EXPENSE_AMOUNT_MAX: 40,
  STAKEHOLDER_NAME_MAX: 120,
  STAKEHOLDER_ROLE_MAX: 120,
  STAKEHOLDER_PHONE_MAX: 60,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  TIME_PATTERN: /^\d{2}:\d{2}$/,
  EMAIL_PATTERN: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  defaultDurationMins: number;
  seededDemo: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DirectoryUser {
  id: string;
  uid: string;
  fullName: string;
  email: string;
  role: UserRole;
  department: string;
  designation: string;
  phoneOrSlack: string;
  avatarColor: string;
  canCreateMeetings: boolean;
  canViewCTeamConfidential: boolean;
  assignedDirectReports: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Meeting {
  id: string;
  ownerId: string;
  ownerEmail: string;
  title: string;
  meetingType: MeetingType;
  tier: MeetingTier;
  status: MeetingStatus;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM
  durationMins: number;
  actualDurationSecs: number;
  location: string;
  attendees: string[];
  assignedEmails: string[];
  agenda: string;
  notes: string;
  wordKey?: string;
  wordName?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ConfidentialMeetingNotes {
  confidentialNotes: string;
  updatedByEmail: string;
  updatedAt: Timestamp | null;
}

export interface ActionItem {
  id: string;
  ownerId: string;
  ownerEmail: string;
  meetingId: string;
  meetingTitle: string;
  tier: MeetingTier;
  title: string;
  description: string;
  assignee: string;
  assignedEmails: string[];
  taggedEmails: string[];
  isCollective: boolean;
  dueDate: string; // YYYY-MM-DD or ""
  priority: PriorityLevel;
  status: ActionStatus;
  followupDates?: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface TaskComment {
  id: string;
  authorUid: string;
  authorName: string;
  authorEmail: string;
  authorRole: UserRole;
  body: string;
  mentions: string[];
  type: 'comment' | 'status_change';
  createdAt: Timestamp | null;
}

export interface AppNotification {
  id: string;
  recipientEmail: string;
  senderUid: string;
  senderName: string;
  senderEmail: string;
  taskId: string;
  taskTitle: string;
  message: string;
  read: boolean;
  createdAt: Timestamp | null;
}

export interface Decision {
  id: string;
  ownerId: string;
  meetingId: string;
  meetingTitle: string;
  assignedEmails: string[];
  summary: string;
  rationale: string;
  decidedBy: string;
  decidedDate: string; // YYYY-MM-DD
  impact: PriorityLevel;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CalendarEvent {
  id: string;
  ownerId: string;
  ownerEmail: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  eventType: CalendarEventType;
  notes: string;
  assignedEmails: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ExpenseItem {
  id: string;
  ownerId: string;
  ownerEmail: string;
  title: string;
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD or ""
  amount: string;
  status: ExpenseStatus;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DepartmentPulse {
  id: string;
  ownerId: string;
  name: string;
  coverage: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Stakeholder {
  id: string;
  ownerId: string;
  name: string;
  role: string;
  department: string;
  email: string;
  phone: string;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type WorkspaceTab =
  | 'overview'
  | 'meetings'
  | 'collective'
  | 'yearCalendar'
  | 'decisions'
  | 'stakeholders'
  | 'expenses'
  | 'ai'
  | 'admin';
