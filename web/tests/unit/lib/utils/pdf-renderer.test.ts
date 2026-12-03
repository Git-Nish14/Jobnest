import { createElement } from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { PDFParse } from "pdf-parse";
import { describe, expect, it } from "vitest";
import { WeeklyReportPDF } from "@/components/pdf/WeeklyReportPDF";
import { SearchHistoryPDF } from "@/components/pdf/SearchHistoryPDF";
import { OfferComparisonPDF } from "@/components/salary/OfferComparisonPDF";
import { ChatPDFDocument } from "@/components/nestai/ChatPDFDocument";
import type { DashboardAnalytics, SalaryDetails } from "@/types";

const generatedAt = "December 1, 2026";
const analytics: DashboardAnalytics = {
  totalApplications: 2, thisWeek: 2, thisMonth: 2, responseRate: 50,
  averageTimeToResponse: 5, interviewToOfferRate: null, ghostRate: null,
  activePipeline: 1, weeklyMomentum: 100, topSource: null,
  statusDistribution: [{ status: "Applied", count: 1 }, { status: "Offer", count: 1 }],
  dailyTrends: [], weeklyTrends: [{ week: "Nov 29", count: 2 }],
  monthlyTrends: [{ month: "Dec 26", count: 2, offers: 1, rejections: 0 }],
  topCompanies: [], upcomingInterviews: [], pendingReminders: [],
  avgSalaryBySource: [], sourceEffectiveness: [],
  stageFunnel: [{ stage: "Applied", count: 2 }, { stage: "Offer", count: 1 }],
  weekdayActivity: [], tierResponseRate: [],
};
const salary: SalaryDetails = {
  id: "salary-1", application_id: "app-1", base_salary: 120000,
  currency: "USD", salary_type: "yearly", bonus: 10000,
  equity: null, equity_details: null, signing_bonus: null,
  health_insurance: true, dental_insurance: false, vision_insurance: false,
  retirement_401k: true, retirement_match: null, retirement_match_percent: 4,
  retirement_match_cap: null, pto_days: 20, remote_work: "Remote",
  other_benefits: null, initial_offer: null, final_offer: null,
  negotiation_notes: null, state_of_work: "TX", annual_hours_worked: 2080,
  created_at: "2026-12-01T12:00:00Z", updated_at: "2026-12-01T12:00:00Z",
};

// Route tests mock the renderer. These exercise the actual templates, layout,
// fonts and PDF output so dependency upgrades cannot silently break exports.
describe("PDF export rendering", () => {
  it.each([
    ["weekly", createElement(WeeklyReportPDF, { analytics, goal: 5, generatedAt }), "Weekly Cadence Report"],
    ["history", createElement(SearchHistoryPDF, {
      analytics, generatedAt, applications: [{
        company: "Acme", position: "Engineer", status: "Offer",
        applied_date: "2026-12-01", source: "Referral",
      }],
    }), "Job Search Report"],
    ["salary", createElement(OfferComparisonPDF, {
      offers: [{ company: "Acme", position: "Engineer", salary }], generatedAt,
    }), "Offer Comparison"],
    ["chat", createElement(ChatPDFDocument, {
      title: "Interview preparation", createdAt: "2026-12-01T12:00:00Z",
      messages: [{ role: "assistant", content: "Practice your introduction.", createdAt: "2026-12-01T12:01:00Z" }],
    }), "Practice your introduction."],
  ] as const)("renders a readable %s export", async (_name, document, expectedText) => {
    const buffer = await renderToBuffer(document);
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      expect(result.total).toBeGreaterThan(0);
      expect(result.text).toContain(expectedText);
    } finally {
      await parser.destroy();
    }
  });
});
