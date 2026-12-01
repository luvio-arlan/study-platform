import { logoutAdmin } from "@/server/auth";
import { apiRoute, jsonOk } from "@/server/http";

export const POST = apiRoute(async () => {
  await logoutAdmin();
  return jsonOk({ ok: true });
});
