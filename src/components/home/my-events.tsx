"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useIsClient } from "@/components/ui/use-is-client";
import { formatLongDate } from "@/lib/format/money-format";
import { forgetEvent, getMyEvents, type MyEvent } from "@/lib/local/storage";
import type { Locale } from "@/i18n/locale";

export function MyEvents() {
  return useIsClient() ? <MyEventsInner /> : null;
}

function MyEventsInner() {
  const t = useTranslations("home");
  const locale = useLocale() as Locale;
  const [events, setEvents] = useState<MyEvent[]>(getMyEvents);

  if (events.length === 0) return <p className="text-sm text-ink-muted">{t("noEvents")}</p>;

  return (
    <ul className="flex flex-col gap-2">
      {events.map((event) => (
        <li
          key={event.token}
          className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface"
        >
          <Link
            href={`/e/${event.token}`}
            className="flex min-h-14 flex-1 flex-col justify-center px-4 py-2"
          >
            <span className="font-semibold">{event.name}</span>
            <span className="text-xs text-ink-muted">{safeDate(event.date, locale)}</span>
          </Link>
          <button
            type="button"
            aria-label={`${t("forget")}: ${event.name}`}
            className="min-h-12 min-w-12 text-xl text-ink-muted hover:text-owes"
            onClick={() => {
              forgetEvent(event.token);
              setEvents(getMyEvents());
            }}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}

function safeDate(date: string, locale: Locale): string {
  try {
    return formatLongDate(date, locale);
  } catch {
    return date;
  }
}
