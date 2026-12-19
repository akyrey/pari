import { getTranslations } from "next-intl/server";
import { CreateEventForm } from "@/components/home/create-event-form";
import { MyEvents } from "@/components/home/my-events";
import { ProfileCard } from "@/components/home/profile-card";
import { Card } from "@/components/ui/card";

export default async function HomePage() {
  const t = await getTranslations();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-4xl font-bold tracking-tight text-brand-600">{t("app.name")}</h1>
        <p className="text-ink-muted">{t("app.tagline")}</p>
      </header>
      <section aria-labelledby="my-events" className="flex flex-col gap-3">
        <h2 id="my-events" className="text-lg font-semibold">
          {t("home.myEvents")}
        </h2>
        <MyEvents />
      </section>
      <Card>
        <section aria-labelledby="create" className="flex flex-col gap-4">
          <h2 id="create" className="text-lg font-semibold">
            {t("home.createTitle")}
          </h2>
          <CreateEventForm />
        </section>
      </Card>
      <ProfileCard />
    </main>
  );
}
