"use client";

import { useEffect } from "react";

/** Registers /sw.js in production builds (offline page + static asset cache). */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Optional enhancement: the app works the same without it.
    });
  }, []);
  return null;
}
