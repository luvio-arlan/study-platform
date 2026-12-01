import { apiRoute, jsonOk, readJson } from "@/server/http";
import { submitQuestionnaire } from "@/server/study-service";
import { questionnaireSubmission } from "../../schemas";

export const POST = apiRoute(async (request: Request) => {
  return jsonOk(await submitQuestionnaire(await readJson(request, questionnaireSubmission)));
});
