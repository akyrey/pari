"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/** False during SSR and hydration, true afterwards: gate reads of browser-only state. */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
