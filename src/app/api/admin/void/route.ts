import { adminRoute, jsonOk, readJson } from "@/server/http";
import { voidStudyRecord } from "@/server/study-service";
import { voidRequest } from "../schemas";

export const POST = adminRoute(async (request: Request) => {
  const { targetType, recordId, reason } = await readJson(request, voidRequest);
  await voidStudyRecord(targetType, recordId, reason);
  return jsonOk({ ok: true });
});
