"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClockIcon, ReceiptIcon, ScaleIcon, UsersIcon } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";

const TABS = [
  { key: "expenses", path: "", Icon: ReceiptIcon },
  { key: "balances", path: "/balances", Icon: ScaleIcon },
  { key: "families", path: "/families", Icon: UsersIcon },
  { key: "activity", path: "/activity", Icon: ClockIcon },
] as const;

function isActive(pathname: string, base: string, path: string): boolean {
  if (path === "") return pathname === base || pathname.startsWith(`${base}/expense`);
  return pathname.startsWith(`${base}${path}`);
}

/** Bottom tab bar, reachable with one thumb. */
export function TabNav({ token }: { readonly token: string }) {
  const t = useTranslations("event");
  const pathname = usePathname();
  const base = `/e/${token}`;
  // The expense editor owns the bottom edge (its Save bar); Back returns to the list.
  if (pathname.startsWith(`${base}/expense`)) return null;

  return (
    <nav
      aria-label={t("tabsLabel")}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map(({ key, path, Icon }) => {
          const active = isActive(pathname, base, path);
          return (
            <li key={key}>
              <Link
                href={`${base}${path}`}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-16 flex-col items-center justify-center gap-1 text-[0.8rem] font-semibold transition-colors",
                  active ? "text-brand-700" : "text-ink-muted hover:text-ink",
                )}
              >
                <span
                  className={cx(
                    "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
                    active && "bg-brand-100",
                  )}
                >
                  <Icon size={26} />
                </span>
                {t(`tabs.${key}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
