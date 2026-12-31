export interface GoalChecklistItem {
  id: number;
  goalId: number;
  title: string;
  completed: boolean;
  sortOrder: number;
}

export interface Goal {
  id: number;
  title: string;
  completed: boolean;
  completedAt: number | null;
  sortOrder: number;
  items: GoalChecklistItem[];
  createdAt: number;
  updatedAt: number;
}

interface GoalRow {
  id: number;
  title: string;
  completed: number;
  completed_at: number | null;
  sort_order: number;
  created_at: number;
  updated_at: number;
}

interface GoalChecklistItemRow {
  id: number;
  goal_id: number;
  title: string;
  completed: number;
  sort_order: number;
}

export class GoalValidationError extends Error {
  readonly fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

const MAX_GOAL_TITLE_LENGTH = 120;
const MAX_ITEM_TITLE_LENGTH = 160;
const MAX_CHECKLIST_ITEMS = 100;

function normalizeGoalTitle(value: unknown): string {
  const title = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!title || title.length > MAX_GOAL_TITLE_LENGTH) {
    throw new GoalValidationError(
      `Goal titles must be between 1 and ${MAX_GOAL_TITLE_LENGTH} characters.`,
      { title: `Enter a title up to ${MAX_GOAL_TITLE_LENGTH} characters.` }
    );
  }
  return title;
}

interface NormalizedChecklistInput {
  title: string;
  completed: boolean;
}

function normalizeChecklistItems(value: unknown): NormalizedChecklistInput[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new GoalValidationError("Checklist items must be a list.", { items: "Provide a list of checklist items." });
  }
  if (value.length > MAX_CHECKLIST_ITEMS) {
    throw new GoalValidationError(`A goal can have at most ${MAX_CHECKLIST_ITEMS} checklist items.`, {
      items: `Use ${MAX_CHECKLIST_ITEMS} checklist items or fewer.`
    });
  }
  return value.map((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new GoalValidationError("Each checklist item must be an object.", {
        items: `Checklist item ${index + 1} is invalid.`
      });
    }
    const item = raw as Record<string, unknown>;
    const title = typeof item.title === "string" ? item.title.trim().replace(/\s+/g, " ") : "";
    if (!title || title.length > MAX_ITEM_TITLE_LENGTH) {
      throw new GoalValidationError(
        `Checklist items must be between 1 and ${MAX_ITEM_TITLE_LENGTH} characters.`,
        { items: `Checklist item ${index + 1} must be 1 to ${MAX_ITEM_TITLE_LENGTH} characters.` }
      );
    }
    return {
      title,
      completed: Boolean(item.completed)
    };
  });
}

export async function readGoals(db: D1Database, spaceId: number): Promise<Goal[]> {
  const [goalsResult, itemsResult] = await db.batch([
    db.prepare(
      "SELECT id, title, completed, completed_at, sort_order, created_at, updated_at FROM goals WHERE space_id = ? ORDER BY sort_order ASC, id ASC"
    ).bind(spaceId),
    db.prepare(
      "SELECT id, goal_id, title, completed, sort_order FROM goal_checklist_items WHERE space_id = ? ORDER BY goal_id ASC, sort_order ASC, id ASC"
    ).bind(spaceId)
  ]);

  const goalRows = (goalsResult.results || []) as unknown as GoalRow[];
  const itemRows = (itemsResult.results || []) as unknown as GoalChecklistItemRow[];

  const itemsByGoal = new Map<number, GoalChecklistItem[]>();
  for (const row of itemRows) {
    const list = itemsByGoal.get(row.goal_id) || [];
    list.push({
      id: Number(row.id),
      goalId: Number(row.goal_id),
      title: row.title,
      completed: Boolean(row.completed),
      sortOrder: Number(row.sort_order)
    });
    itemsByGoal.set(row.goal_id, list);
  }

  return goalRows.map(row => ({
    id: Number(row.id),
    title: row.title,
    completed: Boolean(row.completed),
    completedAt: row.completed_at == null ? null : Number(row.completed_at),
    sortOrder: Number(row.sort_order),
    items: itemsByGoal.get(Number(row.id)) || [],
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }));
}

export async function createGoal(
  db: D1Database,
  spaceId: number,
  body: Record<string, unknown>,
  now = Date.now()
): Promise<Goal[]> {
  const title = normalizeGoalTitle(body.title);
  const items = normalizeChecklistItems(body.items);
  const completed = items.length > 0 ? items.every(item => item.completed) : Boolean(body.completed);
  const completedAt = completed ? now : null;

  const maxOrderRow = await db
    .prepare("SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM goals WHERE space_id = ?")
    .bind(spaceId)
    .first<{ max_order: number }>();
  const nextOrder = Number(maxOrderRow?.max_order ?? -1) + 1;

  const inserted = await db
    .prepare(
      "INSERT INTO goals (space_id, title, completed, completed_at, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(spaceId, title, completed ? 1 : 0, completedAt, nextOrder, now, now)
    .run();

  const goalId = Number(inserted.meta.last_row_id);
  if (items.length > 0) {
    await db.batch(
      items.map((item, index) =>
        db
          .prepare(
            "INSERT INTO goal_checklist_items (space_id, goal_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
          )
          .bind(spaceId, goalId, item.title, item.completed ? 1 : 0, index, now, now)
      )
    );
  }

  return readGoals(db, spaceId);
}

export async function updateGoal(
  db: D1Database,
  spaceId: number,
  goalId: number,
  body: Record<string, unknown>,
  now = Date.now()
): Promise<Goal[] | null> {
  const existing = await db
    .prepare("SELECT id, title, completed, completed_at, sort_order, created_at, updated_at FROM goals WHERE id = ? AND space_id = ?")
    .bind(goalId, spaceId)
    .first<GoalRow>();
  if (!existing) return null;

  const hasTitle = Object.prototype.hasOwnProperty.call(body, "title");
  const hasItems = Object.prototype.hasOwnProperty.call(body, "items");
  const hasCompleted = Object.prototype.hasOwnProperty.call(body, "completed");

  const nextTitle = hasTitle ? normalizeGoalTitle(body.title) : existing.title;

  if (hasItems) {
    const items = normalizeChecklistItems(body.items);
    const nextCompleted = items.length > 0
      ? items.every(item => item.completed)
      : hasCompleted
        ? Boolean(body.completed)
        : Boolean(existing.completed);
    const nextCompletedAt = nextCompleted ? (existing.completed ? existing.completed_at ?? now : now) : null;

    const statements: D1PreparedStatement[] = [
      db
        .prepare("UPDATE goals SET title = ?, completed = ?, completed_at = ?, updated_at = ? WHERE id = ? AND space_id = ?")
        .bind(nextTitle, nextCompleted ? 1 : 0, nextCompletedAt, now, goalId, spaceId),
      db
        .prepare("DELETE FROM goal_checklist_items WHERE space_id = ? AND goal_id = ?")
        .bind(spaceId, goalId),
      ...items.map((item, index) =>
        db
          .prepare(
            "INSERT INTO goal_checklist_items (space_id, goal_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
          )
          .bind(spaceId, goalId, item.title, item.completed ? 1 : 0, index, now, now)
      )
    ];
    await db.batch(statements);
    return readGoals(db, spaceId);
  }

  // No checklist replacement: check if the goal currently has checklist items
  const itemCountRow = await db
    .prepare("SELECT COUNT(*) AS count FROM goal_checklist_items WHERE space_id = ? AND goal_id = ?")
    .bind(spaceId, goalId)
    .first<{ count: number }>();
  const itemCount = Number(itemCountRow?.count ?? 0);

  let nextCompleted = Boolean(existing.completed);
  if (hasCompleted) {
    if (typeof body.completed !== "boolean") {
      throw new GoalValidationError("Completed state must be true or false.", { completed: "Use true or false." });
    }
    nextCompleted = body.completed;
  }

  const nextCompletedAt = nextCompleted ? (existing.completed ? existing.completed_at ?? now : now) : null;
  const statements: D1PreparedStatement[] = [
    db
      .prepare("UPDATE goals SET title = ?, completed = ?, completed_at = ?, updated_at = ? WHERE id = ? AND space_id = ?")
      .bind(nextTitle, nextCompleted ? 1 : 0, nextCompletedAt, now, goalId, spaceId)
  ];
  if (hasCompleted && itemCount > 0) {
    statements.push(
      db
        .prepare("UPDATE goal_checklist_items SET completed = ?, updated_at = ? WHERE space_id = ? AND goal_id = ?")
        .bind(nextCompleted ? 1 : 0, now, spaceId, goalId)
    );
  }
  await db.batch(statements);
  return readGoals(db, spaceId);
}

export async function toggleGoalChecklistItem(
  db: D1Database,
  spaceId: number,
  goalId: number,
  itemId: number,
  completed: unknown,
  now = Date.now()
): Promise<Goal[] | null> {
  if (typeof completed !== "boolean") {
    throw new GoalValidationError("Completed state must be true or false.", { completed: "Use true or false." });
  }
  const existingItem = await db
    .prepare("SELECT id FROM goal_checklist_items WHERE id = ? AND goal_id = ? AND space_id = ?")
    .bind(itemId, goalId, spaceId)
    .first<{ id: number }>();
  if (!existingItem) return null;

  await db
    .prepare("UPDATE goal_checklist_items SET completed = ?, updated_at = ? WHERE id = ? AND goal_id = ? AND space_id = ?")
    .bind(completed ? 1 : 0, now, itemId, goalId, spaceId)
    .run();

  const summary = await db
    .prepare(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS done FROM goal_checklist_items WHERE space_id = ? AND goal_id = ?"
    )
    .bind(spaceId, goalId)
    .first<{ total: number; done: number | null }>();
  const allDone = Number(summary?.total ?? 0) > 0 && Number(summary?.done ?? 0) === Number(summary?.total ?? 0);

  await db
    .prepare(
      "UPDATE goals SET completed = ?, completed_at = CASE WHEN ? = 1 THEN COALESCE(completed_at, ?) ELSE NULL END, updated_at = ? WHERE id = ? AND space_id = ?"
    )
    .bind(allDone ? 1 : 0, allDone ? 1 : 0, now, now, goalId, spaceId)
    .run();

  return readGoals(db, spaceId);
}

export async function reorderGoals(
  db: D1Database,
  spaceId: number,
  ids: unknown,
  now = Date.now()
): Promise<Goal[]> {
  if (!Array.isArray(ids)) {
    throw new GoalValidationError("Provide goal ids in the desired order.", { ids: "Provide a list of goal ids." });
  }
  const requestedIds = ids.map(Number);
  const existing = await db
    .prepare("SELECT id FROM goals WHERE space_id = ?")
    .bind(spaceId)
    .all<{ id: number }>();
  const existingIds = new Set((existing.results || []).map(row => Number(row.id)));
  if (
    requestedIds.length !== existingIds.size ||
    new Set(requestedIds).size !== existingIds.size ||
    requestedIds.some(id => !Number.isInteger(id) || !existingIds.has(id))
  ) {
    throw new GoalValidationError("Provide each goal exactly once in the desired order.");
  }
  if (requestedIds.length > 0) {
    await db.batch(
      requestedIds.map((id, index) =>
        db
          .prepare("UPDATE goals SET sort_order = ?, updated_at = ? WHERE id = ? AND space_id = ?")
          .bind(index, now, id, spaceId)
      )
    );
  }
  return readGoals(db, spaceId);
}

export async function deleteGoal(db: D1Database, spaceId: number, goalId: number): Promise<Goal[] | null> {
  const deleted = await db
    .prepare("DELETE FROM goals WHERE id = ? AND space_id = ?")
    .bind(goalId, spaceId)
    .run();
  if (!deleted.meta.changes) return null;
  return readGoals(db, spaceId);
}
