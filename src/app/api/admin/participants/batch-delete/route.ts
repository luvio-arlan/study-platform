import { adminRoute, jsonOk, readJson } from "@/server/http";
import { deleteParticipantsBatch } from "@/server/study-service";
import { participantBatchDelete } from "../../schemas";

export const POST = adminRoute(async (request: Request) => {
  const { ids } = await readJson(request, participantBatchDelete);
  return jsonOk(await deleteParticipantsBatch(ids));
});
