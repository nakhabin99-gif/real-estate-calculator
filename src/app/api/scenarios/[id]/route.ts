import { errorResponse, handle } from "../../../../server/api";
import { getDb } from "../../../../server/db";
import { deleteScenario } from "../../../../server/scenarios";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const id = Number((await context.params).id);
  if (!Number.isInteger(id)) return errorResponse("Неверный идентификатор", 400);
  return handle(request, null, () => ({ ok: deleteScenario(getDb(), id) }));
}
