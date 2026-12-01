import { adminRoute, jsonOk, parseInput } from "@/server/http";
import { buildAdminOverview } from "@/server/study-service";
import { overviewQuery } from "../schemas";

export const GET = adminRoute(async (request: Request) => {
  const filters = parseInput(overviewQuery, Object.fromEntries(new URL(request.url).searchParams));
  return jsonOk(await buildAdminOverview(filters));
});
