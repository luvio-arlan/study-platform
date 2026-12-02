import { z } from "zod";
import { loadParticipantConsentState, signParticipantConsent } from "@/server/consent-service";
import { apiRoute, jsonOk, readJson } from "@/server/http";

const signConsentSchema = z.object({
  confirmed: z.literal(true),
});

export const GET = apiRoute(async () => {
  return jsonOk(await loadParticipantConsentState());
});

export const POST = apiRoute(async (request: Request) => {
  await readJson(request, signConsentSchema);
  return jsonOk(await signParticipantConsent());
});
