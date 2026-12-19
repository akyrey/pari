"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/ui/brand-mark";
import { ChevronDownIcon, SettingsIcon, ShareIcon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { useIsClient } from "@/components/ui/use-is-client";
import { formatLongDate } from "@/lib/format/money-format";
import type { Locale } from "@/i18n/locale";
import { useEvent } from "./event-context";
import { IdentityPicker } from "./identity-picker";
import { useLeaveGuard } from "./use-leave-guard";

type CopyState = "idle" | "copied" | "failed";

export function EventHeader() {
  const t = useTranslations("event");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const isClient = useIsClient();
  const { token, event, me, needsIdentity, readOnly } = useEvent();
  const guardLeave = useLeaveGuard();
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
    <header className="sticky top-0 z-10 border-b border-line bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-md items-center gap-1 px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <Link
          href="/"
          onClick={guardLeave}
          aria-label={t("backHome")}
          className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-brand-50"
        >
          <BrandMark size={30} />
        </Link>
        <div className="min-w-0 flex-1 px-1">
          <h1 className="truncate text-lg font-bold leading-snug tracking-tight">{event.name}</h1>
          <p className="truncate text-xs text-ink-muted">
            {formatLongDate(event.date, locale)}
            {readOnly && <span className="font-semibold text-warn"> · {t("readonly")}</span>}
          </p>
        </div>
        <Link
          href={`/e/${token}/settings`}
          onClick={guardLeave}
          aria-label={t("settings")}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-brand-50 hover:text-ink"
        >
          <SettingsIcon size={24} />
        </Link>
        <button
          type="button"
          onClick={share}
          aria-label={t("share")}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-on-brand shadow-sm hover:bg-brand-700"
        >
          <ShareIcon size={22} />
        </button>
      </div>
      {me && (
        <div className="mx-auto max-w-md px-4 pb-2">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label={`${t("youAre")} ${me.name}. ${t("changeIdentity")}`}
            className="inline-flex min-h-11 items-center gap-1 rounded-full bg-brand-50 py-1 pl-4 pr-3 text-sm text-brand-700 hover:bg-brand-100"
          >
            {t("youAre")} <strong className="max-w-40 truncate">{me.name}</strong>
            <ChevronDownIcon size={16} />
          </button>
        </div>
      )}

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
