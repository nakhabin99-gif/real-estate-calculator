import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEMO_PROJECT } from "../lib/demo-project";
import { assumptionsSchema, describeIssues } from "../lib/schema";
import type { Assumptions } from "../engine/types";
import { hashPassword } from "./password";
import { writeProject } from "./projects";

export const DEFAULT_PASSWORD = "demo2026";

const DEMO_USERS = [
  { login: "owner", name: "Собственник", role: "owner" },
  { login: "cfo", name: "Финансовый директор", role: "cfo" },
  { login: "sales", name: "Коммерческий директор", role: "commercial" },
];

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    login TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    password_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY,
    assumptions TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by INTEGER REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS actuals (
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    month TEXT NOT NULL,
    sold_m2 REAL NOT NULL,
    revenue REAL NOT NULL,
    spend REAL NOT NULL,
    PRIMARY KEY (project_id, month)
  );
  CREATE TABLE IF NOT EXISTS scenarios (
    id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    levers TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL
  );
`;

export function dataDir(): string {
  return process.env.DATA_DIR ?? path.join(process.cwd(), "data");
}

/** Начальные данные: data/project.local.json (не коммитится), иначе демо-проект. */
export function seedProject(): Assumptions {
  const local = path.join(dataDir(), "project.local.json");
  if (!existsSync(local)) return DEMO_PROJECT;
  const parsed = assumptionsSchema.safeParse(JSON.parse(readFileSync(local, "utf8").replace(/^\uFEFF/, "")));
  if (!parsed.success) throw new Error(`Ошибка в ${local}: ${describeIssues(parsed.error)}`);
  return parsed.data;
}

function open(): DatabaseSync {
  mkdirSync(dataDir(), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir(), "app.db"));
  db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  seed(db);
  return db;
}

function seed(db: DatabaseSync) {
  const hasUsers = db.prepare("SELECT 1 FROM users LIMIT 1").get();
  if (hasUsers) return;
  const password = process.env.SEED_PASSWORD || DEFAULT_PASSWORD;
  const project = seedProject();
  db.exec("BEGIN IMMEDIATE");
  try {
    const insert = db.prepare("INSERT OR IGNORE INTO users (login, name, role, password_hash) VALUES (?, ?, ?, ?)");
    for (const u of DEMO_USERS) insert.run(u.login, u.name, u.role, hashPassword(password));
    if (!db.prepare("SELECT 1 FROM projects WHERE id = 1").get()) writeProject(db, project, null);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

const globalForDb = globalThis as unknown as { appDb?: DatabaseSync };

export function getDb(): DatabaseSync {
  return (globalForDb.appDb ??= open());
}
