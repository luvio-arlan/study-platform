import { apiRoute, jsonOk } from "@/server/http";
import { loadParticipantProgress } from "@/server/study-service";

export const GET = apiRoute(async () => jsonOk(await loadParticipantProgress()));
