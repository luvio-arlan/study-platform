import { describe, expect, it } from "vitest";
import { buildQingxinInterventionUrl, signQingxinOrder } from "../qingxin-link";

describe("buildQingxinInterventionUrl", () => {
  it("appends code, session, order, and deterministic HMAC sig when secret is set", () => {
    const url = new URL(
      buildQingxinInterventionUrl({
        baseUrl: "https://qing.echoxai.net/study",
        participantCode: "g2-02",
        sessionNumber: 2,
        sessionOrder: [1, 2, 5, 8],
        secret: "test-shared-secret",
      }),
    );
    expect(url.searchParams.get("code")).toBe("G2-02");
    expect(url.searchParams.get("session")).toBe("2");
    expect(url.searchParams.get("order")).toBe("1,2,5,8");
    expect(url.searchParams.get("sig")).toBe(
      signQingxinOrder("G2-02", "1,2,5,8", "test-shared-secret"),
    );
  });

  it("omits sig when secret is absent or blank", () => {
    const url = new URL(
      buildQingxinInterventionUrl({
        baseUrl: "https://qing.echoxai.net/study",
        participantCode: "G2-02",
        sessionNumber: 1,
        sessionOrder: [1, 2, 5, 8],
        secret: "   ",
      }),
    );
    expect(url.searchParams.get("order")).toBe("1,2,5,8");
    expect(url.searchParams.get("sig")).toBeNull();
  });
});
