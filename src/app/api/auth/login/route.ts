import { z } from "zod";
import { loginParticipant } from "@/server/auth";
import { isConsentRequiredForParticipant } from "@/server/consent-service";
import { apiRoute, jsonError, jsonOk, limitLogin, readJson } from "@/server/http";
import { participantIdentity } from "@/server/study-service";

const schema = z.object({ code: z.string().trim().min(1) });

export const POST = apiRoute(async (request: Request) => {
  limitLogin(request, "participant");
  const { code } = await readJson(request, schema);
  const result = await loginParticipant(code);
  if (!result.ok) return jsonError(result.message, result.status);
  const requiresConsent = await isConsentRequiredForParticipant(result.participant);
  return jsonOk({
    participant: participantIdentity(result.participant),
    requiresConsent,
  });
});
