"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { useMediaQuery } from "@/components/ui/use-media-query";

const QR_SIZE = 220;

interface SatispayPayProps {
  readonly link: string;
  readonly amount: string;
  readonly recipient: string;
}

/**
 * Phones (coarse pointer) get a button that opens Satispay; desktops get a QR code to scan.
 * Either can switch with the manual toggle. Satispay is named in text only (SPEC §5.5).
 */
export function SatispayPay({ link, amount, recipient }: SatispayPayProps) {
  const t = useTranslations("settlement");
  const isTouch = useMediaQuery("(pointer: coarse)", true);
  const [qrToggled, setQrToggled] = useState(false);
  const showQr = isTouch ? qrToggled : !qrToggled;

  return (
    <div className="flex flex-col gap-2">
      {isTouch ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses("primary", true)}
        >
          {t("payWithSatispay", { amount })}
        </a>
      ) : null}
      {showQr && <SatispayQr link={link} amount={amount} recipient={recipient} />}
      <Button
        variant="ghost"
        className="min-h-11 self-center text-sm"
        aria-expanded={showQr}
        onClick={() => setQrToggled((value) => !value)}
      >
        {showQr ? t("hideQr") : t("showQr")}
      </Button>
    </div>
  );
}

function SatispayQr({ link, amount, recipient }: SatispayPayProps) {
  const t = useTranslations("settlement");
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((qr) => qr.toDataURL(link, { margin: 1, width: QR_SIZE, errorCorrectionLevel: "M" }))
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch((error: unknown) => console.error("QR generation failed", error));
    return () => {
      cancelled = true;
    };
  }, [link]);

  return (
    <figure className="flex flex-col items-center gap-2 rounded-[var(--radius-control)] bg-white p-4">
      {dataUrl ? (
        // A data: URL generated on the device; next/image adds nothing here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={dataUrl}
          width={QR_SIZE}
          height={QR_SIZE}
          alt={t("qrAlt", { amount, name: recipient })}
        />
      ) : (
        <div className="size-[220px] animate-pulse rounded bg-line" aria-hidden="true" />
      )}
      <figcaption className="text-center text-xs text-neutral-600">{t("qrHint")}</figcaption>
    </figure>
  );
}
