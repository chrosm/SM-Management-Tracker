import { Timestamp } from 'firebase/firestore';

export type MeetingType = '1:1' | 'Team Sync' | 'Client' | 'Planning' | 'Retrospective' | 'Other';
export type MeetingStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';
export type PriorityLevel = 'Low' | 'Medium' | 'High';
export type ActionStatus = 'Open' | 'In Progress' | 'Done';

export const MEETING_TYPES: MeetingType[] = [
  '1:1',
  'Team Sync',
  'Client',
  'Planning',
  'Retrospective',
  'Other',
];

export const MEETING_STATUSES: MeetingStatus[] = [
  'Scheduled',
  'In Progress',
  'Completed',
  'Cancelled',
];

export const PRIORITY_LEVELS: PriorityLevel[] = ['Low', 'Medium', 'High'];
export const ACTION_STATUSES: ActionStatus[] = ['Open', 'In Progress', 'Done'];

// Blueprint Validation Constants (Synced with firebase-blueprint.json & firestore.rules)
export const LIMITS = {
  UID_MAX: 128,
  EMAIL_MAX: 254,
  DISPLAY_NAME_MAX: 100,
  MEETING_TITLE_MAX: 160,
  LOCATION_MAX: 240,
  ATTENDEES_MAX_COUNT: 20,
  ATTENDEE_NAME_MAX: 100,
  AGENDA_MAX: 4000,
  NOTES_MAX: 15000,
  DURATION_MIN: 1,
  DURATION_MAX: 480,
  ACTUAL_SECS_MAX: 86400,
  ACTION_TITLE_MAX: 200,
  ASSIGNEE_MAX: 100,
  DECISION_SUMMARY_MAX: 500,
  DECISION_RATIONALE_MAX: 2000,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  TIME_PATTERN: /^\d{2}:\d{2}$/,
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

export interface Meeting {
  id: string;
  ownerId: string;
  title: string;
  meetingType: MeetingType;
  status: MeetingStatus;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM
  durationMins: number;
  actualDurationSecs: number;
  location: string;
  attendees: string[];
  agenda: string;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ActionItem {
  id: string;
  ownerId: string;
  meetingId: string;
  meetingTitle: string;
  title: string;
  assignee: string;
  dueDate: string; // YYYY-MM-DD or ""
  priority: PriorityLevel;
  status: ActionStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Decision {
  id: string;
  ownerId: string;
  meetingId: string;
  meetingTitle: string;
  summary: string;
  rationale: string;
  decidedBy: string;
  decidedDate: string; // YYYY-MM-DD
  impact: PriorityLevel;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type WorkspaceTab = 'overview' | 'meetings' | 'actions' | 'decisions';
