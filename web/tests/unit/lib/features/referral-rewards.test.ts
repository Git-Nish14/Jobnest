import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type Stripe from "stripe";
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/features/billing-customer", () => ({ billingCustomer: vi.fn().mockResolvedValue("cus_reward") }));
import { createAdminClient } from "@/lib/supabase/admin";
import { grantReferralRewards } from "@/lib/features/referral-rewards";

const reward = { id: "reward-1", user_id: "user-1", amount: 900, currency: "usd" };
const invoice = { id: "in_1", status: "paid", amount_paid: 900, currency: "usd",
  parent: { subscription_details: { subscription: "sub_1" } } } as Stripe.Invoice;
function setup({ existing = false, claimed = true, completeError = false, currency = "usd" } = {}) {
  const rpc = vi.fn(async (name: string) => ({
    data: name === "prepare_referral_rewards" ? [reward] : name === "claim_referral_reward" ? claimed : null,
    error: completeError && name === "complete_referral_reward" ? { message: "DB unavailable" } : null,
  }));
  vi.mocked(createAdminClient).mockReturnValue({ rpc } as never);
  const stripe = {
    subscriptions: { retrieve: vi.fn().mockResolvedValue({
      metadata: { supabase_user_id: "user-2" }, items: { data: [{ price: { id: "price_pro" } }] },
    }) },
    prices: { retrieve: vi.fn().mockResolvedValue({ unit_amount: 900, currency, recurring: { interval: "month" } }) },
    customers: {
      listBalanceTransactions: vi.fn(() => (async function* () {
        if (existing) yield { id: "credit_existing", amount: -900, currency: "usd", metadata: { referral_reward_id: reward.id } };
      })()),
      createBalanceTransaction: vi.fn().mockResolvedValue({ id: "credit_new" }),
    },
  };
  return { stripe, rpc, run: (data = invoice) => grantReferralRewards(stripe as unknown as Stripe, data) };
}
beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("STRIPE_PRO_PRICE_ID", "price_pro"); });
afterEach(() => { vi.unstubAllEnvs(); });

it("issues the stored monthly credit with a stable idempotency key and marks it complete", async () => {
  const { run, stripe, rpc } = setup();
  await run();
  expect(stripe.customers.createBalanceTransaction).toHaveBeenCalledWith("cus_reward", expect.objectContaining({
    amount: -900, currency: "usd", metadata: { referral_reward_id: "reward-1" },
  }), { idempotencyKey: "referral-reward:reward-1" });
  expect(rpc).toHaveBeenCalledWith("complete_referral_reward", expect.objectContaining({ p_id: "reward-1", p_transaction: "credit_new" }));
});
it("recovers an already posted credit after a lost response without granting it again", async () => {
  const { run, stripe, rpc } = setup({ existing: true });
  await run();
  expect(stripe.customers.createBalanceTransaction).not.toHaveBeenCalled();
  expect(rpc).toHaveBeenCalledWith("complete_referral_reward", expect.objectContaining({ p_transaction: "credit_existing" }));
});
it("asks Stripe to retry when another worker holds the reward claim", async () => {
  const { run, stripe } = setup({ claimed: false });
  await expect(run()).rejects.toThrow(/retry/);
  expect(stripe.customers.createBalanceTransaction).not.toHaveBeenCalled();
});
it("does not grant rewards for free trials or unpaid invoices", async () => {
  const { run, rpc } = setup();
  await run({ ...invoice, amount_paid: 0 } as Stripe.Invoice);
  await run({ ...invoice, status: "open" } as Stripe.Invoice);
  expect(rpc).not.toHaveBeenCalled();
});
it("fails before preparing credits when the configured reward currency is inconsistent", async () => {
  const { run, rpc } = setup({ currency: "eur" });
  await expect(run()).rejects.toThrow(/currency/);
  expect(rpc).not.toHaveBeenCalled();
});
it("propagates a failed ledger write so the webhook can reconcile on retry", async () => {
  await expect(setup({ completeError: true }).run()).rejects.toThrow(/record referral/);
});
