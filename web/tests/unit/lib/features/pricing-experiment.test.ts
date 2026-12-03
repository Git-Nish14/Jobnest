import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { encodePricingAssignment, readPricingAssignment } from "@/lib/features/pricing-experiment";
const assignment = { visitor: "10000000-0000-4000-8000-000000000001", variant: "b" as const };
beforeEach(() => { vi.stubEnv("CSRF_SECRET", "test-only-experiment-key-at-least-32-characters"); });
afterEach(() => { vi.unstubAllEnvs(); });
it("round-trips a signed assignment and rejects tampered variants", () => {
  const cookie = encodePricingAssignment(assignment);
  expect(readPricingAssignment(cookie)).toEqual(assignment);
  expect(readPricingAssignment(cookie.replace(".b.", ".a."))).toBeNull();
  expect(readPricingAssignment("invalid")).toBeNull();
});
it("does not accept cookies signed with a rotated or missing key", () => {
  const cookie = encodePricingAssignment(assignment);
  vi.stubEnv("CSRF_SECRET", "a-different-test-only-key-32-characters");
  expect(readPricingAssignment(cookie)).toBeNull();
  vi.stubEnv("CSRF_SECRET", "");
  expect(readPricingAssignment(cookie)).toBeNull();
});
