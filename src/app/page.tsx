import { getTranslations } from "next-intl/server";

export default async function HomePage() {
  const t = await getTranslations("app");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5 py-10">
      <h1 className="text-5xl font-bold tracking-tight text-brand-600">{t("name")}</h1>
      <p className="text-lg text-ink">{t("tagline")}</p>
      <p className="text-sm text-ink-muted">{t("comingSoon")}</p>
    </main>
  );
}
