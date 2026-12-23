import { assumptionsSchema } from "../../../lib/schema";
import { handle } from "../../../server/api";
import { getDb } from "../../../server/db";
import { readProject, saveProject } from "../../../server/projects";

export async function GET(request: Request) {
  return handle(request, null, () => readProject(getDb()));
}

export async function PUT(request: Request) {
  return handle(request, assumptionsSchema, (assumptions, user) => saveProject(getDb(), assumptions, user.id));
}
