import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeChain } from "@/tests/helpers/supabase-mock";
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/security/csrf", () => ({ verifyOrigin: vi.fn(() => true) }));
vi.mock("@/lib/security/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyOrigin } from "@/lib/security/csrf";
import { POST } from "@/app/api/pricing-experiment/route";
import { PRICING_COOKIE, encodePricingAssignment } from "@/lib/features/pricing-experiment";
const assignment = { visitor: "10000000-0000-4000-8000-000000000001", variant: "b" as const };
const request = (body: unknown, cookie?: string) => new NextRequest("http://localhost/api/pricing-experiment", {
  method: "POST", headers: { "Content-Type": "application/json", ...(cookie ? { cookie: `${PRICING_COOKIE}=${cookie}` } : {}) }, body: JSON.stringify(body),
});
beforeEach(() => { vi.clearAllMocks(); vi.mocked(verifyOrigin).mockReturnValue(true); vi.stubEnv("CSRF_SECRET", "test-only-experiment-key-at-least-32-characters"); });
afterEach(() => { vi.unstubAllEnvs(); });
it("records a stable consented assignment and deduplicates impressions by visitor", async () => {
  const events = makeChain({ error: null });
  vi.mocked(createAdminClient).mockReturnValue({ from: vi.fn(() => events) } as never);
  const response = await POST(request({ consent: true }, encodePricingAssignment(assignment)));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ variant: "b" });
  expect(events.upsert).toHaveBeenCalledWith(expect.objectContaining({
    visitor_id: assignment.visitor, variant: "b", event: "impression", event_key: `pricing-cta-v1:impression:${assignment.visitor}`,
  }), { onConflict: "event_key", ignoreDuplicates: true });
  expect(response.headers.get("set-cookie")).toContain("HttpOnly");
});
it("records nothing before consent, and clears assignment when consent is withdrawn", async () => {
  expect((await POST(request({ consent: false }))).headers.get("set-cookie")).toContain("Expires=");
  expect(createAdminClient).not.toHaveBeenCalled();
  expect((await POST(request({ variant: "b" }))).status).toBe(400);
});
it("rejects cross-origin impression writes", async () => {
  vi.mocked(verifyOrigin).mockReturnValue(false);
  expect((await POST(request({ consent: true }))).status).toBe(403);
  expect(createAdminClient).not.toHaveBeenCalled();
});
