import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { ApiError, errorResponse, successResponse } from "@/lib/api/errors";
import { verifyOrigin } from "@/lib/security/csrf";
import { billingCustomer } from "@/lib/features/billing-customer";
import { PRICING_COOKIE, readPricingAssignment } from "@/lib/features/pricing-experiment";

export async function POST(request: NextRequest) {
  try {
    if (!verifyOrigin(request)) throw ApiError.forbidden("Invalid request origin.");
    if (!isStripeConfigured()) {
      throw ApiError.serviceUnavailable(
        "Stripe is not configured. Please contact support."
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) throw ApiError.unauthorized();

    // Optional body: { interval?: "monthly" | "annual", trial?: boolean }
    const body = await request.json().catch(() => ({}));
    const useAnnual =
      body.interval === "annual" &&
      Boolean(process.env.STRIPE_PRO_ANNUAL_PRICE_ID);
    const trial = body.trial === true;

    const priceId = useAnnual
      ? process.env.STRIPE_PRO_ANNUAL_PRICE_ID!
      : process.env.STRIPE_PRO_PRICE_ID!;

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const stripe = getStripe();
    const supabaseAdmin = createAdminClient();

    // Find existing Stripe customer for this user
    const { data: existing } = await supabaseAdmin
      .from("subscriptions")
      .select("stripe_customer_id, plan, status")
      .eq("user_id", user.id)
      .maybeSingle();

    // Block duplicate active subscriptions
    if (existing?.plan === "pro" && existing?.status === "active") {
      throw ApiError.conflict("You already have an active Pro subscription.");
    }

    const customerId = await billingCustomer(stripe, user.id, user.email);
    const assignment = readPricingAssignment(request.cookies.get(PRICING_COOKIE)?.value);
    const attribution: Record<string, string> = assignment ? { pricing_visitor: assignment.visitor, pricing_variant: assignment.variant } : {};

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${appUrl}/pricing?success=true`,
      cancel_url: `${appUrl}/pricing?canceled=true`,
      client_reference_id: user.id,
      metadata: attribution,
      subscription_data: {
        metadata: { supabase_user_id: user.id, ...attribution },
        ...(trial && { trial_period_days: 30 }),
      },
      allow_promotion_codes: true,
    });

    if (assignment) {
      const result = await supabaseAdmin.from("pricing_experiment_events").upsert({
        visitor_id: assignment.visitor, variant: assignment.variant, event: "checkout",
        event_key: `pricing-cta-v1:checkout:${session.id}`,
      }, { onConflict: "event_key", ignoreDuplicates: true });
      if (result.error) throw ApiError.internal("Could not record checkout attribution.");
    }
    return successResponse({ url: session.url });
  } catch (err) {
    return errorResponse(err);
  }
}
