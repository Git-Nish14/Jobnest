import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/email/ses", () => ({ sendEmail: vi.fn(), checkEmailConfig: vi.fn() }));
import { sendEmail } from "@/lib/email/ses";
import { sendWeeklyDigestEmail, type WeeklyDigestData } from "@/lib/email/nodemailer";
const data: WeeklyDigestData = {
  email: "test@example.test", displayName: "Alex", appUrl: "https://example.test",
  period: { startDate: "2026-11-30", endDate: "2026-12-07", timezone: "America/New_York" },
  stats: { applicationsLastWeek: 7, totalActive: 12, interviewsLastWeek: 2, overdueReminders: 3 },
  recentApplications: [{ company: "<Example>", position: "Engineer", status: "Interview" }],
  upcomingInterviews: [{ company: "Example", position: "Engineer", scheduledAt: "2026-12-08T01:00:00Z" }],
};
beforeEach(() => { vi.clearAllMocks(); vi.mocked(sendEmail).mockResolvedValue(undefined); });
it("renders the closed week and real totals consistently in subject, HTML and text", async () => {
  expect(await sendWeeklyDigestEmail(data)).toEqual({ success: true });
  const mail = vi.mocked(sendEmail).mock.calls[0][0];
  expect(mail.subject).toContain("7 applications last week");
  expect(mail.text).toContain("2026-11-30 through 2026-12-06 (America/New_York)");
  expect(mail.text).toContain("Applied last week: 7");
  expect(mail.text).toContain("Interviews last week: 2");
  expect(mail.text).toContain("Active pipeline now: 12");
  expect(mail.text).toContain("Overdue reminders now: 3");
  expect(mail.html).toContain("2026-11-30 through 2026-12-06");
  expect(mail.html).toContain("complete Monday-Sunday week");
  expect(mail.html).toContain("Upcoming interviews (next 7 days)");
  expect(mail.html).toContain("Mon, Dec 7");
  expect(mail.html).toContain("&lt;Example&gt;");
});
it("reports provider failure rather than a successful send", async () => {
  vi.mocked(sendEmail).mockRejectedValue(new Error("provider unavailable"));
  expect(await sendWeeklyDigestEmail(data)).toEqual({ success: false, error: "provider unavailable" });
});
