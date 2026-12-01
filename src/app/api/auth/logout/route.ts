import { logoutParticipant } from "@/server/auth";
import { apiRoute, jsonOk } from "@/server/http";

export const POST = apiRoute(async () => {
  await logoutParticipant();
  return jsonOk({ ok: true });
});
