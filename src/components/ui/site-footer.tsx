import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitch } from "./language-switch";

export async function SiteFooter({ withLanguage = true }: { readonly withLanguage?: boolean }) {
  const t = await getTranslations("footer");
  return (
    <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-ink-muted">
      {withLanguage ? <LanguageSwitch /> : <span />}
      <nav aria-label={t("label")} className="flex gap-4">
        <Link
          href="/privacy"
          className="flex min-h-11 items-center underline-offset-4 hover:underline"
        >
          {t("privacy")}
        </Link>
      </nav>
    </footer>
  );
}
