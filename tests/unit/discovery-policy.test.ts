import { describe, expect, it } from "vitest";
import { isDiscoveryPolicyApproved } from "../../src/lib/discovery-config";

describe("Roblox experimental discovery policy gate", () => {
  const now = Date.parse("2026-12-16T12:00:00.000Z");

  it("stays closed unless enabled with a versioned review", () => {
    expect(isDiscoveryPolicyApproved({ enabled: "false", reviewedAt: "2026-12-16T11:00:00.000Z", policyVersion: "review-v1" }, now)).toBe(false);
    expect(isDiscoveryPolicyApproved({ enabled: "true", reviewedAt: "2026-12-16T11:00:00.000Z" }, now)).toBe(false);
    expect(isDiscoveryPolicyApproved({ enabled: "true", policyVersion: "review-v1" }, now)).toBe(false);
  });

  it("rejects future-dated and stale reviews", () => {
    expect(isDiscoveryPolicyApproved({ enabled: "true", reviewedAt: "2026-12-17T12:00:00.000Z", policyVersion: "review-v1" }, now)).toBe(false);
    expect(isDiscoveryPolicyApproved({ enabled: "true", reviewedAt: "2026-01-01T00:00:00.000Z", policyVersion: "review-v1" }, now)).toBe(false);
  });

  it("accepts a current policy review", () => {
    expect(isDiscoveryPolicyApproved({ enabled: "true", reviewedAt: "2026-12-16T11:00:00.000Z", policyVersion: "review-v1" }, now)).toBe(true);
  });
});
