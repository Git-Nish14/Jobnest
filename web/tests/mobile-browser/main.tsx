import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LocaleProvider } from "@/components/locale-provider";
import { preferredLocale } from "@/lib/i18n";
import { RemainingWorkFixture } from "./remaining-work-fixture";
import NestAiPage from "@/app/(dashboard)/nestai/page";
import { RoadmapFixture } from "./roadmap-fixture";
import { AtelierStatsCard } from "@/components/dashboard/atelier-stats-card";
import { AtelierStatusChart } from "@/components/dashboard/atelier-status-chart";
import { MonthlyTrendsChart } from "@/components/dashboard/monthly-trends-chart";
import { WeekdayActivityChart } from "@/components/dashboard/weekday-activity-chart";
import { StageFunnelChart } from "@/components/dashboard/stage-funnel-chart";
import * as PageSkeletons from "@/components/common/skeletons";
import { Toaster } from "sonner";
import { ApplicationFilters } from "@/components/applications/application-filters";
import { ApplicationsList } from "@/components/applications/applications-list";
import { ApplicationsHeader } from "@/components/applications/applications-header";
import { KanbanBoard } from "@/components/applications/kanban-board";
import { ApplicationForm } from "@/components/forms/application-form";
import { StatusPicker } from "@/components/applications/status-picker";
import { BottomTabBar } from "@/components/layout/BottomTabBar";
import { Navbar } from "@/components/layout/Navbar";
import { LandingHeader } from "@/components/layout/LandingHeader";
import { TouchScrollGuard } from "@/components/layout/TouchScrollGuard";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { DocPreviewDialog } from "@/components/documents/DocPreviewDialog";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import { CommandPalette } from "@/components/ui/command-palette";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  Select, SelectTrigger, SelectContent, SelectItem, SelectValue,
  Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from "@/components/ui";
import type { ApplicationStatus } from "@/config/constants";
import { usePathname, useSearchParams } from "./mocks/navigation";
import { applications } from "./fixtures";
import "@/app/globals.css";
import "@/app/(dashboard)/dashboard.css";
import "@/app/landing.css";

function Controls() {
  const [status, setStatus] = useState<ApplicationStatus>("Applied");
  const [selection, setSelection] = useState("Option 1");
  const [changes, setChanges] = useState(0);
  const [controlledOpen, setControlledOpen] = useState(false);
  const [pointerDowns, setPointerDowns] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  return <main className="mx-auto max-w-xl space-y-5 p-6">
    <h1>Touch regression controls</h1>
    <output data-testid="changes">{changes}</output>
    <output data-testid="pointer-downs">{pointerDowns}</output>
    <div className="h-40" aria-hidden="true" />
    <div data-testid="status-control"><StatusPicker status={status} company="Fixture" position="Engineer" onChange={(value) => { setStatus(value); setChanges((n) => n + 1); }} /></div>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="db-btn-page-primary" ref={trigger} onPointerDown={() => setPointerDowns((n) => n + 1)}>Uncontrolled actions</button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-48 overflow-y-auto" align="start">
        {Array.from({ length: 20 }, (_, n) => <DropdownMenuItem key={n} onSelect={() => setChanges((value) => value + 1)}>Action {n + 1}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
    <DropdownMenu open={controlledOpen} onOpenChange={setControlledOpen}>
      <DropdownMenuTrigger className="db-btn-page-primary">Controlled actions</DropdownMenuTrigger>
      <DropdownMenuContent><DropdownMenuItem onSelect={() => setChanges((n) => n + 1)}>Controlled action</DropdownMenuItem></DropdownMenuContent>
    </DropdownMenu>
    <Select value={selection} onValueChange={(value) => { setSelection(value); setChanges((n) => n + 1); }}>
      <SelectTrigger aria-label="Fixture select"><SelectValue /></SelectTrigger>
      <SelectContent className="max-h-48">
        {Array.from({ length: 20 }, (_, n) => <SelectItem key={n} value={`Option ${n + 1}`}>Option {n + 1}</SelectItem>)}
      </SelectContent>
    </Select>
    <button type="button" className="db-btn-page-primary" onClick={() => trigger.current?.focus()}>Focus action trigger</button>
    <Dialog>
      <DialogTrigger className="db-btn-page-primary">Open centered dialog</DialogTrigger>
      <DialogContent>
        <DialogTitle>Centered dialog fixture</DialogTitle>
        <DialogDescription>The default dialog placement remains centered.</DialogDescription>
      </DialogContent>
    </Dialog>
    <div className="h-[1600px]" aria-hidden="true" />
  </main>;
}

function DocxFixture() {
  const [open, setOpen] = useState(true);
  return open ? <DocPreviewDialog doc={{
    id: 'fixture-docx', user_id: 'fixture-user', application_id: null,
    label: 'DOCX regression', storage_path: 'fixture-user/preview.docx',
    mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size_bytes: 1000, is_current: true, is_master: true,
    uploaded_at: '2026-01-01T00:00:00Z', original_name: 'preview.docx',
  }} onClose={() => setOpen(false)} /> : <button onClick={() => setOpen(true)}>Open DOCX</button>;
}

function App() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  if (pathname === "/remaining-work-fixture") return <RemainingWorkFixture />;
  if (pathname === "/nestai-fixture") return <main id="main-content"><NestAiPage /></main>;
  if (pathname === "/dashboard-charts-fixture") return <main className="db-root space-y-4 p-4">
    <AtelierStatsCard label="Applications" value="12" icon={null} bgClass="" footer="This month" />
    <AtelierStatusChart data={[{ status: "Applied", count: 10 }, { status: "Offer", count: 2 }]} total={12} />
    <MonthlyTrendsChart data={[{ month: "Nov", count: 12, rejections: 1, offers: 2 }]} />
    <WeekdayActivityChart data={[{ day: "Mon", count: 12 }]} />
    <StageFunnelChart data={[{ stage: "Applied", count: 12 }, { stage: "Offer", count: 2 }]} />
  </main>;
  if (pathname === "/forgot-password-fixture") return <ForgotPasswordPage />;
  if (pathname === "/command-palette-fixture") return <main><h1>Command palette fixture</h1><CommandPalette /></main>;
  if (searchParams.has("navigation-fixture")) {
    return <div className="db-root min-h-dvh">
      {pathname === "/" ? <LandingHeader /> : <Navbar user={{ email: "fixture@example.test" }} />}
      <main className="h-[1800px] p-4"><h1>Navigation fixture</h1></main>
      {pathname !== "/" && <BottomTabBar />}
    </div>;
  }
  if (pathname === "/skeleton-fixture") {
    const name = searchParams.get("component") as keyof typeof PageSkeletons;
    const Component = PageSkeletons[name] ?? PageSkeletons.GenericPageSkeleton;
    return <div className="db-root min-h-dvh">
      <header className="h-14 border-b sm:h-16" aria-hidden="true" />
      <main className="mx-auto max-w-7xl px-4 pt-4 pb-36 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8"><Component /></main>
    </div>;
  }
  const isControls = pathname === "/controls";
  if (pathname === "/roadmap-fixture") return <RoadmapFixture />;
  const isEdit = pathname.endsWith("/edit");
  const isNew = pathname.endsWith("/new");
  if (pathname === '/notification-fixture') return <div className="p-8"><NotificationBell /></div>;
  if (pathname === '/docx-fixture') return <DocxFixture />;
  return <div className="db-root min-h-screen">
    <TouchScrollGuard />
    <Toaster />
    {isControls ? <Controls /> : <>
      <header className="sticky top-0 z-40 flex h-14 items-center border-b border-border bg-background px-4 sm:h-16"><span className="font-semibold">Jobnest</span></header>
      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-8">
        {isEdit || isNew ? <div className="application-page-shell mx-auto max-w-3xl">
          <ApplicationForm application={isEdit ? applications[0] : undefined} userId="fixture-user" initialDocuments={isEdit ? [{ id: "fixture-resume", label: "Resume", storage_path: "fixture/resume.pdf", original_name: "Senior_Software_Engineer_Developer_Experience_and_Infrastructure_Resume_2026.pdf" }] : undefined} />
        </div> : <>
          <ApplicationsHeader />
          <ApplicationFilters statusCounts={{ Applied: 4, Interview: 2, "Phone Screen": 1 }} />
          {searchParams.get("view") === "kanban"
            ? <KanbanBoard applications={applications} />
            : <ApplicationsList applications={applications} total={87} currentPage={1} totalPages={9} pageSize={10} />}
        </>}
      </main>
      <BottomTabBar />
    </>}
  </div>;
}

createRoot(document.getElementById("root")!).render(<LocaleProvider initialLocale={preferredLocale()}><App /></LocaleProvider>);
