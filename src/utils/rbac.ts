import { ActionItem, Meeting, User } from '../types';

/**
 * Strict Assignment-Based RBAC Engine
 *
 * Core Rule: No user (including C-Team and Managers) automatically sees every
 * meeting or task just because of their title. Access requires explicit
 * assignment or an explicit Admin-granted override (crossDepartmentDashboard
 * for C-Team, or supervisedUserIds + canViewReportProgress).
 */

export function isAdmin(user: User): boolean {
  return user.role === 'Admin';
}

export function canAccessMeeting(user: User, meeting: Meeting): boolean {
  if (user.role === 'Admin') return true;
  if (meeting.assignedUserIds.includes(user.id)) return true;

  // C-Team with Cross-Department Dashboard Visibility can view non-executive
  // cross-department meetings, while unshared C-Team Executive meetings remain strict.
  if (
    user.role === 'C-Team' &&
    user.crossDepartmentDashboard &&
    meeting.tier !== 'C-Team Executive'
  ) {
    return true;
  }

  return false;
}

export function getVisibleMeetings(user: User, meetings: Meeting[]): Meeting[] {
  return meetings.filter((m) => canAccessMeeting(user, m));
}

export function canViewConfidentialNotes(user: User, meeting: Meeting): boolean {
  // Strictly prohibited for Managers regardless of any flag
  if (user.role === 'Manager') return false;
  if (user.role === 'Admin') return true;

  // C-Team can view confidential notes only if permission enabled AND explicitly assigned
  return (
    user.role === 'C-Team' &&
    user.permissions.canViewConfidential &&
    meeting.assignedUserIds.includes(user.id)
  );
}

export function canViewAdminNotes(user: User): boolean {
  return user.role === 'Admin';
}

export function canEditMeeting(user: User, meeting: Meeting): boolean {
  if (user.role === 'Admin') return true;
  return user.permissions.canCreateEditMinutes && canAccessMeeting(user, meeting);
}

export function canCreateMeeting(user: User): boolean {
  if (user.role === 'Admin') return true;
  return user.permissions.canCreateEditMinutes;
}

export function canAccessTask(user: User, task: ActionItem): boolean {
  if (user.role === 'Admin') return true;

  // Direct assignment
  if (task.assignedUserIds.includes(user.id)) return true;

  // Supervision mapping (Admin Panel: supervisedUserIds + canViewReportProgress)
  if (
    user.permissions.canViewReportProgress &&
    task.assignedUserIds.some((uid) => user.supervisedUserIds.includes(uid))
  ) {
    return true;
  }

  // C-Team Cross-Department Dashboard Visibility override
  if (user.role === 'C-Team' && user.crossDepartmentDashboard) {
    return true;
  }

  return false;
}

export function getVisibleTasks(user: User, tasks: ActionItem[]): ActionItem[] {
  return tasks.filter((t) => canAccessTask(user, t));
}

export function canUpdateTaskStatus(user: User, task: ActionItem): boolean {
  if (user.role === 'Admin') return true;
  if (!canAccessTask(user, task)) return false;
  return user.permissions.canReassignTasks;
}

export function canReassignTask(user: User, task: ActionItem): boolean {
  if (user.role === 'Admin') return true;
  if (!canAccessTask(user, task)) return false;
  if (!user.permissions.canReassignTasks) return false;
  return (
    user.role === 'C-Team' ||
    user.permissions.canViewReportProgress ||
    task.assignedUserIds.includes(user.id)
  );
}

export function getVisibleManagersForAnalytics(
  user: User,
  users: User[]
): User[] {
  const managers = users.filter((u) => u.role === 'Manager');

  if (user.role === 'Admin') return managers;
  if (user.role === 'C-Team' && user.crossDepartmentDashboard) return managers;

  return managers.filter((mgr) => {
    if (mgr.id === user.id) return true;
    if (
      user.permissions.canViewReportProgress &&
      user.supervisedUserIds.includes(mgr.id)
    ) {
      return true;
    }
    return false;
  });
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportCsvReport(
  user: User,
  visibleMeetings: Meeting[],
  visibleTasks: ActionItem[],
  users: User[]
): void {
  const userMap = new Map(users.map((u) => [u.id, u.name]));
  const meetingMap = new Map(visibleMeetings.map((m) => [m.id, m]));

  const rows: string[][] = [
    [
      'Report Generated For',
      `${user.name} (${user.role})`,
      'Export Timestamp',
      new Date().toISOString(),
    ],
    [],
    ['--- ACCESSIBLE MEETINGS ---'],
    [
      'Meeting ID',
      'Date',
      'Title',
      'Tier',
      'Assigned Users',
      'General Discussion Summary',
      'C-Team Confidential Notes',
    ],
  ];

  for (const m of visibleMeetings) {
    const attendees = m.assignedUserIds
      .map((id) => userMap.get(id) ?? id)
      .join('; ');
    const confidential = canViewConfidentialNotes(user, m)
      ? m.cTeamConfidentialNotes
      : '[Restricted]';
    rows.push([
      m.id,
      m.date,
      m.title,
      m.tier,
      attendees,
      m.generalSummary,
      confidential,
    ]);
  }

  rows.push([]);
  rows.push(['--- ACCESSIBLE ACTION ITEMS ---']);
  rows.push([
    'Task ID',
    'Description',
    'Linked Meeting',
    'Assignment Type',
    'Assigned Users',
    'Priority',
    'Due Date',
    'Status',
  ]);

  for (const t of visibleTasks) {
    const linkedMeeting = meetingMap.get(t.meetingId)?.title ?? t.meetingId;
    const assignees = t.assignedUserIds
      .map((id) => userMap.get(id) ?? id)
      .join('; ');
    rows.push([
      t.id,
      t.description,
      linkedMeeting,
      t.assignmentType,
      assignees,
      t.priority,
      t.dueDate,
      t.status,
    ]);
  }

  const csvContent = rows
    .map((r) => r.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const slug = user.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  link.setAttribute('download', `executive-tracker-${slug}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
