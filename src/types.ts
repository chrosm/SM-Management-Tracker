export type Role = 'Admin' | 'C-Team' | 'Manager';

export type MeetingTier =
  | 'C-Team Executive'
  | 'Leadership & Managers'
  | 'Departmental';

export type AssignmentType = 'Individual' | 'Collective';

export type Priority = 'High' | 'Medium' | 'Low';

export type TaskStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Completed'
  | 'Overdue';

export interface UserPermissions {
  canCreateEditMinutes: boolean;
  canViewConfidential: boolean;
  canViewReportProgress: boolean;
  canReassignTasks: boolean;
}

export interface User {
  id: string;
  name: string;
  title: string;
  role: Role;
  department: string;
  crossDepartmentDashboard: boolean; // Admin-controlled override for C-Team
  supervisedUserIds: string[]; // Managers mapped under this user's supervision
  permissions: UserPermissions;
}

export interface Meeting {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  tier: MeetingTier;
  createdByUserId: string;
  assignedUserIds: string[]; // Explicit access list
  generalSummary: string;
  cTeamConfidentialNotes: string; // Strictly Admin & assigned C-Team
  adminOnlyNotes: string; // Strictly Admin only
  updatedAt: string;
}

export interface ActionItem {
  id: string;
  description: string;
  meetingId: string;
  assignmentType: AssignmentType;
  assignedUserIds: string[];
  priority: Priority;
  dueDate: string; // YYYY-MM-DD
  status: TaskStatus;
  updatedAt: string;
}

export type AppView = 'dashboard' | 'meetings' | 'tasks' | 'admin';

export type TaskTab = 'my' | 'individual' | 'collective';
