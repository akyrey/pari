"use client";

import { useLocale, useTranslations } from "next-intl";
import type { EventParticipant } from "@/components/event/event-context";
import type { Locale } from "@/i18n/locale";
import { formatCents } from "@/lib/format/money-format";
import type { Preview } from "./draft";

interface SharePreviewProps {
  readonly preview: Preview;
  readonly participants: readonly EventParticipant[];
  readonly meId: string | null;
  readonly translateError: (code: string) => string | undefined;
}

/** Live per-family shares computed in the browser with the shared engine. */
export function SharePreview({ preview, participants, meId, translateError }: SharePreviewProps) {
  const t = useTranslations("expenses");
  const locale = useLocale() as Locale;
  if (preview.error) {
    return (
      <p
        role="status"
        className="rounded-[var(--radius-control)] bg-brand-50 px-4 py-3 text-sm font-medium text-warn"
      >
        {translateError(preview.error)}
      </p>
    );
  }
  if (!preview.shares) return null;
  const rows = participants.filter((p) => preview.shares!.has(p.id));
  return (
    <section aria-labelledby="preview-heading" className="flex flex-col gap-2">
      <h3 id="preview-heading" className="text-sm font-semibold text-ink-muted">
        {t("preview")}
      </h3>
      <ul className="divide-y divide-line rounded-[var(--radius-control)] border border-line bg-surface">
        {rows.map((p) => (
          <li key={p.id} className="flex items-center justify-between px-4 py-2.5">
            <span className={p.id === meId ? "font-semibold" : undefined}>
              {p.name}
              {p.id === meId && <span className="ml-1 text-xs text-brand-700">({t("you")})</span>}
            </span>
            <span className="font-semibold tabular-nums">
              {formatCents(preview.shares!.get(p.id)!, locale)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
