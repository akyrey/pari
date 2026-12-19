import { describe, expect, it, vi } from "vitest";
import { uploadPrepared, type UploadDeps } from "./upload";

const prepared = { blob: new Blob(["x"], { type: "image/webp" }), mime: "image/webp" as const };
const target = {
  url: "/api/files?sig=1",
  method: "PUT" as const,
  headers: { "Content-Type": "image/webp" },
};

function deps(overrides: Partial<UploadDeps> = {}): UploadDeps {
  return {
    request: vi.fn(async () => ({
      ok: true as const,
      data: { attachmentId: "a1", upload: target },
    })),
    confirm: vi.fn(async () => ({ ok: true as const, data: undefined })),
    put: vi.fn(async () => new Response(null, { status: 200 })),
    ...overrides,
  };
}

describe("uploadPrepared", () => {
  it("requests a URL, uploads the bytes, then confirms", async () => {
    const d = deps();
    expect(await uploadPrepared("e1", prepared, d)).toEqual({ ok: true });
    expect(d.request).toHaveBeenCalledWith({ expenseId: "e1", mime: "image/webp", sizeBytes: 1 });
    expect(d.put).toHaveBeenCalledWith(target.url, {
      method: "PUT",
      headers: target.headers,
      body: prepared.blob,
    });
    expect(d.confirm).toHaveBeenCalledWith("a1");
  });

  it("maps quota errors to specific messages", async () => {
    const limit = (reason: string) =>
      deps({
        request: vi.fn(async () => ({
          ok: false as const,
          error: "limit_reached",
          details: { reason },
        })),
      });
    expect(await uploadPrepared("e1", prepared, limit("per_event"))).toEqual({
      ok: false,
      error: "storage_full",
    });
    expect(await uploadPrepared("e1", prepared, limit("per_expense"))).toEqual({
      ok: false,
      error: "too_many_attachments",
    });
    const readonly = deps({
      request: vi.fn(async () => ({ ok: false as const, error: "event_readonly" })),
    });
    expect(await uploadPrepared("e1", prepared, readonly)).toEqual({
      ok: false,
      error: "event_readonly",
    });
  });

  it("reports failed transfers and rejected files", async () => {
    const failedPut = deps({ put: vi.fn(async () => new Response(null, { status: 413 })) });
    expect(await uploadPrepared("e1", prepared, failedPut)).toEqual({
      ok: false,
      error: "upload_failed",
    });
    expect(failedPut.confirm).not.toHaveBeenCalled();

    const thrown = deps({ put: vi.fn(async () => Promise.reject(new TypeError("offline"))) });
    expect(await uploadPrepared("e1", prepared, thrown)).toEqual({ ok: false, error: "network" });

    const rejected = deps({
      confirm: vi.fn(async () => ({ ok: false as const, error: "invalid_input" })),
    });
    expect(await uploadPrepared("e1", prepared, rejected)).toEqual({
      ok: false,
      error: "upload_rejected",
    });
  });
});
