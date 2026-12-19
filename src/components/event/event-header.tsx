"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SettingsIcon, ShareIcon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { useIsClient } from "@/components/ui/use-is-client";
import { formatLongDate } from "@/lib/format/money-format";
import type { Locale } from "@/i18n/locale";
import { useEvent } from "./event-context";
import { IdentityPicker } from "./identity-picker";

type CopyState = "idle" | "copied" | "failed";

export function EventHeader() {
  const t = useTranslations("event");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const isClient = useIsClient();
  const { token, event, me, needsIdentity, readOnly } = useEvent();
  const [shareOpen, setShareOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [copy, setCopy] = useState<CopyState>("idle");

  const shareUrl = isClient ? `${window.location.origin}/e/${token}` : "";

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

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  };

  return (
    <header className="sticky top-0 z-10 border-b border-line bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex max-w-md items-start gap-2 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Link
          href="/"
          aria-label={t("backHome")}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-xl font-black text-brand-600 hover:bg-brand-50"
        >
          P
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold leading-tight">{event.name}</h1>
          <p className="text-sm text-ink-muted">
            {formatLongDate(event.date, locale)}
            {readOnly && <span className="ml-2 font-medium text-warn">· {t("readonly")}</span>}
          </p>
          {me && (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="-ml-1 mt-0.5 min-h-11 rounded-lg px-1 text-left text-sm text-brand-700 hover:bg-brand-50"
            >
              {t("youAre")} <strong>{me.name}</strong> · {t("changeIdentity")}
            </button>
          )}
        </div>
        <Link
          href={`/e/${token}/settings`}
          aria-label={t("settings")}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-ink"
        >
          <SettingsIcon size={24} />
        </Link>
        <Button variant="secondary" className="min-h-11 gap-1.5 px-3 text-sm" onClick={share}>
          <ShareIcon size={20} />
          {t("share")}
        </Button>
      </div>

      <Sheet
        open={shareOpen}
        title={t("shareTitle")}
        onClose={() => {
          setShareOpen(false);
          setCopy("idle");
        }}
        closeLabel={tc("close")}
      >
        <p className="text-sm text-ink-muted">{t("shareHint")}</p>
        <input
          readOnly
          value={shareUrl}
          aria-label={t("shareTitle")}
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-12 rounded-[var(--radius-control)] border border-line bg-canvas px-3 font-mono text-sm"
        />
        <Button onClick={copyLink}>{tc("copy")}</Button>
        <p role="status" className="min-h-5 text-sm text-ink-muted">
          {copy === "copied" && t("linkCopied")}
          {copy === "failed" && t("copyFailed")}
        </p>
      </Sheet>

      <IdentityPicker
        open={needsIdentity || pickerOpen}
        dismissible={!needsIdentity}
        onClose={() => setPickerOpen(false)}
      />
    </header>
  );
}
