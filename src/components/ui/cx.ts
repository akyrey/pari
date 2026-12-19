import { twMerge } from "tailwind-merge";

/** Joins class names, skipping falsy values; later Tailwind utilities win over conflicting ones. */
export function cx(...classes: ReadonlyArray<string | false | null | undefined>): string {
  return twMerge(classes.filter(Boolean).join(" "));
}
