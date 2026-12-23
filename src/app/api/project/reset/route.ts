import { handle } from "../../../../server/api";
import { getDb, seedProject } from "../../../../server/db";
import { saveProject } from "../../../../server/projects";

export async function POST(request: Request) {
  return handle(request, null, (_, user) => saveProject(getDb(), seedProject(), user.id));
}
