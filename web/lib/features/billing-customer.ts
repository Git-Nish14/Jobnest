import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";

export async function billingCustomer(stripe: Stripe, userId: string, email?: string) {
  const admin = createAdminClient();
  const known = await admin.from("billing_customers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (known.error) throw new Error("Could not load billing customer.");
  if (known.data) return known.data.stripe_customer_id as string;
  const subscription = await admin.from("subscriptions").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (subscription.error) throw new Error("Could not load subscription customer.");
  let customerId = subscription.data?.stripe_customer_id as string | undefined;
  if (!customerId) {
    // Recover a creation whose response was lost even after Stripe's 24-hour
    // idempotency window. Never match customers by email alone.
    const found = await stripe.customers.search({ query: `metadata['supabase_user_id']:'${userId}'`, limit: 1 });
    customerId = found.data[0]?.id;
    if (!customerId) customerId = (await stripe.customers.create({
      ...(email ? { email } : {}), metadata: { supabase_user_id: userId },
    }, { idempotencyKey: `billing-customer:${userId}` })).id;
  }
  const saved = await admin.from("billing_customers").upsert({ user_id: userId, stripe_customer_id: customerId },
    { onConflict: "user_id", ignoreDuplicates: true });
  if (saved.error) throw new Error("Could not save billing customer.");
  const canonical = await admin.from("billing_customers").select("stripe_customer_id").eq("user_id", userId).single();
  if (canonical.error || !canonical.data) throw new Error("Could not resolve billing customer.");
  return canonical.data.stripe_customer_id as string;
}
