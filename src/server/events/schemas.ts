import { z } from "zod";
import { parseIsoDate } from "@/lib/format/money-format";
import { parseSatispayLink } from "@/lib/payments/satispay";

export const MAX_EVENT_NAME = 80;
export const MAX_FAMILY_NAME = 40;
export const MAX_WEIGHT = 20;
const WEIGHT_STEP = 0.5;

const isoDate = z.string().refine((value) => {
  try {
    parseIsoDate(value);
    return true;
  } catch {
    return false;
  }
}, "invalid_date");

export const eventInputSchema = z.object({
  name: z.string().trim().min(1, "required").max(MAX_EVENT_NAME, "too_long"),
  date: isoDate,
});

const weight = z
  .union([z.number(), z.string().transform((value) => Number(value.replace(",", ".")))])
  .pipe(
    z
      .number()
      .min(WEIGHT_STEP, "weight_range")
      .max(MAX_WEIGHT, "weight_range")
      .refine((value) => Number.isInteger(value / WEIGHT_STEP), "weight_step"),
  );

export const familyInputSchema = z
  .object({
    name: z.string().trim().min(1, "required").max(MAX_FAMILY_NAME, "too_long"),
    weight: weight.default(1),
    satispayLink: z.string().trim().max(500).optional(),
  })
  .transform((input, ctx) => {
    let satispayId: string | null = null;
    if (input.satispayLink) {
      const parsed = parseSatispayLink(input.satispayLink);
      if (!parsed.ok) {
        ctx.addIssue({
          code: "custom",
          path: ["satispayLink"],
          message: `satispay_${parsed.error}`,
        });
        return z.NEVER;
      }
      satispayId = parsed.value;
    }
    return { name: input.name, weight: input.weight, satispayId };
  });

export type FamilyFormInput = z.input<typeof familyInputSchema>;
