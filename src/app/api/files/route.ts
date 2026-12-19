import { NextResponse } from "next/server";
import { sniffMime } from "@/server/attachments/magic";
import { logError } from "@/server/log";
import { getLocalStorage } from "@/server/storage";

export const dynamic = "force-dynamic";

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
    logError("local upload failed", cause);
    return NextResponse.json({ error: "unexpected" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const storage = getLocalStorage();
  if (!storage) return error(404);
  const verified = storage.verifyRequest(queryOf(request), "get");
  if (!verified) return error(403);
  const bytes = await storage.read(verified.path);
  if (!bytes) return error(404);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": sniffMime(bytes) ?? "application/octet-stream",
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
