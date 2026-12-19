import { confirmUploadAction, requestUploadAction } from "@/app/actions/attachments";
import { PrepareError, prepareUpload, type PreparedUpload } from "@/lib/attachments/prepare";
import type { UploadDeps } from "@/lib/attachments/upload";
import { browserCodec } from "./browser-codec";

export function uploadDeps(token: string, actor: string | null): UploadDeps {
  return {
    request: (input) => requestUploadAction(token, actor, input),
    confirm: (id) => confirmUploadAction(token, actor, id),
    put: (url, init) => fetch(url, init),
  };
}

/** Prepares up to `slots` files; stops at the first error and reports its code. */
export async function prepareFiles(
  files: readonly File[],
  slots: number,
): Promise<{ prepared: PreparedUpload[]; error?: string }> {
  const prepared: PreparedUpload[] = [];
  const error = files.length > slots ? "too_many_attachments" : undefined;
  for (const file of files.slice(0, Math.max(0, slots))) {
    try {
      prepared.push(await prepareUpload(file, browserCodec));
    } catch (cause) {
      return { prepared, error: cause instanceof PrepareError ? cause.code : "unreadable" };
    }
  }
  return { prepared, error };
}
