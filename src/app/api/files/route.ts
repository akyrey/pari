import { NextResponse } from "next/server";
import { MAX_ATTACHMENT_BYTES } from "@/lib/attachments/limits";
import { sniffMime } from "@/server/attachments/magic";
import { logError } from "@/server/log";
import { getLocalStorage } from "@/server/storage";

export const maxDuration = 30;

export const dynamic = "force-dynamic";

const MAX_SERVED_BYTES = Math.max(...Object.values(MAX_ATTACHMENT_BYTES));

/** Development/E2E stand-in for Supabase Storage: signed PUT uploads and signed GET reads. */

const error = (status: number) =>
  NextResponse.json({ error: status === 404 ? "not_found" : "forbidden" }, { status });

const queryOf = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);

async function readLimited(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  if (!request.body) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function PUT(request: Request) {
  const storage = getLocalStorage();
  if (!storage) return error(404);
  const verified = storage.verifyRequest(queryOf(request), "put");
  if (!verified || request.headers.get("content-type") !== verified.mime) return error(403);
  try {
    const bytes = await readLimited(request, verified.maxBytes);
    if (!bytes || bytes.length === 0) {
      return NextResponse.json({ error: "too_large" }, { status: 413 });
    }
    await storage.write(verified.path, bytes);
    return new NextResponse(null, { status: 200 });
  } catch (cause) {
    if (cause instanceof Error && "code" in cause && cause.code === "EEXIST") {
      return NextResponse.json({ error: "conflict" }, { status: 409 });
    }
    logError("local upload failed", cause);
    return NextResponse.json({ error: "unexpected" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const storage = getLocalStorage();
  if (!storage) return error(404);
  const verified = storage.verifyRequest(queryOf(request), "get");
  if (!verified) return error(403);
  const stored = await storage.read(verified.path, MAX_SERVED_BYTES);
  if (!stored || stored === "too_large") return error(404);
  // Never cache beyond the signature's own expiry.
  const maxAge = Math.max(0, Number(queryOf(request).exp) - Math.floor(Date.now() / 1000));
  return new NextResponse(Buffer.from(stored.bytes), {
    headers: {
      "Content-Type": sniffMime(stored.bytes) ?? "application/octet-stream",
      "Content-Disposition": "inline",
      "Cache-Control": `private, max-age=${maxAge}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
