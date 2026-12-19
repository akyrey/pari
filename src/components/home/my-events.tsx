"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { CloseIcon } from "@/components/ui/icons";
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
          className="flex items-center gap-1 rounded-[var(--radius-control)] border border-line bg-surface shadow-xs transition-shadow hover:shadow-sm"
        >
          <Link
            href={`/e/${event.token}`}
            className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-3 py-2"
          >
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-lg font-black text-brand-700"
            >
              {event.name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-semibold">{event.name}</span>
              <span className="text-xs text-ink-muted">{safeDate(event.date, locale)}</span>
            </span>
          </Link>
          <button
            type="button"
            aria-label={`${t("forget")}: ${event.name}`}
            className="flex size-12 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-canvas hover:text-owes"
            onClick={() => {
              forgetEvent(event.token);
              setEvents(getMyEvents());
            }}
          >
            <CloseIcon size={20} />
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
