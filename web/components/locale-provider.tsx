"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE, translate, type Locale } from "@/lib/i18n";

const LocaleContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({ locale: "en", setLocale: () => {} });
export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, updateLocale] = useState(initialLocale);
  const router = useRouter();
  const setLocale = (next: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${next}; Max-Age=31536000; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    document.documentElement.lang = next;
    updateLocale(next);
    router.refresh();
  };
  return <LocaleContext.Provider value={{ locale, setLocale }}>{children}</LocaleContext.Provider>;
}
export function useLocale() {
  const { locale, setLocale } = useContext(LocaleContext);
  return { locale, setLocale, t: (text: string) => translate(text, locale) };
}
export function T({ children }: { children: string }) {
  const { t } = useLocale();
  return t(children);
}
export function LanguageSelector() {
  const { locale, setLocale, t } = useLocale();
  return <label className="inline-flex shrink-0 items-center text-xs">
    <span className="sr-only">{t("Language")}</span>
    <select value={locale} onChange={event => setLocale(event.target.value === "es" ? "es" : "en")}
      className="min-h-11 max-w-25 rounded-lg border border-border bg-background px-2 text-foreground" aria-label={t("Language")}>
      <option value="en" lang="en">English</option><option value="es" lang="es">Español</option>
    </select>
  </label>;
}
