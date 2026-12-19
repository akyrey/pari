"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cx } from "@/components/ui/cx";

const TABS = [
  { key: "expenses", path: "", icon: "🧾" },
  { key: "balances", path: "/balances", icon: "⚖️" },
  { key: "families", path: "/families", icon: "👪" },
  { key: "activity", path: "/activity", icon: "🕘" },
] as const;

/** Bottom tab bar, reachable with one thumb. */
export function TabNav({ token }: { readonly token: string }) {
  const t = useTranslations("event.tabs");
  const pathname = usePathname();
  const base = `/e/${token}`;

  return (
    <nav
      aria-label="Event"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((tab) => {
          const href = `${base}${tab.path}`;
          const active = tab.path === "" ? pathname === base : pathname.startsWith(href);
          return (
            <li key={tab.key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium",
                  active ? "text-brand-700" : "text-ink-muted",
                )}
              >
                <span aria-hidden="true" className="text-lg leading-none">
                  {tab.icon}
                </span>
                {t(tab.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
