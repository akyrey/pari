import type { AttachmentMime } from "./limits";

type Result<T> =
  { ok: true; data: T } | { ok: false; error: string; details?: Readonly<Record<string, unknown>> };

interface UploadTarget {
  readonly url: string;
  readonly method: "PUT";
  readonly headers: Readonly<Record<string, string>>;
}

/** Server actions and the network, injected so the flow is testable. */
export interface UploadDeps {
  request(input: {
    expenseId: string;
    mime: AttachmentMime;
    sizeBytes: number;
  }): Promise<Result<{ attachmentId: string; upload: UploadTarget }>>;
  confirm(attachmentId: string): Promise<Result<void>>;
  put(url: string, init: RequestInit): Promise<Response>;
}

export type UploadOutcome = { ok: true } | { ok: false; error: string };

function requestError(result: Exclude<Result<unknown>, { ok: true }>): string {
  if (result.error !== "limit_reached") return result.error;
  return result.details?.reason === "per_event" ? "storage_full" : "too_many_attachments";
}

/** SPEC §5.6 upload flow: signed URL (quota checked) → direct upload → server verification. */
export async function uploadPrepared(
  expenseId: string,
  prepared: { readonly blob: Blob; readonly mime: AttachmentMime },
  deps: UploadDeps,
): Promise<UploadOutcome> {
  try {
    const signed = await deps.request({
      expenseId,
      mime: prepared.mime,
      sizeBytes: prepared.blob.size,
    });
    if (!signed.ok) return { ok: false, error: requestError(signed) };
    const { attachmentId, upload } = signed.data;
    const response = await deps.put(upload.url, {
      method: upload.method,
      headers: upload.headers,
      body: prepared.blob,
    });
    if (!response.ok) return { ok: false, error: "upload_failed" };
    const confirmed = await deps.confirm(attachmentId);
    if (!confirmed.ok) {
      return {
        ok: false,
        error: confirmed.error === "invalid_input" ? "upload_rejected" : confirmed.error,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "network" };
  }
}
