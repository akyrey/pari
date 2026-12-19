"use client";

import { cx } from "./cx";

interface ChipOption {
  readonly id: string;
  readonly label: string;
}

interface ChipsProps {
  readonly label: string;
  readonly options: readonly ChipOption[];
  readonly selected: readonly string[];
  readonly onChange: (selected: string[]) => void;
  readonly size?: "md" | "sm";
}

/** Multi-select toggle chips; keeps the options' order. */
export function Chips({ label, options, selected, onChange, size = "md" }: ChipsProps) {
  const toggle = (id: string) => {
    const set = new Set(selected);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    onChange(options.filter((o) => set.has(o.id)).map((o) => o.id));
  };
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = selected.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(option.id)}
            className={cx(
              "rounded-full border font-semibold transition-colors",
              size === "md" ? "min-h-11 px-4 text-sm" : "min-h-11 px-3 text-xs",
              on
                ? "border-brand-600 bg-brand-600 text-on-brand"
                : "border-line bg-surface text-ink-muted hover:border-brand-500 hover:text-ink",
            )}
          >
            {on && <span aria-hidden="true">✓ </span>}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
