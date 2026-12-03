"use client";
import { useEffect } from "react";

export function getReferralCode() {
  if (typeof window === "undefined") return undefined;
  const value = new URLSearchParams(window.location.search).get("ref")
    ?? document.cookie.match(/(?:^|; )jn_referral=([0-9a-f]{8})(?:;|$)/)?.[1];
  return value && /^[0-9a-f]{8}$/i.test(value) ? value.toLowerCase() : undefined;
}
export function ReferralCapture() {
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("ref");
    if (!code || !/^[0-9a-f]{8}$/i.test(code)) return;
    if (document.cookie.match(/(?:^|; )jn_referral=/)) return;
    void fetch("/api/referrals", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }),
    }).catch(() => {});
  }, []);
  return null;
}
