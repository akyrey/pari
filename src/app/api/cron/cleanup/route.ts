import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { purgeAttachments } from "@/server/attachments/repository";
import { getDb } from "@/server/db";
import { env } from "@/lib/env";
import { logError } from "@/server/log";
import { getStorage } from "@/server/storage";

export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = env().CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Daily cleanup (SPEC §5.6). Vercel Cron calls it with GET and `Authorization: Bearer`. */
async function handle(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "forbidden" }, { status: 401 });
  try {
    const purged = await purgeAttachments(await getDb(), getStorage());
    return NextResponse.json({ purged }, { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    logError("attachment cleanup failed", cause);
    return NextResponse.json({ error: "unexpected" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
