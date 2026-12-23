import { requireUser } from "./auth";
import { getDb } from "./db";
import { readProject } from "./projects";
import { listScenarios } from "./scenarios";

export async function loadPageData() {
  await requireUser();
  const db = getDb();
  return { assumptions: readProject(db), scenarios: listScenarios(db) };
}
