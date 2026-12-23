import { cookies } from "next/headers";
import { SESSION_COOKIE } from "../../../server/auth";
import { getDb } from "../../../server/db";
import { signOut } from "../../../server/session";

export async function POST() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) signOut(getDb(), token);
  store.delete(SESSION_COOKIE);
  return Response.json({ ok: true });
}
