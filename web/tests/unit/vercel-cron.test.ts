import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("keeps every Vercel cron within Hobby's once-per-day frequency limit", () => {
  const { crons } = JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: Array<{ path: string; schedule: string }> };
  expect(crons.length).toBeLessThanOrEqual(100);
  expect(new Set(crons.map(cron => cron.path)).size).toBe(crons.length);
  for (const cron of crons) {
    const fields = cron.schedule.split(" ");
    expect(fields, cron.path).toHaveLength(5);
    expect(fields[0], cron.path).toMatch(/^\d{1,2}$/);
    expect(fields[1], cron.path).toMatch(/^\d{1,2}$/);
    expect(Number(fields[0])).toBeLessThan(60);
    expect(Number(fields[1])).toBeLessThan(24);
  }
});
