import { z } from "zod";
import { loginParticipant } from "@/server/auth";
import { apiRoute, jsonError, jsonOk, readJson } from "@/server/http";
import { participantIdentity } from "@/server/study-service";

const schema = z.object({ code: z.string().trim().min(1) });

export const POST = apiRoute(async (request: Request) => {
  const { code } = await readJson(request, schema);
  const result = await loginParticipant(code);
  if (!result.ok) return jsonError(result.message, result.status);
  return jsonOk({ participant: participantIdentity(result.participant) });
});
