"use client";

import { useLocale } from "next-intl";
import { useEffect, useRef } from "react";

const SCRIPT_ID = "cf-turnstile";
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Public site key, inlined at build time; without it the check is off (development, E2E). */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

function loadScript(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const script =
      existing ??
      Object.assign(document.createElement("script"), {
        id: SCRIPT_ID,
        src: SCRIPT_SRC,
        async: true,
      });
    script.addEventListener("load", () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile missing")),
    );
    script.addEventListener("error", () => reject(new Error("turnstile failed to load")));
    if (!existing) document.head.append(script);
  });
}

interface TurnstileProps {
  /** Receives a fresh token, or null when it expires or the check errors. */
  readonly onToken: (token: string | null) => void;
  /** Increment to get a new token (tokens are single-use). */
  readonly resetKey: number;
  /** The script could not load or the widget failed for good (offline, ad blocker). */
  readonly onError: () => void;
}

/** Cloudflare Turnstile, shown only if Cloudflare decides the visitor must interact. */
export function Turnstile({ onToken, resetKey, onError }: TurnstileProps) {
  const locale = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<{ api: TurnstileApi; id: string } | null>(null);
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onTokenRef.current = onToken;
    onErrorRef.current = onError;
  }, [onToken, onError]);

  const fail = () => {
    onTokenRef.current(null);
    onErrorRef.current();
  };

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    loadScript()
      .then((api) => {
        if (cancelled || !containerRef.current) return;
        const id = api.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          language: locale,
          appearance: "interaction-only",
          callback: (token: string) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(null),
          "error-callback": fail,
        });
        widgetRef.current = { api, id };
      })
      .catch(fail);
    return () => {
      cancelled = true;
      if (widgetRef.current) widgetRef.current.api.remove(widgetRef.current.id);
      widgetRef.current = null;
    };
  }, [locale]);

  useEffect(() => {
    if (resetKey === 0 || !widgetRef.current) return;
    onTokenRef.current(null);
    widgetRef.current.api.reset(widgetRef.current.id);
  }, [resetKey]);

  if (!TURNSTILE_SITE_KEY) return null;
  return <div ref={containerRef} className="min-h-0" />;
}
