import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { userByToken, type User } from "./session";

export const SESSION_COOKIE = "session";

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? userByToken(getDb(), token) : null;
}

export async function requireUser(): Promise<User> {
  return (await currentUser()) ?? redirect("/login");
}
