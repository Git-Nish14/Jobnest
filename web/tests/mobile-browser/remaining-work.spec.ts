import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fixture } from "./helpers";

test("Spanish selection persists and formats dates and numbers", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await fixture(page, "/remaining-work-fixture");
  await page.getByRole("combobox", { name: "Language" }).filter({ visible: true }).first().selectOption("es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("button", { name: "Historial de mensajes" })).toBeVisible();
  await expect(page.getByTestId("localized-date")).toContainText("dic");
  await expect(page.getByTestId("localized-number")).toHaveText("12.345,67");
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Idioma" }).filter({ visible: true }).first()).toHaveValue("es");
  await expect(page.getByRole("button", { name: "Historial de mensajes" })).toBeVisible();
});

test("contact message logs persist, update reply status and retain a failed draft", async ({ page }) => {
  await fixture(page, "/remaining-work-fixture");
  const messages: Array<{ id: string; subject: string; body: string; sent_at: string; reply_status: string }> = [];
  let fail = true;
  await page.route("**/api/networking/contacts/*/messages*", async route => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill({ json: { messages } });
    if (request.method() === "POST") {
      if (fail) { fail = false; return route.fulfill({ status: 500, json: { error: "Please retry" } }); }
      messages.push({ ...request.postDataJSON(), id: "message-1", reply_status: "awaiting_reply" });
      return route.fulfill({ status: 201, json: { message: messages[0] } });
    }
    if (request.method() === "PATCH") {
      Object.assign(messages[0], request.postDataJSON());
      return route.fulfill({ json: { message: messages[0] } });
    }
    return route.fulfill({ status: 405 });
  });
  const trigger = page.getByRole("button", { name: "Message history" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Messages with Alex" });
  await dialog.getByLabel("Subject", { exact: true }).fill("Recruiter follow-up");
  await dialog.getByLabel("Sent date").fill("2026-12-03T09:00");
  await dialog.getByLabel("Message notes").fill("Asked about the next interview.");
  await dialog.getByRole("button", { name: "Log message" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Please retry");
  await expect(dialog.getByLabel("Subject", { exact: true })).toHaveValue("Recruiter follow-up");
  await dialog.getByRole("button", { name: "Log message" }).click();
  await expect(dialog.getByRole("heading", { name: "Recruiter follow-up" })).toBeVisible();
  await dialog.getByLabel("Reply status").selectOption("replied");
  await expect(dialog.getByLabel("Reply status")).toHaveValue("replied");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(dialog.getByLabel("Reply status")).toHaveValue("replied");
});

test("language selection is reachable in the narrow mobile navigation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await fixture(page, "/remaining-work-fixture");
  await page.getByRole("button", { name: "Toggle menu", exact: true }).click();
  await page.getByRole("combobox", { name: "Language" }).filter({ visible: true }).first().selectOption("es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("combobox", { name: "Idioma" }).filter({ visible: true }).first()).toHaveValue("es");
});

test("chart bars support keyboard focus, announcements, Escape and a data table", async ({ page }) => {
  await fixture(page, "/remaining-work-fixture");
  const bar = page.getByRole("button", { name: "Nov 29: 2 applications" });
  await bar.focus();
  await expect(page.getByRole("tooltip")).toHaveText("2 apps");
  await expect(bar).toHaveAttribute("aria-describedby", /.+/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.getByText("View chart data", { exact: true }).first().click();
  await expect(page.getByRole("table").first()).toContainText("Nov 29");
});

test("chat actions trap keyboard focus and return it on Escape", async ({ page }) => {
  await fixture(page, "/nestai-fixture");
  const trigger = page.getByRole("button", { name: "More actions", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "NESTAi Actions" });
  await expect(dialog).toBeVisible();
  for (let index = 0; index < 7; index++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("pricing uses the control before consent and the assigned CTA after opt-in", async ({ page }) => {
  const requests: string[] = [];
  await fixture(page, "/remaining-work-fixture");
  await page.route("**/api/pricing-experiment", async route => {
    requests.push(route.request().postData() ?? "");
    await route.fulfill({ json: { variant: "b" } });
  });
  await expect(page.getByRole("button", { name: "Get Started", exact: true })).toBeVisible();
  expect(requests).toEqual([]);
  await page.evaluate(() => {
    localStorage.setItem("jobnest_cookie_consent", "all");
    window.dispatchEvent(new Event("jobnest-consent"));
  });
  await expect(page.getByRole("button", { name: "Start your Pro journey" })).toBeVisible();
  expect(requests).toHaveLength(1);
});

for (const dark of [false, true]) {
  test(`WCAG 2.1 A/AA automated checks for new workflows in ${dark ? "dark" : "light"} mode`, async ({ page }) => {
    await page.addInitScript(value => { document.addEventListener("DOMContentLoaded", () => document.documentElement.classList.toggle("dark", value)); }, dark);
    await fixture(page, "/remaining-work-fixture");
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
  });
  for (const path of ["/dashboard-charts-fixture", "/applications/new", "/forgot-password-fixture"]) {
    test(`WCAG checks ${path} in ${dark ? "dark" : "light"} mode`, async ({ page }) => {
      await page.addInitScript(value => { document.addEventListener("DOMContentLoaded", () => document.documentElement.classList.toggle("dark", value)); }, dark);
      await fixture(page, path);
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
    });
  }
}
