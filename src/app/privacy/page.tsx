import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { SiteFooter } from "@/components/ui/site-footer";
import { env } from "@/lib/env";

const SECTIONS = [
  "data",
  "photos",
  "device",
  "ip",
  "processors",
  "retention",
  "rights",
  "contact",
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return { title: t("title") };
}

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");
  const contact = env().PRIVACY_CONTACT ?? t("contactPending");
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-4 py-6">
      <main className="flex flex-col gap-4">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-1 self-start font-semibold text-brand-700"
        >
          <ChevronLeftIcon size={22} />
          {t("back")}
        </Link>
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold">{t("title")}</h1>
          <p className="text-sm text-ink-muted">{t("updated")}</p>
        </header>
        <p className="text-base">{t("intro")}</p>
        <Card className="flex flex-col gap-5">
          {SECTIONS.map((section) => (
            <section
              key={section}
              aria-labelledby={`privacy-${section}`}
              className="flex flex-col gap-1"
            >
              <h2 id={`privacy-${section}`} className="text-lg font-semibold">
                {t(`sections.${section}.title`)}
              </h2>
              <p className="text-base leading-relaxed text-ink">
                {t(`sections.${section}.body`, { contact })}
              </p>
            </section>
          ))}
        </Card>
      </main>
      <SiteFooter />
    </div>
  );
}
