import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { loginFeatureAccount } from "./helpers/feature-account";

test("authenticated chat creates a session, saves a follow-up and exports a real PDF", async ({ page }) => {
  await loginFeatureAccount(page);
  let sessionId: string | undefined;
  const question = `[E2E ${randomUUID()}] Help me prepare for an interview.`;
  // Only the paid AI provider response is stubbed. Authentication, session and
  // message persistence, ownership checks and PDF rendering use the real app.
  await page.route("**/api/nesta-ai", route => route.fulfill({
    contentType: "text/plain; charset=utf-8",
    body: "Start with a concise introduction.\nFOLLOW_UPS: [Practice an introduction] | [Plan my preparation]",
  }));
  page.on("response", async response => {
    if (response.url().endsWith("/api/nesta-ai/sessions") && response.request().method() === "POST" && response.ok()) {
      sessionId = (await response.json()).session.id;
    }
  });
  try {
    await page.goto("/nestai");
    await page.getByPlaceholder("Ask NESTAi anything...").fill(question);
    await page.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(page.getByText("Start with a concise introduction.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Practice an introduction", exact: true }).click();
    await expect.poll(async () => {
      if (!sessionId) return false;
      const result = await page.request.get(`/api/nesta-ai/sessions/${sessionId}`);
      if (!result.ok()) return false;
      const messages = (await result.json()).session.messages;
      return messages.some((message: { role: string; content: string }) => message.role === "user" && message.content === "Practice an introduction");
    }, { timeout: 15000 }).toBe(true);
    if (await page.getByRole("button", { name: "More actions", exact: true }).isVisible()) {
      await page.getByRole("button", { name: "More actions", exact: true }).click();
    }
    const download = page.waitForEvent("download");
    await page.locator('a[download][href$="/export-pdf"]').filter({ visible: true }).first().click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/\.pdf$/i);
    expect((await readFile((await file.path())!)).subarray(0, 5).toString()).toBe("%PDF-");
  } finally {
    test.setTimeout(test.info().timeout + 15000);
    if (sessionId) expect((await page.request.delete(`/api/nesta-ai/sessions/${sessionId}`, {
      headers: { Origin: new URL(page.url()).origin },
    })).ok()).toBe(true);
  }
});
