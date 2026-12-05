import { apiRoute, jsonOk, readJson } from "@/server/http";
import { completeIntervention } from "@/server/study-service";
import { interventionAction } from "../../schemas";

export const POST = apiRoute(async (request: Request) => {
  const { sessionNumber, recordId } = await readJson(request, interventionAction);
  return jsonOk(await completeIntervention(sessionNumber, recordId));
});
