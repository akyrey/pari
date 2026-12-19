"use client";

import { useId, type InputHTMLAttributes } from "react";
import { cx } from "./cx";

interface AmountInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "value"
> {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error?: string;
  readonly hideLabel?: boolean;
  readonly large?: boolean;
}

/** Euro amount field: decimal keypad, € prefix, accepts "12,50" or "12.50". */
export function AmountInput({
  label,
  value,
  onChange,
  error,
  hideLabel,
  large,
  className,
  ...rest
}: AmountInputProps) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <label htmlFor={id} className={cx("text-sm font-medium", hideLabel && "sr-only")}>
        {label}
      </label>
      <div
        className={cx(
          "flex items-center rounded-[var(--radius-control)] border bg-surface focus-within:outline focus-within:outline-3 focus-within:outline-brand-500",
          error ? "border-owes" : "border-line",
        )}
      >
        <span
          aria-hidden="true"
          className={cx("pl-3 text-ink-muted", large ? "text-2xl" : "text-base")}
        >
          €
        </span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0,00"
          className={cx(
            "w-full min-w-0 bg-transparent px-2 text-right tabular-nums outline-none",
            large ? "min-h-16 text-3xl font-bold" : "min-h-12 text-base",
          )}
          {...rest}
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-owes">
          {error}
        </p>
      )}
    </div>
  );
}
