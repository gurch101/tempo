export const CALENDAR_COLORS = [
  "#ec5f3e", "#6558d3", "#16a085", "#d6941f", "#3976b8", "#d94f8a",
  "#69a82f", "#8b5cf6", "#00a6b2", "#b24b3f", "#6f7d95", "#c15d15"
] as const;

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const SHORT_WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export type CalendarAuditAction =
  | "created"
  | "updated"
  | "moved"
  | "resized"
  | "deleted"
  | "completed"
  | "uncompleted"
  | "note_updated";

export interface CalendarTask {
  id: number;
  title: string;
  weekday: number;
  startMinutes: number;
  durationMinutes: number;
  color: string;
  completed: boolean;
  completedAt: number | null;
  note: string;
  updatedAt: number;
  elapsed: boolean;
}

export interface CalendarTimelineTaskEntry {
  id: number;
  taskId: number | null;
  weekStart: string;
  taskDate: string;
  title: string;
  startMinutes: number;
  durationMinutes: number;
  color: string;
  completed: boolean;
  completedAt: number | null;
  note: string;
  updatedAt: number;
}

export interface CalendarAuditEntry {
  id: number;
  taskId: number | null;
  action: CalendarAuditAction;
  taskTitle: string;
  taskDate: string;
  summary: string;
  details: Record<string, unknown>;
  createdAt: number;
}

interface CalendarTaskRow {
  id: number;
  title: string;
  weekday: number;
  start_minutes: number;
  duration_minutes: number;
  color: string;
  updated_at: number;
  completed?: number | null;
  completed_at?: number | null;
  note?: string | null;
}

interface CalendarTaskEntryRow {
  id: number;
  task_id: number | null;
  week_start: string;
  task_date: string;
  task_title: string;
  start_minutes: number;
  duration_minutes: number;
  color: string;
  completed: number;
  completed_at: number | null;
  note: string;
  updated_at: number;
}

interface CalendarAuditRow {
  id: number;
  task_id: number | null;
  action: CalendarAuditAction;
  task_title: string;
  task_date: string;
  summary: string;
  details_json: string;
  created_at: number;
}

export class CalendarValidationError extends Error {
  readonly fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();
const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC"
});

const monthDayYearFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC"
});

function dateTimeFormatter(timeZone: string) {
  let formatter = dateTimeFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    });
    dateTimeFormatters.set(timeZone, formatter);
  }
  return formatter;
}

export function localDateTimeInfo(epochMs: number, timeZone: string) {
  const parts = dateTimeFormatter(timeZone).formatToParts(epochMs);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value || "";
  const weekdays: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: weekdays[get("weekday")] ?? 0,
    minutes: hour * 60 + minute
  };
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function weekStartForDateKey(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  const weekday = date.getUTCDay();
  return addDaysToDateKey(dateKey, -weekday);
}

export function currentWeekContext(nowMs: number, timeZone: string) {
  const now = localDateTimeInfo(nowMs, timeZone);
  const weekStart = weekStartForDateKey(now.date);
  return { ...now, weekStart };
}

export function dateForWeekdayInWeek(weekStart: string, weekday: number): string {
  return addDaysToDateKey(weekStart, weekday);
}

export function isWeekdayTaskElapsed(
  weekday: number,
  startMinutes: number,
  durationMinutes: number,
  nowMs: number,
  timeZone: string
): boolean {
  const now = localDateTimeInfo(nowMs, timeZone);
  if (weekday < now.weekday) return true;
  if (weekday > now.weekday) return false;
  return startMinutes + durationMinutes <= now.minutes;
}

export function formatMinutesLabel(minutes: number): string {
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function formatTimeRange(startMinutes: number, durationMinutes: number): string {
  return `${formatMinutesLabel(startMinutes)}–${formatMinutesLabel(startMinutes + durationMinutes)}`;
}

export function formatDurationLabel(durationMinutes: number): string {
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  if (hours && minutes) return `${hours}h ${minutes}m`;
  if (hours) return `${hours}h`;
  return `${minutes}m`;
}

export function formatSpecificDateLabel(dateKey: string): string {
  return shortDateFormatter.format(new Date(`${dateKey}T12:00:00.000Z`));
}

export function formatMonthDayYearLabel(dateKey: string): string {
  return monthDayYearFormatter.format(new Date(`${dateKey}T12:00:00.000Z`));
}

function normalizeWeekOffset(value: unknown): number {
  if (value === undefined || value === null || value === "") return 0;
  const offset = Number(value);
  if (!Number.isInteger(offset) || offset > 0 || offset < -52) {
    throw new CalendarValidationError("Choose the current week or a previous week.", {
      weekOffset: "Use 0 for this week or a negative integer for previous weeks."
    });
  }
  return offset;
}

function normalizeWeekdays(weekdaysInput: unknown, fallbackWeekday?: unknown): number[] {
  const rawList = Array.isArray(weekdaysInput)
    ? weekdaysInput
    : fallbackWeekday !== undefined
      ? [fallbackWeekday]
      : [];
  const unique = new Set<number>();
  for (const item of rawList) {
    const day = Number(item);
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      throw new CalendarValidationError("Choose valid days from Sunday to Saturday.", {
        weekdays: "Choose at least one day from Sunday to Saturday."
      });
    }
    unique.add(day);
  }
  const sorted = [...unique].sort((a, b) => a - b);
  if (!sorted.length) {
    throw new CalendarValidationError("Select at least one day of the week.", {
      weekdays: "Choose at least one day from Sunday to Saturday."
    });
  }
  return sorted;
}

function mapTaskRow(row: CalendarTaskRow, nowMs: number, timeZone: string, weekOffset = 0): CalendarTask {
  const weekday = Number(row.weekday);
  const startMinutes = Number(row.start_minutes);
  const durationMinutes = Number(row.duration_minutes);
  return {
    id: Number(row.id),
    title: String(row.title),
    weekday,
    startMinutes,
    durationMinutes,
    color: String(row.color),
    completed: Number(row.completed || 0) === 1,
    completedAt: row.completed_at == null ? null : Number(row.completed_at),
    note: String(row.note || ""),
    updatedAt: Number(row.updated_at),
    elapsed: weekOffset < 0 || isWeekdayTaskElapsed(weekday, startMinutes, durationMinutes, nowMs, timeZone)
  };
}

function mapTimelineEntryRow(row: CalendarTaskEntryRow): CalendarTimelineTaskEntry {
  return {
    id: Number(row.id),
    taskId: row.task_id === null ? null : Number(row.task_id),
    weekStart: String(row.week_start),
    taskDate: String(row.task_date),
    title: String(row.task_title),
    startMinutes: Number(row.start_minutes),
    durationMinutes: Number(row.duration_minutes),
    color: String(row.color),
    completed: Number(row.completed) === 1,
    completedAt: row.completed_at === null ? null : Number(row.completed_at),
    note: String(row.note || ""),
    updatedAt: Number(row.updated_at)
  };
}

function mapAuditRow(row: CalendarAuditRow): CalendarAuditEntry {
  let details: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(String(row.details_json || "{}"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) details = parsed as Record<string, unknown>;
  } catch {
    details = {};
  }
  return {
    id: Number(row.id),
    taskId: row.task_id === null ? null : Number(row.task_id),
    action: row.action,
    taskTitle: String(row.task_title),
    taskDate: String(row.task_date),
    summary: String(row.summary),
    details,
    createdAt: Number(row.created_at)
  };
}

function normalizeColor(value: unknown): string | null {
  const color = String(value || "").trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(color) ? color : null;
}

function validateSchedule(weekdays: number[], startMinutes: number, durationMinutes: number) {
  const fieldErrors: Record<string, string> = {};
  if (!weekdays.length || weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
    fieldErrors.weekdays = "Choose at least one day from Sunday to Saturday.";
  }
  if (!Number.isInteger(startMinutes) || startMinutes < 0 || startMinutes >= 1440 || startMinutes % 15 !== 0) {
    fieldErrors.startMinutes = "Start time must be in 15-minute increments.";
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 1440 || durationMinutes % 15 !== 0) {
    fieldErrors.durationMinutes = "Duration must be at least 15 minutes in 15-minute increments.";
  } else if (Number.isInteger(startMinutes) && startMinutes + durationMinutes > 1440) {
    fieldErrors.durationMinutes = "Tasks must end by midnight on the same day.";
  }
  if (Object.keys(fieldErrors).length) {
    throw new CalendarValidationError("Choose valid days and a 15-minute time range.", fieldErrors);
  }
}

export async function readCalendarWeek(
  db: D1Database,
  spaceId: number,
  timeZone: string,
  weekOffsetParam: unknown = 0,
  nowMs = Date.now()
) {
  const weekOffset = normalizeWeekOffset(weekOffsetParam);
  const ctx = currentWeekContext(nowMs, timeZone);
  const targetWeekStart = addDaysToDateKey(ctx.weekStart, weekOffset * 7);
  const [result, weekNoteRow] = await Promise.all([
    db.prepare(
      `SELECT t.id, t.title, t.weekday, t.start_minutes, t.duration_minutes, t.color, t.updated_at,
              e.completed, e.completed_at, e.note
       FROM calendar_tasks t
       LEFT JOIN calendar_task_entries e
         ON e.space_id = t.space_id AND e.task_id = t.id AND e.week_start = ?
       WHERE t.space_id = ?
       ORDER BY t.weekday ASC, t.start_minutes ASC, t.id ASC`
    ).bind(targetWeekStart, spaceId).all<CalendarTaskRow>(),
    db.prepare(
      "SELECT note, updated_at FROM calendar_week_notes WHERE space_id = ? AND week_start = ?"
    ).bind(spaceId, targetWeekStart).first<{ note: string; updated_at: number }>()
  ]);
  return {
    weekOffset,
    isCurrentWeek: weekOffset === 0,
    todayWeekday: weekOffset === 0 ? ctx.weekday : -1,
    serverTime: nowMs,
    timezone: timeZone,
    weekNote: String(weekNoteRow?.note || ""),
    weekNoteUpdatedAt: weekNoteRow ? Number(weekNoteRow.updated_at) : null,
    tasks: (result.results || []).map(row => mapTaskRow(row, nowMs, timeZone, weekOffset))
  };
}

export async function saveCalendarWeekNote(
  db: D1Database,
  spaceId: number,
  timeZone: string,
  input: { weekOffset?: unknown; note?: unknown },
  nowMs = Date.now()
) {
  const weekOffset = normalizeWeekOffset(input.weekOffset);
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > 4000) {
    throw new CalendarValidationError("Weekly notes must be 4000 characters or fewer.", {
      note: "Keep weekly notes under 4000 characters."
    });
  }
  const ctx = currentWeekContext(nowMs, timeZone);
  const targetWeekStart = addDaysToDateKey(ctx.weekStart, weekOffset * 7);
  const existing = await db.prepare(
    "SELECT id, note, updated_at FROM calendar_week_notes WHERE space_id = ? AND week_start = ?"
  ).bind(spaceId, targetWeekStart).first<{ id: number; note: string; updated_at: number }>();
  const oldNote = String(existing?.note || "");

  if (note === oldNote) {
    return {
      weekOffset,
      weekNote: note,
      weekNoteUpdatedAt: existing ? Number(existing.updated_at) : null
    };
  }

  if (!note) {
    await db.prepare("DELETE FROM calendar_week_notes WHERE space_id = ? AND week_start = ?")
      .bind(spaceId, targetWeekStart).run();
  } else if (existing) {
    await db.prepare("UPDATE calendar_week_notes SET note = ?, updated_at = ? WHERE id = ? AND space_id = ?")
      .bind(note, nowMs, existing.id, spaceId).run();
  } else {
    await db.prepare("INSERT INTO calendar_week_notes (space_id, week_start, note, updated_at) VALUES (?, ?, ?, ?)")
      .bind(spaceId, targetWeekStart, note, nowMs).run();
  }

  return {
    weekOffset,
    weekNote: note,
    weekNoteUpdatedAt: note ? nowMs : null
  };
}

export type CalendarTimelineFilter = "all" | "audit" | "completed" | "notes" | "weekly_notes";

export interface CalendarTimelineItem {
  kind: "audit" | "completed" | "note" | "week_note";
  id: string;
  timestamp: number;
  action: CalendarAuditAction | "completed_task" | "task_note" | "week_note";
  taskId: number | null;
  taskTitle: string;
  taskDate: string;
  summary: string;
  note: string;
  startMinutes?: number;
  durationMinutes?: number;
  color?: string;
}

export interface CalendarTimelineOptions {
  filter?: unknown;
  limit?: unknown;
  cursor?: unknown;
}

interface UnifiedTimelineRow {
  kind: "audit" | "completed" | "note" | "week_note";
  kind_rank: number;
  row_id: number;
  event_at: number;
  task_id: number | null;
  action: CalendarAuditAction | "completed_task" | "task_note" | "week_note";
  task_title: string;
  task_date: string;
  summary: string;
  details_json: string | null;
  note: string | null;
  start_minutes: number | null;
  duration_minutes: number | null;
  color: string | null;
}

const TIMELINE_FILTERS = new Set<CalendarTimelineFilter>(["all", "audit", "completed", "notes", "weekly_notes"]);

function parseTimelineFilter(value: unknown): CalendarTimelineFilter {
  if (value === undefined || value === null || value === "") return "all";
  const normalized = String(value).trim().toLowerCase() as CalendarTimelineFilter;
  if (!TIMELINE_FILTERS.has(normalized)) {
    throw new CalendarValidationError("Choose a valid timeline filter.", {
      filter: "Use all, audit, completed, notes, or weekly_notes."
    });
  }
  return normalized;
}

function parseTimelineLimit(value: unknown): number {
  if (value === undefined || value === null || value === "") return 50;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new CalendarValidationError("Timeline page size must be between 1 and 100.", {
      limit: "Use an integer between 1 and 100."
    });
  }
  return limit;
}

function parseTimelineCursor(value: unknown): { eventAt: number; kindRank: number; rowId: number } | null {
  if (value === undefined || value === null || value === "") return null;
  const match = /^(\d+):([1234]):(\d+)$/.exec(String(value).trim());
  if (!match) {
    throw new CalendarValidationError("Invalid timeline pagination cursor.", {
      cursor: "Pass the nextCursor returned by a previous timeline request."
    });
  }
  return {
    eventAt: Number(match[1]),
    kindRank: Number(match[2]),
    rowId: Number(match[3])
  };
}

function mapUnifiedTimelineRow(row: UnifiedTimelineRow): CalendarTimelineItem {
  let note = String(row.note || "");
  if (row.kind === "audit" && row.details_json) {
    try {
      const parsed = JSON.parse(row.details_json) as Record<string, unknown>;
      if (typeof parsed?.note === "string") note = parsed.note;
    } catch {
      // ignore malformed details
    }
  }
  const startMinutes = row.start_minutes === null ? undefined : Number(row.start_minutes);
  const durationMinutes = row.duration_minutes === null ? undefined : Number(row.duration_minutes);
  const taskTitle = row.kind === "week_note"
    ? `Week of ${formatMonthDayYearLabel(String(row.task_date))}`
    : String(row.task_title);
  const summary = row.kind === "audit"
    ? String(row.summary)
    : row.kind === "week_note"
      ? ""
      : row.kind === "completed"
        ? `Completed "${row.task_title}" (${formatTimeRange(startMinutes ?? 0, durationMinutes ?? 15)})`
        : `Note on "${row.task_title}" (${formatTimeRange(startMinutes ?? 0, durationMinutes ?? 15)})`;

  return {
    kind: row.kind,
    id: `${row.kind}-${row.row_id}`,
    timestamp: Number(row.event_at),
    action: row.action,
    taskId: row.task_id === null ? null : Number(row.task_id),
    taskTitle,
    taskDate: String(row.task_date),
    summary,
    note,
    ...(startMinutes !== undefined ? { startMinutes } : {}),
    ...(durationMinutes !== undefined ? { durationMinutes } : {}),
    ...(row.color ? { color: String(row.color) } : {})
  };
}

export async function readCalendarTimeline(
  db: D1Database,
  spaceId: number,
  timeZone: string,
  options: CalendarTimelineOptions = {},
  nowMs = Date.now()
) {
  const filter = parseTimelineFilter(options.filter);
  const limit = parseTimelineLimit(options.limit);
  const cursor = parseTimelineCursor(options.cursor);
  const fetchLimit = limit + 1;

  let itemsQuery: D1PreparedStatement;
  if (filter === "audit") {
    itemsQuery = cursor
      ? db.prepare(
          `SELECT 'audit' AS kind, 1 AS kind_rank, id AS row_id, created_at AS event_at,
                  task_id, action, task_title, task_date, summary, details_json,
                  NULL AS note, NULL AS start_minutes, NULL AS duration_minutes, NULL AS color
           FROM calendar_audit_logs
           WHERE space_id = ? AND (created_at < ? OR (created_at = ? AND id < ?))
           ORDER BY created_at DESC, id DESC
           LIMIT ?`
        ).bind(spaceId, cursor.eventAt, cursor.eventAt, cursor.rowId, fetchLimit)
      : db.prepare(
          `SELECT 'audit' AS kind, 1 AS kind_rank, id AS row_id, created_at AS event_at,
                  task_id, action, task_title, task_date, summary, details_json,
                  NULL AS note, NULL AS start_minutes, NULL AS duration_minutes, NULL AS color
           FROM calendar_audit_logs
           WHERE space_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ?`
        ).bind(spaceId, fetchLimit);
  } else if (filter === "completed") {
    itemsQuery = cursor
      ? db.prepare(
          `SELECT 'completed' AS kind, 3 AS kind_rank, id AS row_id, updated_at AS event_at,
                  task_id, 'completed_task' AS action, task_title, task_date, '' AS summary, NULL AS details_json,
                  note, start_minutes, duration_minutes, color
           FROM calendar_task_entries
           WHERE space_id = ? AND completed = 1 AND (updated_at < ? OR (updated_at = ? AND id < ?))
           ORDER BY updated_at DESC, id DESC
           LIMIT ?`
        ).bind(spaceId, cursor.eventAt, cursor.eventAt, cursor.rowId, fetchLimit)
      : db.prepare(
          `SELECT 'completed' AS kind, 3 AS kind_rank, id AS row_id, updated_at AS event_at,
                  task_id, 'completed_task' AS action, task_title, task_date, '' AS summary, NULL AS details_json,
                  note, start_minutes, duration_minutes, color
           FROM calendar_task_entries
           WHERE space_id = ? AND completed = 1
           ORDER BY updated_at DESC, id DESC
           LIMIT ?`
        ).bind(spaceId, fetchLimit);
  } else if (filter === "notes") {
    itemsQuery = cursor
      ? db.prepare(
          `SELECT 'note' AS kind, 2 AS kind_rank, id AS row_id, updated_at AS event_at,
                  task_id, 'task_note' AS action, task_title, task_date, '' AS summary, NULL AS details_json,
                  note, start_minutes, duration_minutes, color
           FROM calendar_task_entries
           WHERE space_id = ? AND note <> '' AND (updated_at < ? OR (updated_at = ? AND id < ?))
           ORDER BY updated_at DESC, id DESC
           LIMIT ?`
        ).bind(spaceId, cursor.eventAt, cursor.eventAt, cursor.rowId, fetchLimit)
      : db.prepare(
          `SELECT 'note' AS kind, 2 AS kind_rank, id AS row_id, updated_at AS event_at,
                  task_id, 'task_note' AS action, task_title, task_date, '' AS summary, NULL AS details_json,
                  note, start_minutes, duration_minutes, color
           FROM calendar_task_entries
           WHERE space_id = ? AND note <> ''
           ORDER BY updated_at DESC, id DESC
           LIMIT ?`
        ).bind(spaceId, fetchLimit);
  } else if (filter === "weekly_notes") {
    itemsQuery = cursor
      ? db.prepare(
          `SELECT 'week_note' AS kind, 4 AS kind_rank, id AS row_id, updated_at AS event_at,
                  NULL AS task_id, 'week_note' AS action, 'Weekly note' AS task_title, week_start AS task_date,
                  '' AS summary, NULL AS details_json, note, NULL AS start_minutes, NULL AS duration_minutes, NULL AS color
           FROM calendar_week_notes
           WHERE space_id = ? AND note <> '' AND (updated_at < ? OR (updated_at = ? AND id < ?))
           ORDER BY updated_at DESC, id DESC
           LIMIT ?`
        ).bind(spaceId, cursor.eventAt, cursor.eventAt, cursor.rowId, fetchLimit)
      : db.prepare(
          `SELECT 'week_note' AS kind, 4 AS kind_rank, id AS row_id, updated_at AS event_at,
                  NULL AS task_id, 'week_note' AS action, 'Weekly note' AS task_title, week_start AS task_date,
                  '' AS summary, NULL AS details_json, note, NULL AS start_minutes, NULL AS duration_minutes, NULL AS color
           FROM calendar_week_notes
           WHERE space_id = ? AND note <> ''
           ORDER BY updated_at DESC, id DESC
           LIMIT ?`
        ).bind(spaceId, fetchLimit);
  } else {
    const baseUnion = `
      SELECT 'audit' AS kind, 1 AS kind_rank, id AS row_id, created_at AS event_at,
             task_id, action, task_title, task_date, summary, details_json,
             NULL AS note, NULL AS start_minutes, NULL AS duration_minutes, NULL AS color
      FROM calendar_audit_logs
      WHERE space_id = ?
      UNION ALL
      SELECT 'completed' AS kind, 3 AS kind_rank, id AS row_id, updated_at AS event_at,
             task_id, 'completed_task' AS action, task_title, task_date, '' AS summary, NULL AS details_json,
             note, start_minutes, duration_minutes, color
      FROM calendar_task_entries
      WHERE space_id = ? AND completed = 1
      UNION ALL
      SELECT 'note' AS kind, 2 AS kind_rank, id AS row_id, updated_at AS event_at,
             task_id, 'task_note' AS action, task_title, task_date, '' AS summary, NULL AS details_json,
             note, start_minutes, duration_minutes, color
      FROM calendar_task_entries
      WHERE space_id = ? AND completed = 0 AND note <> ''
      UNION ALL
      SELECT 'week_note' AS kind, 4 AS kind_rank, id AS row_id, updated_at AS event_at,
             NULL AS task_id, 'week_note' AS action, 'Weekly note' AS task_title, week_start AS task_date,
             '' AS summary, NULL AS details_json, note, NULL AS start_minutes, NULL AS duration_minutes, NULL AS color
      FROM calendar_week_notes
      WHERE space_id = ? AND note <> ''
    `;
    itemsQuery = cursor
      ? db.prepare(
          `SELECT * FROM (${baseUnion}) AS timeline
           WHERE event_at < ? OR (event_at = ? AND (kind_rank < ? OR (kind_rank = ? AND row_id < ?)))
           ORDER BY event_at DESC, kind_rank DESC, row_id DESC
           LIMIT ?`
        ).bind(spaceId, spaceId, spaceId, spaceId, cursor.eventAt, cursor.eventAt, cursor.kindRank, cursor.kindRank, cursor.rowId, fetchLimit)
      : db.prepare(
          `SELECT * FROM (${baseUnion}) AS timeline
           ORDER BY event_at DESC, kind_rank DESC, row_id DESC
           LIMIT ?`
        ).bind(spaceId, spaceId, spaceId, spaceId, fetchLimit);
  }

  const [rowsResult, auditCountRow, entryCountsRow, weekNoteCountRow] = await Promise.all([
    itemsQuery.all<UnifiedTimelineRow>(),
    db.prepare("SELECT COUNT(*) AS total FROM calendar_audit_logs WHERE space_id = ?").bind(spaceId).first<{ total: number }>(),
    db.prepare(
      `SELECT SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completed_total,
              SUM(CASE WHEN note <> '' THEN 1 ELSE 0 END) AS noted_total
       FROM calendar_task_entries
       WHERE space_id = ? AND (completed = 1 OR note <> '')`
    ).bind(spaceId).first<{ completed_total: number | null; noted_total: number | null }>(),
    db.prepare("SELECT COUNT(*) AS total FROM calendar_week_notes WHERE space_id = ? AND note <> ''").bind(spaceId).first<{ total: number }>()
  ]);

  const rawRows = rowsResult.results || [];
  const hasMore = rawRows.length > limit;
  const pageRows = hasMore ? rawRows.slice(0, limit) : rawRows;
  const lastRow = pageRows.at(-1);
  const nextCursor = hasMore && lastRow ? `${lastRow.event_at}:${lastRow.kind_rank}:${lastRow.row_id}` : null;

  return {
    serverTime: nowMs,
    timezone: timeZone,
    filter,
    counts: {
      auditLogs: Number(auditCountRow?.total || 0),
      completedTasks: Number(entryCountsRow?.completed_total || 0),
      notedTasks: Number(entryCountsRow?.noted_total || 0),
      weeklyNotes: Number(weekNoteCountRow?.total || 0)
    },
    items: pageRows.map(mapUnifiedTimelineRow),
    nextCursor,
    hasMore
  };
}

async function insertAuditEntry(
  db: D1Database,
  spaceId: number,
  entry: {
    taskId: number | null;
    action: CalendarAuditAction;
    taskTitle: string;
    taskDate: string;
    summary: string;
    details: Record<string, unknown>;
    createdAt: number;
  }
): Promise<CalendarAuditEntry> {
  const result = await db.prepare(
    `INSERT INTO calendar_audit_logs (space_id, task_id, action, task_title, task_date, summary, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    spaceId,
    entry.taskId,
    entry.action,
    entry.taskTitle,
    entry.taskDate,
    entry.summary,
    JSON.stringify(entry.details),
    entry.createdAt
  ).run();
  return {
    id: Number(result.meta.last_row_id),
    taskId: entry.taskId,
    action: entry.action,
    taskTitle: entry.taskTitle,
    taskDate: entry.taskDate,
    summary: entry.summary,
    details: entry.details,
    createdAt: entry.createdAt
  };
}

async function insertSingleCalendarTask(
  db: D1Database,
  spaceId: number,
  timeZone: string,
  weekStart: string,
  fields: { title: string; weekday: number; startMinutes: number; durationMinutes: number; color: string },
  nowMs: number,
  weekOffset = 0
) {
  const inserted = await db.prepare(
    `INSERT INTO calendar_tasks (space_id, title, weekday, start_minutes, duration_minutes, color, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(spaceId, fields.title, fields.weekday, fields.startMinutes, fields.durationMinutes, fields.color, nowMs).run();
  const taskId = Number(inserted.meta.last_row_id);
  const taskDate = dateForWeekdayInWeek(weekStart, fields.weekday);
  const summary = `Added "${fields.title}" on ${formatSpecificDateLabel(taskDate)}, ${formatTimeRange(fields.startMinutes, fields.durationMinutes)} (${formatDurationLabel(fields.durationMinutes)})`;
  const auditEntry = await insertAuditEntry(db, spaceId, {
    taskId,
    action: "created",
    taskTitle: fields.title,
    taskDate,
    summary,
    details: { weekday: fields.weekday, taskDate, startMinutes: fields.startMinutes, durationMinutes: fields.durationMinutes, color: fields.color },
    createdAt: nowMs
  });
  const task: CalendarTask = {
    id: taskId,
    title: fields.title,
    weekday: fields.weekday,
    startMinutes: fields.startMinutes,
    durationMinutes: fields.durationMinutes,
    color: fields.color,
    completed: false,
    completedAt: null,
    note: "",
    updatedAt: nowMs,
    elapsed: weekOffset < 0 || isWeekdayTaskElapsed(fields.weekday, fields.startMinutes, fields.durationMinutes, nowMs, timeZone)
  };
  return { task, auditEntry };
}

export interface CreateCalendarTaskInput {
  title?: unknown;
  weekday?: unknown;
  weekdays?: unknown;
  weekOffset?: unknown;
  startMinutes?: unknown;
  durationMinutes?: unknown;
  color?: unknown;
}

export async function createCalendarTask(
  db: D1Database,
  spaceId: number,
  timeZone: string,
  input: CreateCalendarTaskInput,
  nowMs = Date.now()
) {
  const title = typeof input.title === "string" ? input.title.trim().replace(/\s+/g, " ") : "";
  if (!title || title.length > 100) {
    throw new CalendarValidationError("Task title must be between 1 and 100 characters.", {
      title: "Enter a task title up to 100 characters."
    });
  }
  const weekdays = normalizeWeekdays(input.weekdays, input.weekday);
  const weekOffset = normalizeWeekOffset(input.weekOffset);
  const startMinutes = Number(input.startMinutes);
  const durationMinutes = Number(input.durationMinutes);
  validateSchedule(weekdays, startMinutes, durationMinutes);
  const color = input.color === undefined ? CALENDAR_COLORS[0] : normalizeColor(input.color);
  if (!color) {
    throw new CalendarValidationError("Choose a valid task color.", { color: "Use a hex color such as #ec5f3e." });
  }

  const ctx = currentWeekContext(nowMs, timeZone);
  const targetWeekStart = addDaysToDateKey(ctx.weekStart, weekOffset * 7);
  const tasks: CalendarTask[] = [];
  const auditEntries: CalendarAuditEntry[] = [];
  for (const weekday of weekdays) {
    const created = await insertSingleCalendarTask(
      db,
      spaceId,
      timeZone,
      targetWeekStart,
      { title, weekday, startMinutes, durationMinutes, color },
      nowMs,
      weekOffset
    );
    tasks.push(created.task);
    auditEntries.push(created.auditEntry);
  }
  return { task: tasks[0], tasks, auditEntry: auditEntries[0], auditEntries };
}

export interface UpdateCalendarTaskInput {
  title?: unknown;
  weekday?: unknown;
  weekdays?: unknown;
  weekOffset?: unknown;
  startMinutes?: unknown;
  durationMinutes?: unknown;
  color?: unknown;
  completed?: unknown;
  note?: unknown;
  editType?: unknown;
}

export async function updateCalendarTask(
  db: D1Database,
  spaceId: number,
  timeZone: string,
  taskId: number,
  input: UpdateCalendarTaskInput,
  nowMs = Date.now()
) {
  const weekOffset = normalizeWeekOffset(input.weekOffset);
  const ctx = currentWeekContext(nowMs, timeZone);
  const targetWeekStart = addDaysToDateKey(ctx.weekStart, weekOffset * 7);
  const existing = await db.prepare(
    `SELECT t.id, t.title, t.weekday, t.start_minutes, t.duration_minutes, t.color, t.updated_at,
            e.completed, e.completed_at, e.note
     FROM calendar_tasks t
     LEFT JOIN calendar_task_entries e
       ON e.space_id = t.space_id AND e.task_id = t.id AND e.week_start = ?
     WHERE t.id = ? AND t.space_id = ?`
  ).bind(targetWeekStart, taskId, spaceId).first<CalendarTaskRow>();
  if (!existing) return null;

  const title = input.title === undefined
    ? existing.title
    : typeof input.title === "string"
      ? input.title.trim().replace(/\s+/g, " ")
      : "";
  if (!title || title.length > 100) {
    throw new CalendarValidationError("Task title must be between 1 and 100 characters.", {
      title: "Enter a task title up to 100 characters."
    });
  }

  const requestedWeekdays = input.weekdays !== undefined
    ? normalizeWeekdays(input.weekdays)
    : input.weekday !== undefined
      ? normalizeWeekdays([input.weekday])
      : [Number(existing.weekday)];
  const weekday = requestedWeekdays.includes(Number(existing.weekday))
    ? Number(existing.weekday)
    : requestedWeekdays[0];
  const extraWeekdays = requestedWeekdays.filter(day => day !== weekday);

  const startMinutes = input.startMinutes === undefined ? Number(existing.start_minutes) : Number(input.startMinutes);
  const durationMinutes = input.durationMinutes === undefined ? Number(existing.duration_minutes) : Number(input.durationMinutes);
  validateSchedule(requestedWeekdays, startMinutes, durationMinutes);

  const color = input.color === undefined ? existing.color : normalizeColor(input.color);
  if (!color) {
    throw new CalendarValidationError("Choose a valid task color.", { color: "Use a hex color such as #ec5f3e." });
  }

  const oldCompleted = Number(existing.completed || 0) === 1;
  const completed = input.completed === undefined ? oldCompleted : Boolean(input.completed);
  const oldNote = String(existing.note || "");
  const note = input.note === undefined
    ? oldNote
    : typeof input.note === "string"
      ? input.note.trim()
      : "";
  if (note.length > 2000) {
    throw new CalendarValidationError("Notes must be 2000 characters or fewer.", {
      note: "Keep notes under 2000 characters."
    });
  }

  const elapsed = weekOffset < 0 || isWeekdayTaskElapsed(weekday, startMinutes, durationMinutes, nowMs, timeZone);
  const tryingToComplete = completed && !oldCompleted;
  const tryingToAddNote = note !== oldNote && note.length > 0;
  if ((tryingToComplete || tryingToAddNote) && !elapsed) {
    throw new CalendarValidationError("Only elapsed tasks can be marked completed or have notes.", {
      completed: "Wait until this task has elapsed before marking it completed or adding a note."
    });
  }

  const completedAt = completed
    ? (oldCompleted ? (existing.completed_at ?? nowMs) : nowMs)
    : null;

  const titleChanged = title !== existing.title;
  const colorChanged = color !== existing.color;
  const weekdayChanged = weekday !== Number(existing.weekday);
  const startChanged = startMinutes !== Number(existing.start_minutes);
  const durationChanged = durationMinutes !== Number(existing.duration_minutes);
  const completedChanged = completed !== oldCompleted;
  const noteChanged = note !== oldNote;

  const oldTaskDate = dateForWeekdayInWeek(targetWeekStart, Number(existing.weekday));
  const newTaskDate = dateForWeekdayInWeek(targetWeekStart, weekday);
  const auditEntries: CalendarAuditEntry[] = [];

  if (titleChanged || colorChanged || weekdayChanged || startChanged || durationChanged || completedChanged || noteChanged) {
    await db.prepare(
      `UPDATE calendar_tasks
       SET title = ?, weekday = ?, start_minutes = ?, duration_minutes = ?, color = ?, updated_at = ?
       WHERE id = ? AND space_id = ?`
    ).bind(title, weekday, startMinutes, durationMinutes, color, nowMs, taskId, spaceId).run();

    if (completedChanged || noteChanged || oldCompleted || oldNote.length > 0) {
      if (!completed && !note) {
        await db.prepare(
          "DELETE FROM calendar_task_entries WHERE space_id = ? AND task_id = ? AND week_start = ?"
        ).bind(spaceId, taskId, targetWeekStart).run();
      } else {
        const existingEntryRow = await db.prepare(
          "SELECT id FROM calendar_task_entries WHERE space_id = ? AND task_id = ? AND week_start = ?"
        ).bind(spaceId, taskId, targetWeekStart).first<{ id: number }>();
        if (existingEntryRow) {
          await db.prepare(
            `UPDATE calendar_task_entries
             SET task_date = ?, task_title = ?, start_minutes = ?, duration_minutes = ?, color = ?, completed = ?, completed_at = ?, note = ?, updated_at = ?
             WHERE id = ? AND space_id = ?`
          ).bind(
            newTaskDate, title, startMinutes, durationMinutes, color,
            completed ? 1 : 0, completedAt, note, nowMs,
            existingEntryRow.id, spaceId
          ).run();
        } else {
          await db.prepare(
            `INSERT INTO calendar_task_entries (space_id, task_id, week_start, task_date, task_title, start_minutes, duration_minutes, color, completed, completed_at, note, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            spaceId, taskId, targetWeekStart, newTaskDate, title, startMinutes, durationMinutes, color,
            completed ? 1 : 0, completedAt, note, nowMs
          ).run();
        }
      }
    }

    const editType = input.editType === "moved" || input.editType === "resized" ? input.editType : null;
    const scheduleChanged = weekdayChanged || startChanged || durationChanged;
    const metaChanged = titleChanged || colorChanged;

    if (scheduleChanged || metaChanged) {
      const oldRange = `${formatSpecificDateLabel(oldTaskDate)}, ${formatTimeRange(Number(existing.start_minutes), Number(existing.duration_minutes))}`;
      const newRange = `${formatSpecificDateLabel(newTaskDate)}, ${formatTimeRange(startMinutes, durationMinutes)}`;
      let action: CalendarAuditAction = "updated";
      let summary = `Updated "${title}"`;

      if (!metaChanged && (editType === "moved" || (!durationChanged && (weekdayChanged || startChanged)))) {
        action = "moved";
        summary = `Moved "${title}" from ${oldRange} to ${newRange}`;
      } else if (!metaChanged && !weekdayChanged && (editType === "resized" || durationChanged)) {
        action = "resized";
        summary = `Resized "${title}" from ${formatDurationLabel(Number(existing.duration_minutes))} to ${formatDurationLabel(durationMinutes)} (${newRange})`;
      } else {
        const parts: string[] = [];
        if (titleChanged) parts.push(`renamed from "${existing.title}" to "${title}"`);
        if (scheduleChanged) parts.push(`rescheduled to ${newRange} (${formatDurationLabel(durationMinutes)})`);
        if (colorChanged) parts.push("changed color");
        summary = `Updated "${title}": ${parts.join(", ")}`;
      }

      auditEntries.push(await insertAuditEntry(db, spaceId, {
        taskId,
        action,
        taskTitle: title,
        taskDate: newTaskDate,
        summary,
        details: {
          before: {
            title: existing.title,
            weekday: Number(existing.weekday),
            taskDate: oldTaskDate,
            startMinutes: Number(existing.start_minutes),
            durationMinutes: Number(existing.duration_minutes),
            color: existing.color
          },
          after: {
            title,
            weekday,
            taskDate: newTaskDate,
            startMinutes,
            durationMinutes,
            color
          }
        },
        createdAt: nowMs
      }));
    }

    if (completedChanged) {
      auditEntries.push(await insertAuditEntry(db, spaceId, {
        taskId,
        action: completed ? "completed" : "uncompleted",
        taskTitle: title,
        taskDate: newTaskDate,
        summary: completed
          ? `Marked "${title}" (${formatSpecificDateLabel(newTaskDate)}, ${formatTimeRange(startMinutes, durationMinutes)}) as completed`
          : `Marked "${title}" (${formatSpecificDateLabel(newTaskDate)}) as not completed`,
        details: { completed, weekday, taskDate: newTaskDate, startMinutes, durationMinutes },
        createdAt: nowMs
      }));
    }

    if (noteChanged) {
      auditEntries.push(await insertAuditEntry(db, spaceId, {
        taskId,
        action: "note_updated",
        taskTitle: title,
        taskDate: newTaskDate,
        summary: note
          ? (oldNote ? `Updated note on "${title}"` : `Added note to "${title}"`)
          : `Cleared note on "${title}"`,
        details: { previousNote: oldNote, note, weekday, taskDate: newTaskDate, startMinutes, durationMinutes },
        createdAt: nowMs
      }));
    }
  }

  const primaryTask: CalendarTask = {
    id: taskId,
    title,
    weekday,
    startMinutes,
    durationMinutes,
    color,
    completed,
    completedAt,
    note,
    updatedAt: nowMs,
    elapsed
  };

  const createdTasks: CalendarTask[] = [];
  for (const extraDay of extraWeekdays) {
    const created = await insertSingleCalendarTask(
      db,
      spaceId,
      timeZone,
      targetWeekStart,
      { title, weekday: extraDay, startMinutes, durationMinutes, color },
      nowMs,
      weekOffset
    );
    createdTasks.push(created.task);
    auditEntries.push(created.auditEntry);
  }

  return { task: primaryTask, tasks: [primaryTask, ...createdTasks], auditEntries };
}

export async function deleteCalendarTask(
  db: D1Database,
  spaceId: number,
  timeZone: string,
  taskId: number,
  nowMs = Date.now()
) {
  const existing = await db.prepare(
    `SELECT id, title, weekday, start_minutes, duration_minutes, color, updated_at
     FROM calendar_tasks
     WHERE id = ? AND space_id = ?`
  ).bind(taskId, spaceId).first<CalendarTaskRow>();
  if (!existing) return null;

  await db.prepare("DELETE FROM calendar_tasks WHERE id = ? AND space_id = ?").bind(taskId, spaceId).run();

  const ctx = currentWeekContext(nowMs, timeZone);
  const taskDate = dateForWeekdayInWeek(ctx.weekStart, Number(existing.weekday));
  const summary = `Deleted "${existing.title}" from ${formatSpecificDateLabel(taskDate)}, ${formatTimeRange(Number(existing.start_minutes), Number(existing.duration_minutes))}`;
  const auditEntry = await insertAuditEntry(db, spaceId, {
    taskId: null,
    action: "deleted",
    taskTitle: existing.title,
    taskDate,
    summary,
    details: {
      deletedTaskId: taskId,
      weekday: Number(existing.weekday),
      taskDate,
      startMinutes: Number(existing.start_minutes),
      durationMinutes: Number(existing.duration_minutes),
      color: existing.color
    },
    createdAt: nowMs
  });

  return { id: taskId, auditEntry };
}
