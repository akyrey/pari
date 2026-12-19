"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { formatLongDate } from "@/lib/format/money-format";
import type { Locale } from "@/i18n/locale";
import { useEvent } from "./event-context";
import { IdentityPicker } from "./identity-picker";

export function EventHeader() {
  const t = useTranslations("event");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const { token, event, me, identityLoaded, readOnly } = useEvent();
  const [shareOpen, setShareOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = typeof window === "undefined" ? "" : `${window.location.origin}/e/${token}`;

  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: event.name, url: shareUrl });
        return;
      } catch {
        // Cancelled or unsupported: fall back to the sheet.
      }
    }
    setShareOpen(true);
  };

  return (
    <header className="sticky top-0 z-10 border-b border-line bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex max-w-md items-start gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Link href="/" aria-label="Pari" className="pt-1 text-xl font-bold text-brand-600">
          P
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{event.name}</h1>
          <p className="text-sm text-ink-muted">
            {formatLongDate(event.date, locale)}
            {readOnly && <span className="ml-2 font-medium text-warn">· {t("readonly")}</span>}
          </p>
          {identityLoaded && me && (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="mt-1 text-sm text-brand-700 underline-offset-2 hover:underline"
            >
              {t("youAre")} <strong>{me.name}</strong> · {t("changeIdentity")}
            </button>
          )}
        </div>
        <Link
          href={`/e/${token}/settings`}
          aria-label={t("settings")}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-lg hover:bg-brand-50"
        >
          ⚙︎
        </Link>
        <Button variant="secondary" className="min-h-11 px-3 text-sm" onClick={share}>
          {t("share")}
        </Button>
      </div>

      <Sheet
        open={shareOpen}
        title={t("shareTitle")}
        onClose={() => setShareOpen(false)}
        closeLabel={tc("close")}
      >
        <p className="text-sm text-ink-muted">{t("shareHint")}</p>
        <input
          readOnly
          value={shareUrl}
          aria-label={t("shareTitle")}
          className="min-h-12 rounded-[var(--radius-control)] border border-line bg-canvas px-3 font-mono text-sm"
        />
        <Button
          onClick={async () => {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
          }}
        >
          {copied ? t("linkCopied") : tc("copy")}
        </Button>
      </Sheet>

      <IdentityPicker
        open={identityLoaded && (!me || pickerOpen)}
        dismissible={Boolean(me)}
        onClose={() => setPickerOpen(false)}
      />
    </header>
  );
}
