import { scenarioInputSchema } from "../../../lib/schema";
import { handle } from "../../../server/api";
import { getDb } from "../../../server/db";
import { createScenario, listScenarios } from "../../../server/scenarios";

export async function GET(request: Request) {
  return handle(request, null, () => listScenarios(getDb()));
}

export async function POST(request: Request) {
  return handle(request, scenarioInputSchema, ({ name, levers }, user) => ({
    id: createScenario(getDb(), name, levers, user.id),
  }));
}
