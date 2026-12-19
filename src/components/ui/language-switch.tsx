"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { setLocaleAction } from "@/app/actions/locale";
import { LOCALES } from "@/i18n/locale";
import { cx } from "./cx";

interface LanguageSwitchProps {
  /** Short "IT / EN" pills in light-on-brand colours, for the home hero. */
  readonly onBrand?: boolean;
}

export function LanguageSwitch({ onBrand = false }: LanguageSwitchProps) {
  const t = useTranslations("language");
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div role="group" aria-label={t("label")} className="flex gap-1">
      {LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={locale === current}
          aria-label={onBrand ? t(locale) : undefined}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await setLocaleAction(locale);
              router.refresh();
            })
          }
          className={cx(
            "min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold transition-colors",
            onBrand
              ? locale === current
                ? "bg-on-brand text-brand-700"
                : "text-on-brand hover:bg-white/15"
              : locale === current
                ? "bg-brand-600 text-on-brand"
                : "text-brand-700 hover:bg-brand-50",
          )}
        >
          {onBrand ? locale.toUpperCase() : t(locale)}
        </button>
      ))}
    </div>
  );
}
