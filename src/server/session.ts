import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { verifyPassword } from "./password";

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;

export interface User {
  id: number;
  login: string;
  name: string;
  role: string;
}

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

/** Возвращает токен новой сессии или null при неверном логине/пароле. */
export function signIn(db: DatabaseSync, login: string, password: string): string | null {
  const row = db.prepare("SELECT id, password_hash AS hash FROM users WHERE login = ?").get(login) as
    | { id: number; hash: string }
    | undefined;
  if (!row || !verifyPassword(password, row.hash)) return null;
  const token = randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(
    digest(token),
    row.id,
    Date.now() + SESSION_TTL_SECONDS * 1000,
  );
  return token;
}

export function userByToken(db: DatabaseSync, token: string): User | null {
  const row = db
    .prepare(
      `SELECT u.id, u.login, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(digest(token), Date.now()) as User | undefined;
  return row ? { ...row } : null;
}

export function signOut(db: DatabaseSync, token: string) {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(digest(token));
}
