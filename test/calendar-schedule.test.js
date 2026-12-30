import { describe, expect, it } from "vitest";
import {
  buildTimelineItems,
  clampTaskResizeBottom,
  clampTaskResizeTop,
  clampTaskStart,
  formatDuration,
  formatMinutes12h,
  isWeekdayTaskElapsedClient,
  layoutDayTasks,
  SHORT_WEEKDAY_NAMES,
  snapMinutes
} from "../public/calendar-schedule.js";

describe("calendar schedule helpers", () => {
  it("snaps and clamps times in 15-minute increments", () => {
    expect(snapMinutes(22)).toBe(15);
    expect(snapMinutes(23)).toBe(30);
    expect(clampTaskStart(-30, 60)).toBe(0);
    expect(clampTaskStart(1410, 60)).toBe(1380);
    expect(clampTaskResizeBottom(540, 545)).toEqual({ startMinutes: 540, durationMinutes: 15 });
    expect(clampTaskResizeBottom(540, 640)).toEqual({ startMinutes: 540, durationMinutes: 105 });
    expect(clampTaskResizeBottom(1380, 1500)).toEqual({ startMinutes: 1380, durationMinutes: 60 });
    expect(clampTaskResizeTop(540, 60, 595)).toEqual({ startMinutes: 585, durationMinutes: 15 });
    expect(clampTaskResizeTop(540, 60, 510)).toEqual({ startMinutes: 510, durationMinutes: 90 });
  });

  it("orders weekdays from Sunday to Saturday", () => {
    expect(SHORT_WEEKDAY_NAMES).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
  });

  it("formats times and durations cleanly", () => {
    expect(formatMinutes12h(0)).toBe("12:00 AM");
    expect(formatMinutes12h(555)).toBe("9:15 AM");
    expect(formatMinutes12h(720)).toBe("12:00 PM");
    expect(formatMinutes12h(1395)).toBe("11:15 PM");
    expect(formatDuration(15)).toBe("15m");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(105)).toBe("1h 45m");
  });

  it("detects elapsed weekday tasks accurately in the space timezone", () => {
    // 2026-12-30 is Wednesday (weekday 3); 18:30Z is 10:30 AM PST (630 min) in America/Vancouver
    const nowMs = Date.parse("2026-12-30T18:30:00Z");
    expect(isWeekdayTaskElapsedClient({ weekday: 2, startMinutes: 1380, durationMinutes: 60 }, "America/Vancouver", nowMs)).toBe(true);
    expect(isWeekdayTaskElapsedClient({ weekday: 3, startMinutes: 540, durationMinutes: 90 }, "America/Vancouver", nowMs)).toBe(true);
    expect(isWeekdayTaskElapsedClient({ weekday: 3, startMinutes: 600, durationMinutes: 45 }, "America/Vancouver", nowMs)).toBe(false);
    expect(isWeekdayTaskElapsedClient({ weekday: 4, startMinutes: 0, durationMinutes: 15 }, "America/Vancouver", nowMs)).toBe(false);
  });

  it("lays out overlapping tasks into side-by-side columns", () => {
    const placed = layoutDayTasks([
      { id: 1, startMinutes: 540, durationMinutes: 60 },
      { id: 2, startMinutes: 570, durationMinutes: 60 },
      { id: 3, startMinutes: 720, durationMinutes: 30 }
    ]);
    expect(placed.find(p => p.task.id === 1)).toMatchObject({ col: 0, colCount: 2 });
    expect(placed.find(p => p.task.id === 2)).toMatchObject({ col: 1, colCount: 2 });
    expect(placed.find(p => p.task.id === 3)).toMatchObject({ col: 0, colCount: 1 });
  });

  it("builds and filters unified timeline items with specific dates from audit logs, completed tasks, and notes", () => {
    const data = {
      auditLogs: [
        { id: 1, taskId: 10, action: "created", taskTitle: "Deep work", taskDate: "2026-12-28", summary: "Added", details: {}, createdAt: 1000 },
        { id: 2, taskId: 10, action: "completed", taskTitle: "Deep work", taskDate: "2026-12-28", summary: "Completed", details: {}, createdAt: 3000 }
      ],
      completedTasks: [
        { id: 10, taskId: 10, title: "Deep work", taskDate: "2026-12-28", startMinutes: 540, durationMinutes: 60, color: "#ec5f3e", completed: true, completedAt: 3000, updatedAt: 3000, note: "Finished draft" }
      ],
      notedTasks: [
        { id: 10, taskId: 10, title: "Deep work", taskDate: "2026-12-28", startMinutes: 540, durationMinutes: 60, color: "#ec5f3e", completed: true, completedAt: 3000, updatedAt: 3000, note: "Finished draft" },
        { id: 11, taskId: 11, title: "Review", taskDate: "2026-12-29", startMinutes: 600, durationMinutes: 30, color: "#6558d3", completed: false, completedAt: null, updatedAt: 2000, note: "Needs follow-up" }
      ]
    };

    expect(buildTimelineItems(data, "all").map(item => item.id)).toEqual(["completed-10", "audit-2", "note-11", "audit-1"]);
    expect(buildTimelineItems(data, "audit").map(item => item.id)).toEqual(["audit-2", "audit-1"]);
    expect(buildTimelineItems(data, "completed").map(item => item.id)).toEqual(["completed-10"]);
    expect(buildTimelineItems(data, "notes").map(item => item.id)).toEqual(["note-10", "note-11"]);
  });
});
