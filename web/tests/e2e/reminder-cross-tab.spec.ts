import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { loginFeatureAccount, requireFeatureAccount } from "./helpers/feature-account";

test("creating and completing an overdue reminder updates another tab without reload", async ({ page, context }) => {
  requireFeatureAccount();
  await loginFeatureAccount(page);
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } });
  const auth = await client.auth.signInWithPassword({ email: process.env.E2E_TEST_EMAIL!, password: process.env.E2E_TEST_PASSWORD! });
  expect(auth.error).toBeNull();
  const userId = auth.data.user!.id;
  const title = `[E2E cross-tab ${randomUUID()}] Follow up`;
  const observer = await context.newPage();
  let subscribed = false;
  observer.on("websocket", socket => socket.on("framereceived", frame => {
    try {
      const raw = JSON.parse(String(frame.payload));
      const message = Array.isArray(raw) ? { topic: raw[2], event: raw[3], payload: raw[4] } : raw;
      if (message.topic === `realtime:notif-bell-${userId}` && message.event === "phx_reply"
        && message.payload?.status === "ok" && message.payload?.response?.postgres_changes?.length) subscribed = true;
    } catch { /* Ignore heartbeats. */ }
  }));
  try {
    await observer.goto("/dashboard");
    await expect.poll(() => subscribed, { timeout: 15000 }).toBe(true);
    const baseline = await (await observer.request.get("/api/notifications/count")).json() as { total: number };
    const bell = observer.getByRole("button", { name: /notification.*(?:click to view|no new alerts)/i });
    const badge = bell.locator('span[aria-hidden="true"]');
    const marker = randomUUID();
    await observer.evaluate(value => Object.assign(window, { __crossTabMarker: value }), marker);
    let navigations = 0;
    observer.on("framenavigated", frame => { if (frame === observer.mainFrame()) navigations++; });
    await page.goto("/reminders");
    await page.getByRole("button", { name: /add reminder|new reminder/i }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title", { exact: false }).fill(title);
    await dialog.getByLabel("Remind At", { exact: false }).fill(new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 16));
    await dialog.getByRole("button", { name: "Create Reminder", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const badgeText = (count: number) => count > 99 ? "99+" : String(count);
    await expect(badge).toHaveText(badgeText(baseline.total + 1), { timeout: 10000 });
    await expect(bell).toHaveAttribute("aria-label", new RegExp(`^${baseline.total + 1} notification`));
    await page.getByRole("button", { name: `Mark "${title}" as complete`, exact: true }).click();
    if (baseline.total) await expect(badge).toHaveText(badgeText(baseline.total), { timeout: 10000 });
    else await expect(badge).toHaveCount(0, { timeout: 10000 });
    expect(await observer.evaluate(() => (window as unknown as Record<string, unknown>).__crossTabMarker)).toBe(marker);
    expect(navigations).toBe(0);
  } finally {
    const cleanup = await client.from("reminders").delete().eq("user_id", userId).eq("title", title);
    expect(cleanup.error).toBeNull();
    await client.auth.signOut({ scope: "local" });
    await observer.close();
  }
});
