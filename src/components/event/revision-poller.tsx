"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const POLL_INTERVAL_MS = 5_000;

/** Polls the event revision while the tab is visible and refreshes server data on change. */
export function RevisionPoller({
  token,
  revision,
}: {
  readonly token: string;
  readonly revision: number;
}) {
  const router = useRouter();
  const known = useRef(revision);

  useEffect(() => {
    known.current = revision;
  }, [revision]);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch(`/api/e/${token}/revision`, { cache: "no-store" });
        if (!response.ok) return;
        const body = (await response.json()) as { revision?: unknown };
        if (!cancelled && typeof body.revision === "number" && body.revision !== known.current) {
          known.current = body.revision;
          router.refresh();
        }
      } catch {
        // Offline or transient failure: the next tick retries.
      }
    };
    const interval = window.setInterval(check, POLL_INTERVAL_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [token, router]);

  return null;
}
