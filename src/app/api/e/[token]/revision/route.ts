import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { findEventByToken } from "@/server/events/repository";

export const dynamic = "force-dynamic";

const NO_STORE = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

/** Cheap polling endpoint (SPEC §5.8): the event's revision, bumped on every write. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const event = await findEventByToken(await getDb(), token);
  if (!event) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  return NextResponse.json(
    { revision: event.revision, status: event.status },
    { headers: NO_STORE },
  );
}
