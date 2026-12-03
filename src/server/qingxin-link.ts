import { createHmac } from "node:crypto";

export function signQingxinOrder(
  participantCode: string,
  order: string,
  secret: string,
): string {
  const normalizedCode = participantCode.trim().toUpperCase();
  return createHmac("sha256", secret)
    .update(`${normalizedCode}|${order}`)
    .digest("hex");
}

export function buildQingxinInterventionUrl(params: {
  baseUrl: string;
  participantCode: string;
  sessionNumber: number;
  sessionOrder: readonly number[];
  secret?: string | null;
}): string {
  try {
    const parsed = new URL(params.baseUrl);
    const normalizedCode = params.participantCode.trim().toUpperCase();
    const order = params.sessionOrder.join(",");
    parsed.searchParams.set("code", normalizedCode);
    parsed.searchParams.set("session", String(params.sessionNumber));
    if (order) {
      parsed.searchParams.set("order", order);
      const trimmedSecret = params.secret?.trim();
      if (trimmedSecret) {
        parsed.searchParams.set(
          "sig",
          signQingxinOrder(normalizedCode, order, trimmedSecret),
        );
      }
    }
    return parsed.toString();
  } catch {
    return params.baseUrl;
  }
}
