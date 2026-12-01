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

export async function readJson<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const input: unknown = await request.json().catch(() => {
    throw new HttpError("请求体不是有效的 JSON", 400);
  });
  return parseInput(schema, input);
}

export function apiRoute<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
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

export function adminRoute<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return apiRoute(async (...args: Args) => {
    if (!await hasAdminSession()) throw new HttpError("请先登录管理端", 401);
    return handler(...args);
  });
}
