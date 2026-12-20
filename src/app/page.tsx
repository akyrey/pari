import { getTranslations } from "next-intl/server";
import { LanguageSwitch } from "@/components/ui/language-switch";
import { SiteFooter } from "@/components/ui/site-footer";
import { CreateEventForm } from "@/components/home/create-event-form";
import { MyEvents } from "@/components/home/my-events";
import { ProfileCard } from "@/components/home/profile-card";
import { BrandMark } from "@/components/ui/brand-mark";
import { Card } from "@/components/ui/card";

const STEPS = ["step1", "step2", "step3"] as const;

export default async function HomePage() {
  const t = await getTranslations();
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <main className="flex flex-1 flex-col gap-6">
        <header className="relative overflow-hidden rounded-[var(--radius-card)] bg-brand-600 px-5 pb-5 pt-6 text-on-brand shadow-md">
          <div
            aria-hidden="true"
            className="absolute -right-10 -top-12 size-44 rounded-full bg-white/10"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-16 right-16 size-32 rounded-full bg-white/5"
          />
          <div className="relative flex items-center gap-3">
            <BrandMark size={44} inverted />
            <h1 className="flex-1 text-4xl font-black tracking-tight">{t("app.name")}</h1>
            <LanguageSwitch onBrand />
          </div>
          <p className="relative mt-3 text-lg leading-snug">{t("app.tagline")}</p>
          <ol
            aria-label={t("home.stepsLabel")}
            className="relative mt-5 grid grid-cols-3 gap-2 text-xs font-semibold"
          >
            {STEPS.map((step, index) => (
              <li key={step} className="flex flex-col gap-1 rounded-xl bg-black/15 p-2">
                <span
                  aria-hidden="true"
                  className="flex size-6 items-center justify-center rounded-full bg-on-brand text-brand-600"
                >
                  {index + 1}
                </span>
                {t(`home.${step}`)}
              </li>
            ))}
          </ol>
        </header>
        <section aria-labelledby="my-events" className="flex flex-col gap-3">
          <h2 id="my-events" className="text-lg font-bold">
            {t("home.myEvents")}
          </h2>
          <MyEvents />
        </section>
        <Card className="shadow-sm">
          <section aria-labelledby="create" className="flex flex-col gap-4">
            <h2 id="create" className="text-lg font-bold">
              {t("home.createTitle")}
            </h2>
            <CreateEventForm />
          </section>
        </Card>
        <ProfileCard />
      </main>
      <SiteFooter withLanguage={false} />
    </div>
  );
}
