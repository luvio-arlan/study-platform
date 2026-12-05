import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { StepAccessError } from "@/domain/state-machine";
import { hasAdminSession } from "./auth";

const headers = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status, headers });
}

export function jsonError(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status, headers });
}

export function formatZodError(error: z.ZodError) {
  return z.flattenError(error);
}

export class HttpError extends Error {
  constructor(message: string, readonly status: number, readonly details?: unknown) {
    super(message);
  }
}

export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new HttpError("请求参数无效", 400, formatZodError(result.error));
  return result.data;
}

export async function readJson<T>(request: Request, schema: z.ZodType<T>, maxBytes = 128 * 1024): Promise<T> {
  const mediaType = request.headers.get("content-type");
  if (mediaType !== null && mediaType.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new HttpError("请求体类型必须为 application/json", 415);
  }
  const tooLarge = () => new HttpError("请求体过大", 413);
  if (Number(request.headers.get("content-length")) > maxBytes) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError("请求体不是有效的 JSON", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  let input: unknown;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => undefined);
        throw tooLarge();
      }
      if (value.byteLength) chunks.push(value);
    }
    input = JSON.parse(new TextDecoder().decode(Buffer.concat(chunks, size)));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError("请求体不是有效的 JSON", 400);
  } finally {
    reader.releaseLock();
  }
  return parseInput(schema, input);
}

export function assertSameOrigin(request: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") throw new HttpError("禁止跨源写请求", 403);
  const origin = request.headers.get("origin");
  if (origin === null) return;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host && URL.canParse(origin)) {
    const url = new URL(origin);
    if (url.origin !== "null" && url.host === host.toLowerCase()) return;
  }
  throw new HttpError("禁止跨源写请求", 403);
}

const rateWindows = new Map<string, { hits: number[]; expires: number }>();
export function checkRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const hits = rateWindows.get(key)?.hits.filter((time) => time > now - windowMs) ?? [];
  if (!hits.length) {
    for (const [id, entry] of rateWindows) if (entry.expires <= now) rateWindows.delete(id);
  }
  if (hits.length >= limit || (!rateWindows.has(key) && rateWindows.size >= 10000)) {
    throw new HttpError("请求过于频繁，请稍后重试", 429);
  }
  hits.push(now);
  rateWindows.set(key, { hits, expires: now + windowMs });
}

export function limitLogin(request: Request, role: "admin" | "participant") {
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown";
  checkRateLimit(`${role}:${ip}`, role === "admin" ? 10 : 30, 60000);
}

export function apiRoute<Args extends unknown[]>(handler: (request: Request, ...args: Args) => Promise<Response>) {
  return async (request: Request, ...args: Args): Promise<Response> => {
    try {
      assertSameOrigin(request);
      return await handler(request, ...args);
    } catch (error) {
      if (error instanceof HttpError) return jsonError(error.message, error.status, error.details);
      if (error instanceof StepAccessError) return jsonError(error.message, error.statusCode);
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2025") return jsonError("记录不存在", 404);
        if (error.code === "P2002") return jsonError("该编号已存在", 409);
        if (error.code === "P2003") return jsonError("关联记录不存在", 404);
      }
      console.error("API request failed", error);
      return jsonError("服务器暂时无法处理请求", 500);
    }
  };
}

export function adminRoute<Args extends unknown[]>(handler: (request: Request, ...args: Args) => Promise<Response>) {
  return apiRoute(async (request: Request, ...args: Args) => {
    if (!await hasAdminSession()) throw new HttpError("请先登录管理端", 401);
    return handler(request, ...args);
  });
}
