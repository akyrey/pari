import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: "bg-brand-600 text-on-brand hover:bg-brand-700 disabled:opacity-50",
  secondary: "border border-line bg-surface text-ink hover:bg-brand-50 disabled:opacity-50",
  danger: "border border-line bg-surface text-owes hover:bg-brand-50 disabled:opacity-50",
  ghost: "text-brand-700 hover:bg-brand-50 disabled:opacity-50",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: Variant;
  readonly block?: boolean;
}

export const BASE_BUTTON_CLASSES =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 text-base font-semibold transition-colors disabled:cursor-not-allowed";

/** Button styling for links that act as buttons (e.g. external payment links). */
export function buttonClasses(variant: Variant = "primary", block = false): string {
  return cx(BASE_BUTTON_CLASSES, VARIANT_CLASSES[variant], block && "w-full");
}

export function Button({
  variant = "primary",
  block,
  className,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(BASE_BUTTON_CLASSES, VARIANT_CLASSES[variant], block && "w-full", className)}
      {...rest}
    />
  );
}
