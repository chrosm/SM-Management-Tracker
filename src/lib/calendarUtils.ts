/**
 * Dynamically builds a pre-filled Google Calendar event scheduler URL.
 * Strictly includes only general agenda/summary and assigned user emails
 * (never includes C-Team Confidential Notes).
 */
export interface CalendarEventInput {
  title: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM
  durationMins: number;
  location?: string;
  agenda?: string;
  notes?: string;
  assignedEmails?: string[];
  tier?: string;
}

function formatGCalLocalStamp(dateISO: string, timeHHMM: string, addMinutes = 0): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mm] = timeHHMM.split(':').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0);
  if (addMinutes > 0) {
    dt.setMinutes(dt.getMinutes() + addMinutes);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
}

export function buildGoogleCalendarUrl(input: CalendarEventInput): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(input.scheduledDate)
    ? input.scheduledDate
    : new Date().toISOString().slice(0, 10);
  const safeTime = /^\d{2}:\d{2}$/.test(input.scheduledTime) ? input.scheduledTime : '09:00';
  const duration = Math.max(5, Math.min(480, Math.round(input.durationMins || 30)));

  const startStamp = formatGCalLocalStamp(safeDate, safeTime, 0);
  const endStamp = formatGCalLocalStamp(safeDate, safeTime, duration);

  const detailSections: string[] = [];
  if (input.tier) {
    detailSections.push(`Tier: ${input.tier}`);
  }
  if (input.agenda?.trim()) {
    detailSections.push(`General Discussion Agenda:\n${input.agenda.trim()}`);
  }
  if (input.notes?.trim()) {
    detailSections.push(`General Summary:\n${input.notes.trim().slice(0, 800)}`);
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: input.title.trim() || 'StudyMEDIC Meeting',
    dates: `${startStamp}/${endStamp}`,
  });

  if (detailSections.length > 0) {
    params.set('details', detailSections.join('\n\n'));
  }
  if (input.location?.trim()) {
    params.set('location', input.location.trim());
  }

  const validEmails = (input.assignedEmails || [])
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

  if (validEmails.length > 0) {
    params.set('add', validEmails.join(','));
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
