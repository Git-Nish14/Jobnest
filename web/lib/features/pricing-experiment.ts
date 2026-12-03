import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const PRICING_COOKIE = "jn_pricing_cta_v1";
export type PricingAssignment = { visitor: string; variant: "a" | "b" };
function sign(value: string) {
  const secret = process.env.CSRF_SECRET;
  if (!secret || secret.length < 32) throw new Error("Pricing experiment signing is not configured.");
  return createHmac("sha256", secret).update(`pricing-cta-v1:${value}`).digest("hex");
}
export function encodePricingAssignment(assignment: PricingAssignment) {
  const value = `${assignment.visitor}.${assignment.variant}`;
  return `${value}.${sign(value)}`;
}
export function readPricingAssignment(value?: string): PricingAssignment | null {
  if (!value || !/^[a-f0-9-]{36}\.[ab]\.[a-f0-9]{64}$/.test(value)) return null;
  const [visitor, variant, signature] = value.split(".");
  try {
    if (!timingSafeEqual(Buffer.from(sign(`${visitor}.${variant}`)), Buffer.from(signature))) return null;
    return { visitor, variant: variant as "a" | "b" };
  } catch { return null; }
}
