export const SLOT_MINUTES = 15;
export const SLOTS_PER_HOUR = 4;
export const SLOTS_PER_DAY = 96;
export const MINUTES_PER_DAY = 1440;
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const SHORT_WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function snapMinutes(minutes, step = SLOT_MINUTES) {
  return Math.round(minutes / step) * step;
}

export function clampTaskStart(startMinutes, durationMinutes) {
  const snapped = snapMinutes(startMinutes);
  const maxStart = Math.max(0, MINUTES_PER_DAY - durationMinutes);
  return Math.max(0, Math.min(maxStart, snapped));
}

export function clampTaskResizeBottom(startMinutes, rawEndMinutes) {
  const snappedEnd = snapMinutes(rawEndMinutes);
  const clampedEnd = Math.max(startMinutes + SLOT_MINUTES, Math.min(MINUTES_PER_DAY, snappedEnd));
  return { startMinutes, durationMinutes: clampedEnd - startMinutes };
}

export function clampTaskResizeTop(originalStart, originalDuration, rawStartMinutes) {
  const endMinutes = originalStart + originalDuration;
  const snappedStart = snapMinutes(rawStartMinutes);
  const clampedStart = Math.max(0, Math.min(endMinutes - SLOT_MINUTES, snappedStart));
  return { startMinutes: clampedStart, durationMinutes: endMinutes - clampedStart };
}

export function formatMinutes12h(minutes) {
  const normalized = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function formatHourLabel(hour24) {
  if (hour24 === 0) return "12 AM";
  if (hour24 < 12) return `${hour24} AM`;
  if (hour24 === 12) return "12 PM";
  return `${hour24 - 12} PM`;
}

export function formatDuration(durationMinutes) {
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  if (hours && minutes) return `${hours}h ${minutes}m`;
  if (hours) return `${hours}h`;
  return `${minutes}m`;
}

export function formatTimeRange(startMinutes, durationMinutes) {
  return `${formatMinutes12h(startMinutes)} – ${formatMinutes12h(startMinutes + durationMinutes)}`;
}

export function currentWeekdayMinutesInTimeZone(timeZone, nowMs = Date.now()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date(nowMs)).map(part => [part.type, part.value])
  );
  const weekdays = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: weekdays[parts.weekday] ?? 0,
    minutes: hour * 60 + minute
  };
}

export function isWeekdayTaskElapsedClient(task, timeZone, nowMs = Date.now()) {
  const now = currentWeekdayMinutesInTimeZone(timeZone, nowMs);
  const weekday = Number(task.weekday);
  if (weekday < now.weekday) return true;
  if (weekday > now.weekday) return false;
  return Number(task.startMinutes) + Number(task.durationMinutes) <= now.minutes;
}

/**
 * Assigns side-by-side column indices (`col`, `colCount`) for overlapping tasks within a single day.
 */
export function layoutDayTasks(tasks) {
  const sorted = [...tasks].sort((a, b) =>
    a.startMinutes - b.startMinutes || b.durationMinutes - a.durationMinutes || a.id - b.id
  );
  const placed = [];
  let cluster = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (!cluster.length) return;
    const colEnds = [];
    for (const item of cluster) {
      let col = colEnds.findIndex(end => end <= item.task.startMinutes);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.end);
      } else {
        colEnds[col] = item.end;
      }
      item.col = col;
    }
    const colCount = colEnds.length;
    for (const item of cluster) {
      placed.push({ task: item.task, col: item.col, colCount });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const task of sorted) {
    const start = Number(task.startMinutes);
    const end = start + Number(task.durationMinutes);
    if (cluster.length && start >= clusterEnd) flushCluster();
    cluster.push({ task, end, col: 0 });
    clusterEnd = Math.max(clusterEnd, end);
  }
  flushCluster();
  return placed;
}

/**
 * Builds unified reverse-chronological timeline entries combining audit logs, completed tasks, and task notes.
 */
export function buildTimelineItems(timelineData, filter = "all") {
  const auditLogs = timelineData?.auditLogs || [];
  const completedTasks = timelineData?.completedTasks || [];
  const notedTasks = timelineData?.notedTasks || [];

  const items = [];

  if (filter === "all" || filter === "audit") {
    for (const entry of auditLogs) {
      items.push({
        kind: "audit",
        id: `audit-${entry.id}`,
        timestamp: Number(entry.createdAt) || 0,
        action: entry.action,
        taskId: entry.taskId,
        taskTitle: entry.taskTitle,
        taskDate: entry.taskDate,
        summary: entry.summary,
        details: entry.details || {},
        note: typeof entry.details?.note === "string" ? entry.details.note : ""
      });
    }
  }

  if (filter === "all" || filter === "completed") {
    for (const task of completedTasks) {
      items.push({
        kind: "completed",
        id: `completed-${task.id}`,
        timestamp: Number(task.completedAt || task.updatedAt) || 0,
        action: "completed_task",
        taskId: task.taskId ?? task.id,
        taskTitle: task.title,
        taskDate: task.taskDate,
        startMinutes: task.startMinutes,
        durationMinutes: task.durationMinutes,
        color: task.color,
        note: task.note || "",
        summary: `Completed "${task.title}" (${formatTimeRange(task.startMinutes, task.durationMinutes)})`
      });
    }
  }

  if (filter === "all" || filter === "notes") {
    for (const task of notedTasks) {
      if (filter === "all" && task.completed) continue;
      items.push({
        kind: "note",
        id: `note-${task.id}`,
        timestamp: Number(task.updatedAt) || 0,
        action: "task_note",
        taskId: task.taskId ?? task.id,
        taskTitle: task.title,
        taskDate: task.taskDate,
        startMinutes: task.startMinutes,
        durationMinutes: task.durationMinutes,
        color: task.color,
        completed: Boolean(task.completed),
        note: task.note || "",
        summary: `Note on "${task.title}" (${formatTimeRange(task.startMinutes, task.durationMinutes)})`
      });
    }
  }

  items.sort((a, b) => b.timestamp - a.timestamp || String(b.id).localeCompare(String(a.id)));
  return items;
}
