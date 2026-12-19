import "server-only";
import { gt, inArray, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { activityLog } from "@/db/schema";

/** Newest entries kept per event; the activity page shows the latest 100. */
export const ACTIVITY_ENTRIES_KEPT = 1000;

/** Bounds activity-log growth (D12): drops all but the newest entries of every event. */
export async function pruneActivity(db: Database, keep = ACTIVITY_ENTRIES_KEPT): Promise<number> {
  const ranked = db
    .select({
      id: activityLog.id,
      position:
        sql<number>`row_number() over (partition by ${activityLog.eventId} order by ${activityLog.id} desc)`.as(
          "position",
        ),
    })
    .from(activityLog)
    .as("ranked");
  const removed = await db
    .delete(activityLog)
    .where(
      inArray(
        activityLog.id,
        db.select({ id: ranked.id }).from(ranked).where(gt(ranked.position, keep)),
      ),
    )
    .returning({ id: activityLog.id });
  return removed.length;
}
