"use client";

import { T } from "@/components/locale-provider";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  Search, X, ChevronDown, Loader2,
  ArrowDownAZ, ArrowUpAZ, CalendarArrowDown, CalendarArrowUp,
  CalendarDays, ChevronsUpDown, Stamp, Building2, SlidersHorizontal,
} from "lucide-react";
import { APPLICATION_STATUSES } from "@/config";
import type { ApplicationStatus } from "@/config";
import { COMPANY_TIERS } from "@/types/application";
import type { CompanyTier } from "@/types/application";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { MobileApplicationFilters } from "./mobile-application-filters";

const SORT_OPTIONS = [
  { value: "date_desc",    label: "Newest first",  icon: CalendarArrowDown },
  { value: "date_asc",     label: "Oldest first",  icon: CalendarArrowUp },
  { value: "company_asc",  label: "Company A–Z",   icon: ArrowDownAZ },
  { value: "company_desc", label: "Company Z–A",   icon: ArrowUpAZ },
  { value: "position_asc", label: "Position A–Z",  icon: ChevronsUpDown },
];

const DATE_OPTIONS = [
  { value: "all",     label: "All dates" },
  { value: "today",   label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week",    label: "This week" },
  { value: "month",   label: "This month" },
  { value: "quarter", label: "Last 3 months" },
  { value: "year",    label: "This year" },
] as const;

// All statuses shown as horizontal pills — "All" is the default
const STATUS_PILLS = ["All", ...APPLICATION_STATUSES] as const;

interface ApplicationFiltersProps {
  statusCounts?: Partial<Record<ApplicationStatus, number>>;
}

export function ApplicationFilters({ statusCounts }: ApplicationFiltersProps) {
  const router      = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState(searchParams.get("search") || "");

  const currentStatus   = searchParams.get("status") || "all";
  const currentSort     = searchParams.get("sort")   || "date_desc";
  const currentDateRange = searchParams.get("dateRange") || "all";
  const sponsorshipOnly = searchParams.get("sponsorship") === "true";
  const currentTier     = (searchParams.get("tier") || "all") as CompanyTier | "all";

  // Advanced filter count (sponsorship + tier, not status — status has its own pills)
  const advancedCount = (sponsorshipOnly ? 1 : 0) + (currentTier !== "all" ? 1 : 0);

  const push = useCallback(
    (qs: string) => startTransition(() => router.push(`/applications?${qs}`, { scroll: false })),
    [router, startTransition],
  );

  const createQS = useCallback(
    (params: Record<string, string>) => {
      const next = new URLSearchParams(searchParams.toString());
      // Any filter or sort change starts a fresh result set on page one.
      next.delete("page");
      Object.entries(params).forEach(([k, v]) => {
        if (v && v !== "all") next.set(k, v); else next.delete(k);
      });
      return next.toString();
    },
    [searchParams],
  );

  // Stable refs so effects don't capture stale closures
  const pushRef     = useRef(push);
  const createQSRef = useRef(createQS);
  useEffect(() => { pushRef.current = push; });
  useEffect(() => { createQSRef.current = createQS; });

  // Debounced search sync
  const urlSearch = searchParams.get("search") ?? "";
  const [previousUrlSearch, setPreviousUrlSearch] = useState(urlSearch);
  if (previousUrlSearch !== urlSearch) {
    setPreviousUrlSearch(urlSearch);
    setSearch(urlSearch);
  }
  useEffect(() => {
    if (search === urlSearch) return;
    const t = setTimeout(() => pushRef.current(createQSRef.current({ search })), 400);
    return () => clearTimeout(t);
  }, [search, urlSearch]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    push(createQS({ search }));
  };

  const clearSearch = () => {
    setSearch("");
    push(createQS({ search: "" }));
  };

  const clearAdvanced = () => push(createQS({ sponsorship: "", tier: "" }));

  const currentSortOption = SORT_OPTIONS.find((o) => o.value === currentSort) ?? SORT_OPTIONS[0];
  const currentDateOption = DATE_OPTIONS.find((o) => o.value === currentDateRange) ?? DATE_OPTIONS[0];

  return (
    <>
    <MobileApplicationFilters
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={handleSearchSubmit}
      onClearSearch={clearSearch}
      pending={isPending}
    />
    {/* Desktop retains its existing inline filter workspace. */}
    <div className="application-filter-workspace hidden md:block sticky top-(--app-header-height) z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 mb-4 bg-[#faf9f7]/98 dark:bg-black/98 border-b border-border/40 dark:border-white/7 pt-2 pb-2.5 shadow-[0_8px_18px_-18px_rgba(75,43,32,0.45)] dark:shadow-[0_8px_18px_-18px_rgba(0,0,0,0.9)]">

      {/* ── Row 1: Search + Sort + Advanced Filter ── */}
      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">

        {/* Search — full-width, grows to fill space */}
        <form onSubmit={handleSearchSubmit} className="relative w-full min-w-0 md:w-auto md:flex-1">
          {isPending
            ? <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#99462a] animate-spin pointer-events-none" />
            : <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#55433d]/40 pointer-events-none dark:text-white/30" />
          }
          <input
            type="text"
            className="db-filter-search w-full"
            placeholder="Search company or role…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search applications"
          />
          {search && !isPending && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-6 w-6 flex items-center justify-center rounded-md text-[#55433d]/40 hover:text-[#55433d] hover:bg-[#dbc1b9]/20 transition-colors dark:text-white/30 dark:hover:text-white/70"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </form>

        {/* Sort dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Sort: ${currentSortOption.label}`}
              title={currentSortOption.label}
              className="filter-toolbar-button h-9 flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#dbc1b9]/25 bg-[#f4f3f1] px-2.5 text-xs font-medium text-[#55433d] transition-colors hover:bg-[#e9e8e6] dark:border-white/8 dark:bg-white/6 dark:text-white/60 dark:hover:bg-white/10 md:flex-none"
            >
              <currentSortOption.icon className="h-3.5 w-3.5" />
              <span className="md:hidden">Sort</span><span className="hidden md:inline">{currentSortOption.label}</span>
              <ChevronDown className="h-3 w-3 opacity-50" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel className="text-[10px] text-[#55433d]/50 dark:text-white/30 uppercase tracking-widest font-semibold">
              <T>Sort by</T>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {SORT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => push(createQS({ sort: opt.value }))}
                  className={cn("flex items-center gap-2.5", currentSort === opt.value && "font-semibold text-[#99462a] dark:text-[#ccff00]")}
                >
                  <Icon className="h-3.5 w-3.5 opacity-60" />
                  {opt.label}
                  {currentSort === opt.value && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#99462a] dark:bg-[#ccff00]" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Applied-date filter */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Application date: ${currentDateOption.label}`}
              title={currentDateOption.label}
              data-active={currentDateRange !== "all"}
              className={cn(
                "filter-toolbar-button h-9 flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors md:flex-none",
                currentDateRange !== "all"
                  ? "border-[#99462a]/40 dark:border-[#ccff00]/30 bg-[#99462a]/8 dark:bg-[#ccff00]/8 text-[#99462a] dark:text-[#ccff00]"
                  : "border-[#dbc1b9]/25 dark:border-white/8 bg-[#f4f3f1] dark:bg-white/6 text-[#55433d] dark:text-white/60 hover:bg-[#e9e8e6] dark:hover:bg-white/10",
              )}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span className="md:hidden"><T>Date</T></span><span className="hidden md:inline">{currentDateOption.label}</span>
              <ChevronDown className="h-3 w-3 opacity-50" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel className="text-[10px] text-[#55433d]/50 dark:text-white/30 uppercase tracking-widest font-semibold">
              Application date
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {DATE_OPTIONS.map((option) => (
              <DropdownMenuItem
                key={option.value}
                onClick={() => push(createQS({ dateRange: option.value }))}
                className={cn("flex items-center gap-2.5", currentDateRange === option.value && "font-semibold text-[#99462a] dark:text-[#ccff00]")}
              >
                <CalendarDays className="h-3.5 w-3.5 opacity-60" />
                {option.label}
                {currentDateRange === option.value && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#99462a] dark:bg-[#ccff00]" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Advanced filter — sponsorship + tier */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Advanced filters"
              title="More filters"
              data-active={advancedCount > 0}
              className={cn(
                "filter-toolbar-button relative h-9 flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors md:w-9 md:flex-none md:px-0",
                advancedCount > 0
                  ? "border-[#99462a]/40 dark:border-[#ccff00]/30 bg-[#99462a]/8 dark:bg-[#ccff00]/8 text-[#99462a] dark:text-[#ccff00]"
                  : "border-[#dbc1b9]/25 dark:border-white/8 bg-[#f4f3f1] dark:bg-white/6 text-[#55433d] dark:text-white/60 hover:bg-[#e9e8e6] dark:hover:bg-white/10"
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="md:hidden"><T>Filters</T></span>
              {advancedCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 h-4 min-w-4 rounded-full bg-[#99462a] dark:bg-[#ccff00] text-white dark:text-black text-[9px] font-bold flex items-center justify-center px-0.5 leading-none">
                  {advancedCount}
                </span>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="text-[10px] text-[#55433d]/50 dark:text-white/30 uppercase tracking-widest font-semibold">
              More filters
            </DropdownMenuLabel>
            <DropdownMenuSeparator />

            {/* Sponsorship toggle */}
            <DropdownMenuItem
              onClick={() => push(createQS({ sponsorship: sponsorshipOnly ? "" : "true" }))}
              className={cn("flex items-center gap-2.5", sponsorshipOnly && "font-semibold text-[#99462a] dark:text-[#ccff00]")}
            >
              <Stamp className="h-3.5 w-3.5 opacity-60" />
              <T>Needs Sponsorship</T>
              {sponsorshipOnly && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#99462a] dark:bg-[#ccff00]" />}
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[10px] text-[#55433d]/50 dark:text-white/30 uppercase tracking-widest font-semibold">
              <T>Company tier</T>
            </DropdownMenuLabel>
            <DropdownMenuItem
              onClick={() => push(createQS({ tier: "" }))}
              className={cn("flex items-center gap-2.5", currentTier === "all" && "font-semibold text-[#99462a] dark:text-[#ccff00]")}
            >
              All tiers
              {currentTier === "all" && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#99462a] dark:bg-[#ccff00]" />}
            </DropdownMenuItem>
            {COMPANY_TIERS.map((tier) => (
              <DropdownMenuItem
                key={tier}
                onClick={() => push(createQS({ tier }))}
                className={cn("flex items-center gap-2.5", currentTier === tier && "font-semibold text-[#99462a] dark:text-[#ccff00]")}
              >
                <Building2 className="h-3.5 w-3.5 opacity-50" />
                {tier}
                {currentTier === tier && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#99462a] dark:bg-[#ccff00]" />}
              </DropdownMenuItem>
            ))}

            {advancedCount > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={clearAdvanced}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="mr-2 h-3.5 w-3.5" />
                  <T>Clear filters</T>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* ── Row 2: Status pills — horizontal scroll, no scrollbar ── */}
      {/* no-scrollbar: scrollbar hidden via dashboard.css utility */}
      <div
        className="no-scrollbar flex items-center gap-1.5 mt-2 overflow-x-auto overscroll-x-contain touch-pan-x"
        role="group"
        aria-label="Filter by status"
      >
        {STATUS_PILLS.map((s) => {
          const isAll    = s === "All";
          const isActive = isAll ? currentStatus === "all" : currentStatus === s;
          const count = isAll
            ? APPLICATION_STATUSES.reduce((sum, status) => sum + (statusCounts?.[status] ?? 0), 0)
            : (statusCounts?.[s] ?? 0);
          return (
            <button
              key={s}
              type="button"
              onClick={() => push(createQS({ status: isAll ? "" : s }))}
              aria-pressed={isActive}
              className={cn(
                "whitespace-nowrap shrink-0 rounded-full text-xs font-semibold px-2.5 py-1 transition-all duration-150",
                isActive
                  ? "bg-[#99462a] text-white dark:bg-[#ccff00] dark:text-black shadow-sm"
                  : "bg-[#f4f3f1] dark:bg-white/7 text-[#55433d] dark:text-white/55 hover:bg-[#e9e8e6] dark:hover:bg-white/12",
              )}
            >
              {s}
              {statusCounts && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "ml-1.5 rounded-full px-1.5 py-0.5 text-[9px] tabular-nums",
                    isActive ? "bg-white/18 dark:bg-black/15" : "bg-black/5 dark:bg-white/8",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Row 3: Active advanced-filter chips ── */}
      {advancedCount > 0 && (
        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
          {sponsorshipOnly && (
            <button
              type="button"
              onClick={() => push(createQS({ sponsorship: "" }))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#99462a]/10 dark:bg-[#ccff00]/10 text-[#99462a] dark:text-[#ccff00] border border-[#99462a]/20 dark:border-[#ccff00]/20 hover:bg-[#99462a]/20 transition-colors"
            >
              <Stamp className="h-2.5 w-2.5" />
              <T>Needs Sponsorship</T>
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          {currentTier !== "all" && (
            <button
              type="button"
              onClick={() => push(createQS({ tier: "" }))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#99462a]/10 dark:bg-[#ccff00]/10 text-[#99462a] dark:text-[#ccff00] border border-[#99462a]/20 dark:border-[#ccff00]/20 hover:bg-[#99462a]/20 transition-colors"
            >
              <Building2 className="h-2.5 w-2.5" />
              {currentTier}
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          {advancedCount > 1 && (
            <button
              type="button"
              onClick={clearAdvanced}
              className="text-[11px] text-muted-foreground hover:text-foreground underline underline-offset-2 transition-colors"
            >
              <T>Clear all</T>
            </button>
          )}
        </div>
      )}
    </div>
    </>
  );
}
