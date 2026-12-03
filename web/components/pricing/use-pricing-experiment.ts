"use client";
import { useEffect, useSyncExternalStore } from "react";

let variant: "a" | "b" = "a";
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
const subscribe = (callback: () => void) => { listeners.add(callback); return () => { listeners.delete(callback); }; };
function hasConsent() {
  try { return localStorage.getItem("jobnest_cookie_consent") === "all"; } catch { return false; }
}
async function refresh() {
  if (!hasConsent()) {
    variant = "a"; listeners.forEach(callback => callback());
    // A late assignment response must not restore a cookie after withdrawal.
    if (pending) {
      await pending;
      await fetch("/api/pricing-experiment", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: false }) }).catch(() => {});
    }
    return;
  }
  if (pending) return pending;
  pending = fetch("/api/pricing-experiment", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ consent: true }),
  }).then(async response => {
    if (!response.ok) return;
    const data = await response.json();
    variant = hasConsent() && data.variant === "b" ? "b" : "a";
    listeners.forEach(callback => callback());
  }).catch(() => {}).finally(() => { pending = null; });
  return pending;
}
export function usePricingExperiment() {
  const current = useSyncExternalStore(subscribe, () => variant, () => "a" as const);
  useEffect(() => {
    void refresh();
    const changed = () => { void refresh(); };
    window.addEventListener("jobnest-consent", changed);
    window.addEventListener("storage", changed);
    return () => { window.removeEventListener("jobnest-consent", changed); window.removeEventListener("storage", changed); };
  }, []);
  return current;
}
