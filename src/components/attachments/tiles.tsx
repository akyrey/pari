/* eslint-disable @next/next/no-img-element -- signed private URLs and blob: previews */
"use client";

import { useTranslations } from "next-intl";
import { useCallback, type ReactNode } from "react";
import { CloseIcon, FileTextIcon } from "@/components/ui/icons";
import type { AttachmentItem } from "@/lib/attachments/item";
import type { PreparedUpload } from "@/lib/attachments/prepare";

const TILE =
  "flex h-full w-full items-center justify-center overflow-hidden rounded-xl border border-line bg-brand-50 text-brand-700";

function RemoveButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="absolute right-0 top-0 flex h-11 w-11 items-start justify-end p-1.5"
    >
      <span className="rounded-full bg-black/65 p-1 text-white shadow">
        <CloseIcon size={18} />
      </span>
    </button>
  );
}

function PdfFace({ caption }: { readonly caption?: ReactNode }) {
  const t = useTranslations("attachments");
  return (
    <span className="flex flex-col items-center gap-1 text-sm font-semibold">
      <FileTextIcon size={32} />
      {t("pdf")}
      {caption}
    </span>
  );
}

interface StoredTileProps {
  readonly item: AttachmentItem;
  readonly n: number;
  readonly onOpen: () => void;
  readonly onRemove?: () => void;
}

export function StoredTile({ item, n, onOpen, onRemove }: StoredTileProps) {
  const t = useTranslations("attachments");
  let face: ReactNode;
  if (!item.url) {
    face = <span className={`${TILE} p-2 text-center text-xs`}>{t("unavailable")}</span>;
  } else if (item.mime === "application/pdf") {
    face = (
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t("openPdf", { n })}
        className={`${TILE} hover:border-brand-500`}
      >
        <PdfFace />
      </a>
    );
  } else {
    face = (
      <button
        type="button"
        onClick={onOpen}
        aria-label={t("openImage", { n })}
        className={`${TILE} hover:border-brand-500`}
      >
        <img src={item.url} alt="" loading="lazy" className="h-full w-full object-cover" />
      </button>
    );
  }
  return (
    <li className="relative aspect-square">
      {face}
      {onRemove && <RemoveButton label={t("remove", { n })} onClick={onRemove} />}
    </li>
  );
}

/** Local preview of a file waiting for the expense to be saved. */
export function QueuedTile({
  file,
  n,
  onRemove,
}: {
  readonly file: PreparedUpload;
  readonly n: number;
  readonly onRemove?: () => void;
}) {
  const t = useTranslations("attachments");
  const isImage = file.mime !== "application/pdf";
  // Object URL lives exactly as long as the <img> (React 19 ref cleanup).
  const attachPreview = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return;
      const url = URL.createObjectURL(file.blob);
      img.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file.blob],
  );

  const caption = <span className="text-xs font-normal">{t("queued")}</span>;
  return (
    <li className="relative aspect-square">
      <div className={`${TILE} relative`}>
        {isImage ? (
          <>
            <img ref={attachPreview} alt="" className="h-full w-full object-cover opacity-80" />
            <span className="absolute inset-x-0 bottom-0 bg-black/60 px-1 py-0.5 text-center text-xs text-white">
              {t("queued")}
            </span>
          </>
        ) : (
          <PdfFace caption={caption} />
        )}
      </div>
      {onRemove && <RemoveButton label={t("unqueue", { n })} onClick={onRemove} />}
    </li>
  );
}
