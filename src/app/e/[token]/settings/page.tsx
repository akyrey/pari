import { getTranslations } from "next-intl/server";
import { EventLifecycle } from "@/components/event/event-lifecycle";
import { EventSettingsForm } from "@/components/event/event-settings-form";
import { Card } from "@/components/ui/card";

export default async function SettingsPage() {
  const t = await getTranslations("event");
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{t("settings")}</h2>
        <EventSettingsForm />
      </Card>
      <EventLifecycle />
    </div>
  );
}
