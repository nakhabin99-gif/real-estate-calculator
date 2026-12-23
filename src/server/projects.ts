import type { DatabaseSync } from "node:sqlite";
import type { ActualMonth, Assumptions } from "../engine/types";

/** Факт хранится отдельной таблицей, чтобы позже подключить ежемесячную загрузку факта. */
export function readProject(db: DatabaseSync): Assumptions {
  const row = db.prepare("SELECT assumptions FROM projects WHERE id = 1").get() as { assumptions: string };
  const actuals = db
    .prepare("SELECT month, sold_m2 AS soldM2, revenue, spend FROM actuals WHERE project_id = 1 ORDER BY month")
    .all() as unknown as ActualMonth[];
  return { ...JSON.parse(row.assumptions), actuals: actuals.map((m) => ({ ...m })) };
}

export function writeProject(db: DatabaseSync, assumptions: Assumptions, userId: number | null) {
  const { actuals, ...rest } = assumptions;
  db.prepare(
    `INSERT INTO projects (id, assumptions, updated_at, updated_by) VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET assumptions = excluded.assumptions,
       updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
  ).run(JSON.stringify(rest), new Date().toISOString(), userId);
  db.prepare("DELETE FROM actuals WHERE project_id = 1").run();
  const insert = db.prepare("INSERT INTO actuals (project_id, month, sold_m2, revenue, spend) VALUES (1, ?, ?, ?, ?)");
  for (const m of actuals) insert.run(m.month, m.soldM2, m.revenue, m.spend);
}

export function saveProject(db: DatabaseSync, assumptions: Assumptions, userId: number) {
  db.exec("BEGIN IMMEDIATE");
  try {
    writeProject(db, assumptions, userId);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
