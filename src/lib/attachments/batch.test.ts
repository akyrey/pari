import { describe, expect, it, vi } from "vitest";
import { prepareAll, uploadAll } from "./batch";
import { PrepareError } from "./prepare";

const file = (name: string) => ({ name }) as File;
const ok = (f: File) => ({ blob: new Blob([f.name]), mime: "image/webp" as const });

describe("prepareAll", () => {
  it("keeps going past bad files and reports each failure", async () => {
    const prepare = vi.fn(async (f: File) => {
      if (f.name === "bad") throw new PrepareError("heic_unsupported");
      if (f.name === "boom") throw new Error("decoder crashed");
      return ok(f);
    });
    const result = await prepareAll([file("a"), file("bad"), file("boom"), file("b")], 5, prepare);
    expect(result.prepared).toHaveLength(2);
    expect(result.failures).toEqual(["heic_unsupported", "unreadable"]);
  });

  it("refuses files beyond the free slots", async () => {
    const result = await prepareAll([file("a"), file("b"), file("c")], 1, async (f) => ok(f));
    expect(result.prepared).toHaveLength(1);
    expect(result.failures).toEqual(["too_many_attachments", "too_many_attachments"]);
    expect((await prepareAll([file("a")], 0, async (f) => ok(f))).prepared).toEqual([]);
  });
});

describe("uploadAll", () => {
  it("uploads every file and collects failures", async () => {
    const upload = vi
      .fn()
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, error: "upload_failed" })
      .mockResolvedValueOnce({ ok: true });
    const prepared = [ok(file("a")), ok(file("b")), ok(file("c"))];
    expect(await uploadAll(prepared, upload)).toEqual(["upload_failed"]);
    expect(upload).toHaveBeenCalledTimes(3);
  });
});
