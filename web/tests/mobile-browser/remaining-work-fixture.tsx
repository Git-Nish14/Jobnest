import { Navbar } from "@/components/layout/Navbar";
import { ContactMessageHistory } from "@/components/networking/contact-message-history";
import { AtelierChart } from "@/components/dashboard/atelier-chart";
import { WeekdayActivityChart } from "@/components/dashboard/weekday-activity-chart";
import { MonthlyTrendsChart } from "@/components/dashboard/monthly-trends-chart";
import { PricingPlans } from "@/components/pricing/PricingPlans";
import { formatDate, formatDateTime } from "@/lib/utils/date";
import { useLocale } from "@/components/locale-provider";
import "@/app/(public)/pricing/pricing.css";

export function RemainingWorkFixture() {
  const { locale } = useLocale();
  return <div className="db-root min-h-dvh">
    <header><Navbar user={{ email: "fixture@example.test" }} /></header>
    <main id="main-content" className="mx-auto grid max-w-5xl gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Jobnest workflows</h1>
      <section aria-label="Locale formatting">
        <p data-testid="localized-date">{formatDate("2026-12-03")}</p>
        <p data-testid="localized-datetime">{formatDateTime("2026-12-03T14:00:00Z")}</p>
        <p data-testid="localized-number">{new Intl.NumberFormat(locale).format(12345.67)}</p>
      </section>
      <ContactMessageHistory contactId="20000000-0000-4000-8000-000000000001" name="Alex" />
      <AtelierChart dailyData={[{ date: "Dec 3", count: 2 }]} weeklyData={[{ week: "Nov 29", count: 2 }, { week: "Dec 6", count: 5 }]}
        monthlyData={[{ month: "Dec 26", count: 7, offers: 1, rejections: 2 }]} />
      <WeekdayActivityChart data={[{ day: "Mon", count: 3 }, { day: "Tue", count: 4 }]} />
      <MonthlyTrendsChart data={[{ month: "Dec 26", count: 7, offers: 1, rejections: 2 }]} />
      <PricingPlans user={null} isSubscribed={false} stripeReady={true} annualReady={true} />
    </main>
  </div>;
}
