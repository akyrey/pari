"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const POLL_INTERVAL_MS = 5_000;

/**
 * Polls the event revision while the tab is visible and refreshes server data when it differs
 * from the rendered one. `known` only advances when new props arrive, so a failed refresh is
 * retried on the next tick.
 */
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
    const controller = new AbortController();
    let inFlight = false;

    const check = async () => {
      if (inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      try {
        const response = await fetch(`/api/e/${token}/revision`, {
          cache: "no-store",
          signal: controller.signal,
        });
        // Deleted by someone else: re-render, which shows the "event not found" page.
        if (response.status === 404) router.refresh();
        if (!response.ok) return;
        const body = (await response.json()) as { revision?: unknown };
        if (typeof body.revision === "number" && body.revision !== known.current) router.refresh();
      } catch {
        // Offline, aborted or transient: the next tick retries.
      } finally {
        inFlight = false;
      }
    };

    const interval = window.setInterval(check, POLL_INTERVAL_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [token, router]);

  return null;
}
