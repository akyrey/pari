import { z } from "zod";
import { parseIsoDate } from "@/lib/format/money-format";

/** A real calendar date "YYYY-MM-DD". */
export const isoDateSchema = z.string().refine((value) => {
  try {
    parseIsoDate(value);
    return true;
  } catch {
    return false;
  }
}, "invalid_date");
