import type { z } from "zod";
import { describeIssues } from "../lib/schema";
import { currentUser } from "./auth";
import type { User } from "./session";

export function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

/** Общая обвязка: авторизация и проверка тела запроса. */
export async function handle<T>(
  request: Request,
  schema: z.ZodType<T> | null,
  run: (input: T, user: User) => unknown,
): Promise<Response> {
  const user = await currentUser();
  if (!user) return errorResponse("Требуется вход", 401);
  let input = undefined as T;
  if (schema) {
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      return errorResponse("Ожидается JSON", 415);
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return errorResponse(describeIssues(parsed.error), 400);
    input = parsed.data;
  }
  return Response.json((await run(input, user)) ?? { ok: true });
}
