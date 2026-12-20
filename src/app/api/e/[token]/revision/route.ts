import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { lookupEvent } from "@/server/request-guard";
import { DomainError } from "@/server/errors";
import { logError } from "@/server/log";

export const maxDuration = 15;

export const dynamic = "force-dynamic";

const NO_STORE = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

/** Cheap polling endpoint (SPEC §5.8): the event's revision, bumped on every write. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let event: Awaited<ReturnType<typeof lookupEvent>>;
  try {
    event = await lookupEvent(await getDb(), token);
  } catch (error) {
    if (error instanceof DomainError && error.code === "rate_limited") {
      return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
    }
    logError("revision lookup failed", error);
    return NextResponse.json({ error: "unexpected" }, { status: 500, headers: NO_STORE });
  }
  if (!event) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  return NextResponse.json(
    { revision: event.revision, status: event.status },
    { headers: NO_STORE },
  );
}
