import { apiRoute, jsonOk, readJson } from "@/server/http";
import { completeIntervention } from "@/server/study-service";
import { interventionStep } from "../../schemas";

export const POST = apiRoute(async (request: Request) => {
  const { sessionNumber } = await readJson(request, interventionStep);
  return jsonOk(await completeIntervention(sessionNumber));
});
