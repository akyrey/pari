"use client";

import { useEffect, useState } from "react";

const RESET_MS = 2_000;

export type CopyState = { readonly key: string; readonly ok: boolean } | null;

/** Copies text to the clipboard and remembers which button did it, for a short confirmation. */
export function useCopy(): {
  readonly state: CopyState;
  readonly copy: (key: string, text: string) => Promise<void>;
} {
  const [state, setState] = useState<CopyState>(null);

  useEffect(() => {
    if (!state) return;
    const timer = window.setTimeout(() => setState(null), RESET_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setState({ key, ok: true });
    } catch {
      setState({ key, ok: false });
    }
  };

  return { state, copy };
}
