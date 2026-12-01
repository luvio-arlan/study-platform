import { adminRoute, jsonOk, readJson } from "@/server/http";
import { createBatch } from "@/server/study-service";
import { batchCreate } from "../schemas";

export const POST = adminRoute(async (request: Request) => {
  const batch = await createBatch(await readJson(request, batchCreate));
  return jsonOk({ batch }, 201);
});
