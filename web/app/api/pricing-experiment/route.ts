import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyOrigin } from "@/lib/security/csrf";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { PRICING_COOKIE, encodePricingAssignment, readPricingAssignment } from "@/lib/features/pricing-experiment";

export async function POST(request: NextRequest) {
  try {
    if (!verifyOrigin(request)) throw ApiError.forbidden("Invalid request origin.");
    const parsed = z.object({ consent: z.boolean() }).strict().safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw ApiError.badRequest("A consent choice is required.");
    const body = parsed.data;
    if (body.consent !== true) {
      const response = NextResponse.json({ variant: "a" });
      response.cookies.delete(PRICING_COOKIE);
      return response;
    }
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!(await checkRateLimit(`pricing-impression:${ip}`, { maxRequests: 30, windowMs: 60000 })).allowed) throw ApiError.tooManyRequests();
    const assignment = readPricingAssignment(request.cookies.get(PRICING_COOKIE)?.value)
      ?? { visitor: randomUUID(), variant: randomInt(2) === 0 ? "a" as const : "b" as const };
    const result = await createAdminClient().from("pricing_experiment_events").upsert({
      visitor_id: assignment.visitor, variant: assignment.variant, event: "impression",
      event_key: `pricing-cta-v1:impression:${assignment.visitor}`,
    }, { onConflict: "event_key", ignoreDuplicates: true });
    if (result.error) throw ApiError.internal("Could not record pricing experiment.");
    const response = NextResponse.json({ variant: assignment.variant });
    response.cookies.set(PRICING_COOKIE, encodePricingAssignment(assignment), {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86400,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) { return errorResponse(error); }
}
