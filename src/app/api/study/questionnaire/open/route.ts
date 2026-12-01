import { apiRoute, jsonOk, readJson } from "@/server/http";
import { openQuestionnaire } from "@/server/study-service";
import { questionnaireStep } from "../../schemas";

export const POST = apiRoute(async (request: Request) => {
  return jsonOk(await openQuestionnaire(await readJson(request, questionnaireStep)));
});
