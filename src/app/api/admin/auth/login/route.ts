import { z } from "zod";
import { loginAdmin } from "@/server/auth";
import { apiRoute, jsonError, jsonOk, limitLogin, readJson } from "@/server/http";

const schema = z.object({ passcode: z.string() });

export const POST = apiRoute(async (request: Request) => {
  limitLogin(request, "admin");
  const { passcode } = await readJson(request, schema);
  const result = await loginAdmin(passcode);
  if (!result.ok) return jsonError(result.message, result.status);
  return jsonOk({ ok: true });
});
