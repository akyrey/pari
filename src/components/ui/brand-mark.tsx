import { cx } from "./cx";

interface BrandMarkProps {
  readonly size?: number;
  readonly className?: string;
  /** White tile with brand bars, for use on brand-coloured surfaces. */
  readonly inverted?: boolean;
}

/** The Pari mark: an equals sign on a tile, same geometry as the app icon. */
export function BrandMark({ size = 32, className, inverted = false }: BrandMarkProps) {
  const tile = inverted ? "var(--color-surface)" : "var(--color-brand-600)";
  const bars = inverted ? "var(--color-brand-600)" : "var(--color-on-brand)";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      aria-hidden="true"
      focusable="false"
      className={cx("shrink-0", className)}
    >
      <rect width="512" height="512" rx="128" fill={tile} />
      <rect x="146" y="186" width="220" height="50" rx="25" fill={bars} />
      <rect x="146" y="276" width="220" height="50" rx="25" fill={bars} />
    </svg>
  );
}
