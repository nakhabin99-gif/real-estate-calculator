import type { DatabaseSync } from "node:sqlite";
import { BASE_LEVERS, type Levers } from "../engine/types";

export interface SavedScenario {
  id: number;
  name: string;
  levers: Levers;
  author: string;
  createdAt: string;
}

export function listScenarios(db: DatabaseSync): SavedScenario[] {
  const rows = db
    .prepare(
      `SELECT s.id, s.name, s.levers, u.name AS author, s.created_at AS createdAt
       FROM scenarios s JOIN users u ON u.id = s.created_by
       WHERE s.project_id = 1 ORDER BY s.id`,
    )
    .all() as unknown as (Omit<SavedScenario, "levers"> & { levers: string })[];
  return rows.map((r) => ({ ...r, levers: { ...BASE_LEVERS, ...JSON.parse(r.levers) } }));
}

export function createScenario(db: DatabaseSync, name: string, levers: Levers, userId: number): number {
  const result = db
    .prepare("INSERT INTO scenarios (project_id, name, levers, created_by, created_at) VALUES (1, ?, ?, ?, ?)")
    .run(name, JSON.stringify(levers), userId, new Date().toISOString());
  return Number(result.lastInsertRowid);
}

export function deleteScenario(db: DatabaseSync, id: number): boolean {
  return db.prepare("DELETE FROM scenarios WHERE id = ? AND project_id = 1").run(id).changes > 0;
}
