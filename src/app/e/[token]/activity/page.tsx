import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import type { Locale } from "@/i18n/locale";
import { formatDiffValue } from "@/lib/format/activity-diff";
import { getDb } from "@/server/db";
import { loadEventPage } from "@/server/events/context";
import { listActivity } from "@/server/events/repository";
import { listDeletedExpenseIds } from "@/server/expenses/repository";
import { RestoreExpenseButton } from "@/components/expenses/restore-button";
import { restorableEntryIds } from "@/lib/activity/restorable";

export default async function ActivityPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { event, participants } = await loadEventPage(token);
  const db = await getDb();
  const [entries, deletedExpenses, t, format, locale] = await Promise.all([
    listActivity(db, event.id),
    listDeletedExpenseIds(db, event.id),
    getTranslations("activity"),
    getFormatter(),
    getLocale(),
  ]);
  const names = new Map(participants.map((p) => [p.id, p.name]));
  const restorable = restorableEntryIds(entries, deletedExpenses);

  if (entries.length === 0) return <p className="text-ink-muted">{t("empty")}</p>;

  return (
    <ol className="flex flex-col gap-2">
      {entries.map((entry) => {
        const diff = Object.entries(entry.diff);
        const label =
          typeof entry.diff.name === "string"
            ? entry.diff.name
            : (entry.diff.title as string | undefined);
        return (
          <li key={entry.id}>
            <Card className="flex flex-col gap-1 p-3">
              <p className="text-sm">
                <strong>
                  {(entry.actorParticipant && names.get(entry.actorParticipant)) || t("someone")}
                </strong>{" "}
                {t(entry.action)} {t(`entity.${entry.entityType}`)}
                {label && entry.action !== "update" && <> «{label}»</>}
              </p>
              {entry.action === "update" && diff.length > 0 && (
                <ul className="text-xs text-ink-muted">
                  {diff.map(([field, change]) => {
                    const [before, after] = Array.isArray(change) ? change : [undefined, change];
                    return (
                      <li key={field}>
                        {t.has(`fields.${field}`) ? t(`fields.${field}`) : field}:{" "}
                        {formatDiffValue(field, before, locale as Locale)} →{" "}
                        {formatDiffValue(field, after, locale as Locale)}
                      </li>
                    );
                  })}
                </ul>
              )}
              {restorable.has(entry.id) && (
                <RestoreExpenseButton expenseId={entry.entityId} title={label ?? ""} />
              )}
              <time dateTime={entry.createdAt.toISOString()} className="text-xs text-ink-muted">
                {format.relativeTime(entry.createdAt)}
              </time>
            </Card>
          </li>
        );
      })}
    </ol>
  );
}
