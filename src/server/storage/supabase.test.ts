import { describe, expect, it, vi } from "vitest";
import { createSupabaseStorage } from "./supabase";

const BASE = "https://project.supabase.co";
const KEY = "service-role-key";
const PATH = "events/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setup(responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  const storage = createSupabaseStorage({
    url: BASE,
    serviceKey: KEY,
    bucket: "attachments",
    fetch: fetchMock,
  });
  const call = (index: number) => {
    const [url, init] = fetchMock.mock.calls[index] ?? [];
    return { url: String(url), init: init ?? {} };
  };
  return { storage, call };
}

describe("supabase storage driver", () => {
  it("signs uploads with the service key and returns an absolute PUT URL", async () => {
    const { storage, call } = setup([
      json({ url: `/object/upload/sign/attachments/${PATH}?token=abc` }),
    ]);
    const upload = await storage.createUploadUrl(PATH, "image/webp", 1000);
    expect(upload).toEqual({
      url: `${BASE}/storage/v1/object/upload/sign/attachments/${PATH}?token=abc`,
      method: "PUT",
      headers: { "Content-Type": "image/webp" },
    });
    const { url, init } = call(0);
    expect(url).toBe(`${BASE}/storage/v1/object/upload/sign/attachments/${PATH}`);
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${KEY}`);
  });

  it("batch-signs read URLs and skips entries with errors", async () => {
    const other = PATH.replace(/2222$/, "3333");
    const { storage, call } = setup([
      json([
        { path: PATH, signedURL: `/object/sign/attachments/${PATH}?token=t1`, error: null },
        { path: other, signedURL: null, error: "Not found" },
      ]),
    ]);
    const urls = await storage.createReadUrls([PATH, other], 3600);
    expect(urls.get(PATH)).toBe(`${BASE}/storage/v1/object/sign/attachments/${PATH}?token=t1`);
    expect(urls.has(other)).toBe(false);
    expect(JSON.parse(String(call(0).init.body))).toEqual({
      expiresIn: 3600,
      paths: [PATH, other],
    });
  });

  it("reads objects with their stored type, mapping 404/400 to null", async () => {
    const { storage, call } = setup([
      new Response(new Uint8Array([9, 8]), {
        status: 200,
        headers: { "Content-Type": "image/webp" },
      }),
      json({ error: "not_found" }, 400),
    ]);
    expect(await storage.read(PATH, 10)).toEqual({
      bytes: new Uint8Array([9, 8]),
      contentType: "image/webp",
    });
    expect(call(0).url).toBe(`${BASE}/storage/v1/object/authenticated/attachments/${PATH}`);
    expect(await storage.read(PATH, 10)).toBeNull();
  });

  it("stops reading objects larger than the limit", async () => {
    const declared = new Response(new Uint8Array(20), {
      status: 200,
      headers: { "Content-Length": "20" },
    });
    const streamed = new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(8));
          controller.enqueue(new Uint8Array(8));
          controller.close();
        },
      }),
      { status: 200 },
    );
    const { storage } = setup([declared, streamed]);
    expect(await storage.read(PATH, 10)).toEqual("too_large");
    expect(await storage.read(PATH, 10)).toEqual("too_large");
  });

  it("removes objects in one request and throws on server errors", async () => {
    const { storage, call } = setup([json([]), json({ error: "boom" }, 500)]);
    await storage.remove([PATH]);
    expect(call(0).init.method).toBe("DELETE");
    expect(JSON.parse(String(call(0).init.body))).toEqual({ prefixes: [PATH] });
    await expect(storage.remove([PATH])).rejects.toThrow(/500/);
  });

  it("aborts storage requests that take too long", async () => {
    const { storage, call } = setup([json({}, 200)]);
    await storage.remove([PATH]);
    expect(call(0).init.signal).toBeInstanceOf(AbortSignal);
  });

  it("does nothing for empty batches", async () => {
    const { storage } = setup([]);
    await storage.remove([]);
    expect((await storage.createReadUrls([], 60)).size).toBe(0);
  });
});
