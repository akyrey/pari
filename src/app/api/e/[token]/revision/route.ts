import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { findEventByToken } from "@/server/events/repository";
import { logError } from "@/server/log";

export const dynamic = "force-dynamic";

const NO_STORE = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

/** Cheap polling endpoint (SPEC §5.8): the event's revision, bumped on every write. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let event: Awaited<ReturnType<typeof findEventByToken>>;
  try {
    event = await findEventByToken(await getDb(), token);
  } catch (error) {
    logError("revision lookup failed", error);
    return NextResponse.json({ error: "unexpected" }, { status: 500, headers: NO_STORE });
  }
  if (!event) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  return NextResponse.json(
    { revision: event.revision, status: event.status },
    { headers: NO_STORE },
  );
}
