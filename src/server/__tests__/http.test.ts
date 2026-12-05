import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiRoute, checkRateLimit, limitLogin, readJson } from "../http";

vi.mock("@/domain/state-machine", () => import("../../domain/state-machine"));
afterEach(() => vi.useRealTimers());
const post = (headers: HeadersInit, body?: BodyInit) => new Request("https://study.test/", { method: "POST", headers, body });

it("enforces same-origin headers before any write handler runs", async () => {
  const handler = vi.fn(async (request: Request) => new Response(request.method));
  const route = apiRoute(handler);
  for (const headers of [{ "sec-fetch-site": "same-site" }, { origin: "null" }, { origin: "https://other.test", host: "study.test" }] satisfies HeadersInit[]) {
    expect((await route(post(new Headers(Object.entries(headers))))).status).toBe(403);
  }
  expect(handler).not.toHaveBeenCalled();
  expect(await (await route(post({ origin: "https://study.test", "x-forwarded-host": "study.test", host: "internal" }))).text()).toBe("POST");
});

it("bounds declared and streamed bytes, checks media type and accepts exact-limit JSON", async () => {
  const body = new TextEncoder().encode('"测"');
  const schema = z.string();
  await expect(readJson(post({ "content-length": "131073" }), schema)).rejects.toMatchObject({ status: 413 });
  await expect(readJson(post({}, body), schema, 4)).rejects.toMatchObject({ status: 413 });
  await expect(readJson(post({ "content-type": "text/plain" }, body), schema)).rejects.toMatchObject({ status: 415 });
  await expect(readJson(post({ "content-type": "application/json; charset=utf-8" }, body), schema, 5)).resolves.toBe("测");
});

it("uses sliding windows and independent participant/admin login budgets", () => {
  vi.useFakeTimers();
  checkRateLimit("slides", 2, 1000);
  vi.advanceTimersByTime(500);
  checkRateLimit("slides", 2, 1000);
  vi.advanceTimersByTime(500);
  checkRateLimit("slides", 2, 1000);
  expect(() => checkRateLimit("slides", 2, 1000)).toThrow();
  for (const role of ["admin", "participant"] as const) {
    const request = post({ "x-real-ip": "192.0.2.1" });
    for (let i = 0; i < (role === "admin" ? 10 : 30); i++) limitLogin(request, role);
    expect(() => limitLogin(request, role)).toThrow(expect.objectContaining({ status: 429 }));
    expect(() => limitLogin(post({ "x-real-ip": "192.0.2.2" }), role)).not.toThrow();
  }
});
