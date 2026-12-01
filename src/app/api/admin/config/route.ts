import { adminRoute, jsonOk, readJson } from "@/server/http";
import { loadPlatformSettings, updatePlatformConfig } from "@/server/study-service";
import { configUpdate } from "../schemas";

export const GET = adminRoute(async () => jsonOk(await loadPlatformSettings()));

export const PATCH = adminRoute(async (request: Request) => {
  const config = await updatePlatformConfig(await readJson(request, configUpdate));
  return jsonOk({ config });
});
