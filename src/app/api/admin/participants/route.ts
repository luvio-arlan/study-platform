import { adminRoute, jsonOk, readJson } from "@/server/http";
import { createParticipants } from "@/server/study-service";
import { participantBatch } from "../schemas";

export const POST = adminRoute(async (request: Request) => {
  const { batchId, items } = await readJson(request, participantBatch);
  return jsonOk(await createParticipants(batchId, items), 201);
});
