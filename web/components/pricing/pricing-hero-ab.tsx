"use client";
import { T } from "@/components/locale-provider";
import { usePricingExperiment } from "./use-pricing-experiment";
const VARIANTS = {
  a: "Start on the Free plan and upgrade to Pro when you're ready for advanced tools ? or claim a free month as a student.",
  b: "Make room for your next career move ? track applications free, then unlock more tools with Pro.",
};
export function PricingHeroSubheading() {
  const variant = usePricingExperiment();
  return <p className="text-xl text-[#55433d] max-w-lg mx-auto leading-relaxed"><T>{VARIANTS[variant]}</T></p>;
}
