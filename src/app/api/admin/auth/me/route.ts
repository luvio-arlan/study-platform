import { hasAdminSession } from "@/server/auth";
import { apiRoute, jsonOk } from "@/server/http";

export const GET = apiRoute(async () => jsonOk({ authenticated: await hasAdminSession() }));
