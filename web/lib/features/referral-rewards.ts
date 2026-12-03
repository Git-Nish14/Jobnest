import "server-only";
import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { billingCustomer } from "./billing-customer";

interface Reward { id: string; user_id: string; amount: number; currency: string }

export async function grantReferralRewards(stripe: Stripe, invoice: Stripe.Invoice) {
  if (invoice.status !== "paid" || invoice.amount_paid <= 0) return;
  const subscriptionId = invoice.parent?.subscription_details?.subscription;
  if (!subscriptionId) return;
  const subscription = await stripe.subscriptions.retrieve(typeof subscriptionId === "string" ? subscriptionId : subscriptionId.id);
  const userId = subscription.metadata.supabase_user_id;
  if (!userId || !process.env.STRIPE_PRO_PRICE_ID) return;
  const admin = createAdminClient();
  // Only our configured Pro prices qualify, including the first invoice after a trial.
  const proPrices = [process.env.STRIPE_PRO_PRICE_ID, process.env.STRIPE_PRO_ANNUAL_PRICE_ID].filter(Boolean);
  if (!subscription.items.data.some(item => proPrices.includes(item.price.id))) return;
  const price = await stripe.prices.retrieve(process.env.STRIPE_PRO_PRICE_ID);
  if (!price.unit_amount || price.currency !== invoice.currency || price.recurring?.interval !== "month") {
    throw new Error("Referral reward requires a monthly Pro price in the invoice currency.");
  }
  const prepared = await admin.rpc("prepare_referral_rewards", {
    p_referee: userId, p_invoice: invoice.id, p_amount: price.unit_amount, p_currency: price.currency,
  });
  if (prepared.error) throw new Error("Could not prepare referral rewards.");
  for (const reward of (prepared.data ?? []) as Reward[]) {
    const token = randomUUID();
    const claim = await admin.rpc("claim_referral_reward", { p_id: reward.id, p_token: token });
    if (claim.error || !claim.data) throw new Error("Referral reward is being processed; retry this webhook.");
    const customerId = await billingCustomer(stripe, reward.user_id);
    // Reconcile the permanent Stripe ledger before retrying. An idempotency key
    // alone expires and cannot protect a webhook replay several days later.
    let transactionId: string | undefined;
    for await (const transaction of stripe.customers.listBalanceTransactions(customerId, { limit: 100 })) {
      if (transaction.metadata?.referral_reward_id === reward.id) {
        if (transaction.amount !== -reward.amount || transaction.currency !== reward.currency) throw new Error("Referral credit ledger mismatch.");
        transactionId = transaction.id; break;
      }
    }
    if (!transactionId) transactionId = (await stripe.customers.createBalanceTransaction(customerId, {
      amount: -reward.amount, currency: reward.currency,
      description: "Jobnest referral: one month of Pro credit",
      metadata: { referral_reward_id: reward.id },
    }, { idempotencyKey: `referral-reward:${reward.id}` })).id;
    const complete = await admin.rpc("complete_referral_reward", { p_id: reward.id, p_token: token, p_transaction: transactionId });
    if (complete.error) throw new Error("Could not record referral credit.");
  }
}
