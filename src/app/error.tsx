"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Friendly fallback for failures while rendering a page (database down, rate limited, …). */
export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("errorPage");

  useEffect(() => {
    // The server already logged the details (scrubbed of tokens); only the digest is shown.
    console.error("page error", error.digest ?? "no digest");
  }, [error.digest]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="text-ink-muted">{t("body")}</p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => retry()}>{t("retry")}</Button>
        <Link
          href="/"
          className="flex min-h-12 items-center font-semibold text-brand-700 underline"
        >
          {t("home")}
        </Link>
      </div>
      {error.digest && (
        <p className="text-xs text-ink-muted">{t("reference", { digest: error.digest })}</p>
      )}
    </main>
  );
}
