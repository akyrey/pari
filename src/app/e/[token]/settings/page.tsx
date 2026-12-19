import { getTranslations } from "next-intl/server";
import { EventLifecycle } from "@/components/event/event-lifecycle";
import { EventSettingsForm } from "@/components/event/event-settings-form";
import { Card } from "@/components/ui/card";
import { LanguageSwitch } from "@/components/ui/language-switch";

export default async function SettingsPage() {
  const [t, tLanguage] = await Promise.all([getTranslations("event"), getTranslations("language")]);
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{t("settings")}</h2>
        <EventSettingsForm />
      </Card>
      <Card className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{tLanguage("label")}</h2>
        <LanguageSwitch />
      </Card>
      <EventLifecycle />
    </div>
  );
}
