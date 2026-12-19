"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { useIsClient } from "@/components/ui/use-is-client";
import { useMediaQuery } from "@/components/ui/use-media-query";

const QR_SIZE = 220;

interface SatispayPayProps {
  readonly link: string;
  readonly amount: string;
  readonly recipient: string;
}

type Mode = "link" | "qr";

/**
 * Phones (coarse pointer) default to a button that opens Satispay; other devices default to
 * a QR code to scan. Either mode is one tap away. Satispay is named in text only (SPEC §5.5).
 */
export function SatispayPay({ link, amount, recipient }: SatispayPayProps) {
  const t = useTranslations("settlement");
  const isClient = useIsClient();
  const isTouch = useMediaQuery("(pointer: coarse)");
  const [chosen, setChosen] = useState<Mode | null>(null);
  const mode: Mode = chosen ?? (isTouch ? "link" : "qr");

  // Until the pointer type is known, reserve the button's space to avoid a layout jump.
  if (!isClient) return <div className="min-h-12" aria-hidden="true" />;

  return (
    <div className="flex flex-col gap-2">
      {mode === "link" ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses("primary", true)}
        >
          {t("payWithSatispay", { amount })}
        </a>
      ) : (
        <SatispayQr key={link} link={link} amount={amount} recipient={recipient} />
      )}
      <Button
        variant="ghost"
        className="self-center text-sm"
        onClick={() => setChosen(mode === "link" ? "qr" : "link")}
      >
        {mode === "link" ? t("showQr") : t("showLink")}
      </Button>
    </div>
  );
}

type QrState =
  { readonly status: "loading" | "failed" } | { readonly status: "ready"; readonly url: string };

/** Keyed by link by the parent, so a QR for an old amount is never shown. */
function SatispayQr({ link, amount, recipient }: SatispayPayProps) {
  const t = useTranslations("settlement");
  const [qr, setQr] = useState<QrState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((lib) => lib.toDataURL(link, { margin: 1, width: QR_SIZE, errorCorrectionLevel: "M" }))
      .then((url) => {
        if (!cancelled) setQr({ status: "ready", url });
      })
      .catch((error: unknown) => {
        console.error("QR generation failed", error);
        if (!cancelled) setQr({ status: "failed" });
      });
    return () => {
      cancelled = true;
    };
  }, [link]);

  if (qr.status === "failed") {
    return (
      <p role="alert" className="text-sm text-owes">
        {t("qrFailed")}
      </p>
    );
  }
  return (
    <figure className="flex flex-col items-center gap-2 rounded-[var(--radius-control)] bg-white p-4">
      {qr.status === "ready" ? (
        // A data: URL generated on the device; next/image adds nothing here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={qr.url}
          width={QR_SIZE}
          height={QR_SIZE}
          alt={t("qrAlt", { amount, name: recipient })}
        />
      ) : (
        <div className="size-[220px] animate-pulse rounded bg-neutral-200" aria-hidden="true" />
      )}
      <figcaption className="text-center text-xs text-neutral-600">{t("qrHint")}</figcaption>
    </figure>
  );
}
