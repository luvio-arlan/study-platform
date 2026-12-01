import { adminRoute, jsonOk, readJson } from "@/server/http";
import { deleteParticipant, updateParticipant } from "@/server/study-service";
import { participantUpdate } from "../../schemas";

export const PATCH = adminRoute(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const participant = await updateParticipant(id, await readJson(request, participantUpdate));
  return jsonOk({ participant });
});

export const DELETE = adminRoute(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  return jsonOk(await deleteParticipant(id));
});
