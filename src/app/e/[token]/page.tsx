import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";

export default async function ExpensesPage() {
  const t = await getTranslations("event");
  return (
    <Card>
      <p className="text-ink-muted">{t("expensesComingSoon")}</p>
    </Card>
  );
}
