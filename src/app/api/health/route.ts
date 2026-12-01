import { formatShanghaiIso, formatShanghaiTime } from "@/domain/state-machine";
import { db } from "@/server/db";
import { apiRoute, jsonError, jsonOk } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = apiRoute(async () => {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    return jsonError("数据库暂时不可用", 503);
  }
  const now = new Date();
  return jsonOk({ ok: true, time: formatShanghaiIso(now), shanghaiTime: formatShanghaiTime(now), db: "ok" });
});
