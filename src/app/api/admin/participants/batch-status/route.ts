import { adminRoute, jsonOk, readJson } from "@/server/http";
import { updateParticipantsStatusBatch } from "@/server/study-service";
import { participantBatchStatus } from "../../schemas";

export const POST = adminRoute(async (request: Request) => {
  const { ids, isActive } = await readJson(request, participantBatchStatus);
  return jsonOk(await updateParticipantsStatusBatch(ids, isActive));
});
