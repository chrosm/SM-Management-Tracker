import * as XLSX from 'xlsx';
import {
  ActionStatus,
  LIMITS,
  MEETING_TIERS,
  MeetingTier,
  normalizeActionStatus,
  PRIORITY_LEVELS,
  PriorityLevel,
  USER_ROLES,
  UserRole,
} from '../types/meeting';
import { getTodayISO } from './dateUtils';

function parseBoolYesNo(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '').trim().toLowerCase();
  if (['yes', 'true', '1', 'y'].includes(s)) return true;
  if (['no', 'false', '0', 'n'].includes(s)) return false;
  return fallback;
}

function parseEmailList(val: unknown, maxCount: number): { emails: string[]; invalid: string[] } {
  const raw = String(val ?? '')
    .split(/[,;\n]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const unique = Array.from(new Set(raw)).slice(0, maxCount);
  const emails: string[] = [];
  const invalid: string[] = [];
  for (const em of unique) {
    if (LIMITS.EMAIL_PATTERN.test(em) && em.length <= LIMITS.EMAIL_MAX) {
      emails.push(em);
    } else {
      invalid.push(em);
    }
  }
  return { emails, invalid };
}

function normalizeSpreadsheetDate(val: unknown): string {
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(val ?? '').trim();
  if (LIMITS.DATE_PATTERN.test(str)) return str;
  const parsedDate = new Date(str);
  if (!Number.isNaN(parsedDate.getTime()) && str.length >= 6) {
    return `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}`;
  }
  return '';
}

function triggerWorkbookDownload(wb: XLSX.WorkBook, filename: string, format: 'xlsx' | 'csv') {
  if (format === 'csv') {
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const csv = XLSX.utils.sheet_to_csv(firstSheet);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

// ── Module 2: Bulk User & Access Control Template + Parser ────────────────────

export interface ParsedUserRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  fullName: string;
  email: string;
  role: UserRole;
  department: string;
  canCreateMeetings: boolean;
  canViewCTeamConfidential: boolean;
  assignedDirectReports: string[];
}

export function downloadUserTemplate(format: 'xlsx' | 'csv') {
  const rows = [
    {
      'Full Name': 'Dr. Elena Vance',
      Email: 'elena.vance@studymedic.com',
      Role: 'C-Team',
      Department: 'Academic Operations',
      CanCreateMeetings: 'Yes',
      CanViewCTeamConfidential: 'Yes',
      AssignedDirectReports: 'marcus.chen@studymedic.com, priya.patel@studymedic.com',
    },
    {
      'Full Name': 'Marcus Chen',
      Email: 'marcus.chen@studymedic.com',
      Role: 'Manager',
      Department: 'Product & Engineering',
      CanCreateMeetings: 'Yes',
      CanViewCTeamConfidential: 'No',
      AssignedDirectReports: '',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Users');
  triggerWorkbookDownload(wb, 'StudyMEDIC_Users_Access_Template', format);
}

export async function parseUserSpreadsheet(file: File): Promise<ParsedUserRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
    defval: '',
  });

  return rawRows.map((row, idx) => {
    const errors: string[] = [];
    const getCol = (names: string[]) => {
      for (const n of names) {
        const matchKey = Object.keys(row).find(
          (k) => k.trim().toLowerCase() === n.toLowerCase()
        );
        if (matchKey !== undefined) return row[matchKey];
      }
      return '';
    };

    const fullName = String(getCol(['Full Name', 'FullName', 'Name'])).trim().slice(0, LIMITS.DISPLAY_NAME_MAX);
    const email = String(getCol(['Email', 'Email Address'])).trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
    const rawRole = String(getCol(['Role'])).trim();
    const department = String(getCol(['Department'])).trim().slice(0, LIMITS.DEPARTMENT_MAX);
    const canCreateMeetings = parseBoolYesNo(getCol(['CanCreateMeetings', 'Can Create Meetings']), true);
    const canViewCTeamConfidential = parseBoolYesNo(
      getCol(['CanViewCTeamConfidential', 'Can View C-Team Confidential']),
      false
    );
    const reportsParsed = parseEmailList(
      getCol(['AssignedDirectReports', 'Assigned Direct Reports']),
      LIMITS.DIRECT_REPORTS_MAX
    );

    if (!fullName) errors.push('Missing Full Name');
    if (!LIMITS.EMAIL_PATTERN.test(email)) errors.push('Invalid Email');

    const matchedRole = USER_ROLES.find((r) => r.toLowerCase() === rawRole.toLowerCase());
    if (!matchedRole) errors.push(`Invalid Role "${rawRole || 'blank'}" (expected Admin, C-Team, or Manager)`);

    if (reportsParsed.invalid.length > 0) {
      errors.push(`Invalid direct report email(s): ${reportsParsed.invalid.join(', ')}`);
    }

    return {
      rowNumber: idx + 2,
      valid: errors.length === 0,
      errors,
      fullName: fullName || 'Unnamed User',
      email,
      role: matchedRole || 'Manager',
      department,
      canCreateMeetings,
      canViewCTeamConfidential,
      assignedDirectReports: reportsParsed.emails,
    };
  });
}

// ── Module 3: Historical Meetings & Tasks Template + Parser ───────────────────

export interface ParsedHistoricalRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  meetingTitle: string;
  date: string;
  tier: MeetingTier;
  assignedUserEmails: string[];
  generalSummary: string;
  taskDescription: string;
  taskOwnerEmail: string;
  priority: PriorityLevel;
  dueDate: string;
  status: ActionStatus;
}

export function downloadHistoricalTemplate(format: 'xlsx' | 'csv') {
  const today = getTodayISO();
  const rows = [
    {
      'Meeting Title': 'Q1 Executive Curriculum Alignment',
      Date: today,
      Tier: 'C-Team Executive',
      'Assigned User Emails': 'chro@studymedic.com, elena.vance@studymedic.com',
      'General Summary': 'Reviewed Q1 clinical cohort capacity and finalized partner onboarding cadence.',
      'Task Description': 'Publish finalized cohort capacity sheet for academic leads',
      'Task Owner Email': 'elena.vance@studymedic.com',
      Priority: 'High',
      'Due Date': today,
      Status: 'In Progress',
    },
    {
      'Meeting Title': 'Q1 Executive Curriculum Alignment',
      Date: today,
      Tier: 'C-Team Executive',
      'Assigned User Emails': 'chro@studymedic.com, elena.vance@studymedic.com',
      'General Summary': 'Reviewed Q1 clinical cohort capacity and finalized partner onboarding cadence.',
      'Task Description': 'Confirm faculty orientation schedule with regional leads',
      'Task Owner Email': 'chro@studymedic.com',
      Priority: 'Medium',
      'Due Date': today,
      Status: 'To Do / Not Started',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'MeetingsAndTasks');
  triggerWorkbookDownload(wb, 'StudyMEDIC_Historical_Meetings_Tasks_Template', format);
}

export async function parseHistoricalSpreadsheet(file: File): Promise<ParsedHistoricalRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
    defval: '',
  });

  return rawRows.map((row, idx) => {
    const errors: string[] = [];
    const getCol = (names: string[]) => {
      for (const n of names) {
        const matchKey = Object.keys(row).find(
          (k) => k.trim().toLowerCase() === n.toLowerCase()
        );
        if (matchKey !== undefined) return row[matchKey];
      }
      return '';
    };

    const meetingTitle = String(getCol(['Meeting Title', 'Title'])).trim().slice(0, LIMITS.MEETING_TITLE_MAX);
    const date = normalizeSpreadsheetDate(getCol(['Date', 'Meeting Date']));
    const rawTier = String(getCol(['Tier', 'Meeting Tier'])).trim();
    const assignedParsed = parseEmailList(
      getCol(['Assigned User Emails', 'Assigned Emails']),
      LIMITS.ASSIGNED_EMAILS_MAX
    );
    const generalSummary = String(getCol(['General Summary', 'Summary'])).trim().slice(0, LIMITS.NOTES_MAX);
    const taskDescription = String(getCol(['Task Description', 'Task'])).trim().slice(0, LIMITS.ACTION_TITLE_MAX);
    const taskOwnerEmail = String(getCol(['Task Owner Email', 'Owner Email'])).trim().toLowerCase();
    const rawPriority = String(getCol(['Priority'])).trim();
    const dueDate = normalizeSpreadsheetDate(getCol(['Due Date']));
    const rawStatus = String(getCol(['Status'])).trim();

    if (!meetingTitle) errors.push('Missing Meeting Title');
    if (!date) errors.push('Invalid Date (use YYYY-MM-DD)');

    const matchedTier = MEETING_TIERS.find((t) => t.toLowerCase() === rawTier.toLowerCase());
    if (!matchedTier) {
      errors.push(`Invalid Tier "${rawTier || 'blank'}"`);
    }
    if (assignedParsed.invalid.length > 0) {
      errors.push(`Invalid assigned email(s): ${assignedParsed.invalid.join(', ')}`);
    }
    if (taskDescription && taskOwnerEmail && !LIMITS.EMAIL_PATTERN.test(taskOwnerEmail)) {
      errors.push(`Invalid Task Owner Email "${taskOwnerEmail}"`);
    }

    const matchedPriority = PRIORITY_LEVELS.find((p) => p.toLowerCase() === rawPriority.toLowerCase()) || 'Medium';

    return {
      rowNumber: idx + 2,
      valid: errors.length === 0,
      errors,
      meetingTitle: meetingTitle || 'Imported Meeting',
      date: date || getTodayISO(),
      tier: matchedTier || 'Departmental',
      assignedUserEmails: assignedParsed.emails,
      generalSummary,
      taskDescription,
      taskOwnerEmail,
      priority: matchedPriority,
      dueDate,
      status: normalizeActionStatus(rawStatus),
    };
  });
}
