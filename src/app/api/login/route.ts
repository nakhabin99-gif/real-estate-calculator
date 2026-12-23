import { cookies } from "next/headers";
import { z } from "zod";
import { errorResponse } from "../../../server/api";
import { SESSION_COOKIE } from "../../../server/auth";
import { getDb } from "../../../server/db";
import { SESSION_TTL_SECONDS, signIn } from "../../../server/session";

const credentials = z.object({ login: z.string().min(1).max(80), password: z.string().min(1).max(200) });

export async function POST(request: Request) {
  const parsed = credentials.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse("Укажите логин и пароль", 400);
  const token = signIn(getDb(), parsed.data.login.trim().toLowerCase(), parsed.data.password);
  if (!token) return errorResponse("Неверный логин или пароль", 401);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "1",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return Response.json({ ok: true });
}
