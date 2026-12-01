import { getParticipantSession } from "@/server/auth";
import { apiRoute, jsonOk } from "@/server/http";
import { participantIdentity } from "@/server/study-service";

export const GET = apiRoute(async () => {
  const participant = await getParticipantSession();
  return jsonOk({ participant: participant ? participantIdentity(participant) : null });
});
