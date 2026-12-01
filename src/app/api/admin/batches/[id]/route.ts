import { adminRoute, jsonOk, readJson } from "@/server/http";
import { updateBatch } from "@/server/study-service";
import { batchUpdate } from "../../schemas";

export const PATCH = adminRoute(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const batch = await updateBatch(id, await readJson(request, batchUpdate));
  return jsonOk({ batch });
});
