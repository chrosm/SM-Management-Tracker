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

export const AVATAR_COLORS = [
  { label: 'Slate', hex: '#1E293B' },
  { label: 'Cobalt', hex: '#1D4ED8' },
  { label: 'Emerald', hex: '#047857' },
  { label: 'Amber', hex: '#B45309' },
  { label: 'Plum', hex: '#6D28D9' },
  { label: 'Teal', hex: '#0F766E' },
] as const;

export function normalizeActionStatus(raw: string): ActionStatus {
  const s = raw.trim().toLowerCase();
  if (s === 'completed' || s === 'done') return 'Completed';
  if (s === 'in progress' || s === 'in-progress') return 'In Progress';
  if (s === 'under review' || s === 'review') return 'Under Review';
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
  DURATION_MIN: 1,
  DURATION_MAX: 480,
  ACTUAL_SECS_MAX: 86400,
  ACTION_TITLE_MAX: 200,
  ACTION_DESC_MAX: 2000,
  ASSIGNEE_MAX: 100,
  COMMENT_MAX: 2000,
  DECISION_SUMMARY_MAX: 500,
  DECISION_RATIONALE_MAX: 2000,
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

export type WorkspaceTab = 'overview' | 'meetings' | 'collective' | 'decisions' | 'admin';
