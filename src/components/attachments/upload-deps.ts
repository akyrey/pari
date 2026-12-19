import { confirmUploadAction, requestUploadAction } from "@/app/actions/attachments";
import { prepareAll, uploadAll } from "@/lib/attachments/batch";
import { prepareUpload, type PreparedUpload } from "@/lib/attachments/prepare";
import { uploadPrepared, type UploadDeps } from "@/lib/attachments/upload";
import { browserCodec } from "./browser-codec";

function uploadDeps(token: string, actor: string | null): UploadDeps {
  return {
    request: (input) => requestUploadAction(token, actor, input),
    confirm: (id) => confirmUploadAction(token, actor, id),
    put: (url, init) => fetch(url, init),
  };
}

export const prepareFiles = (files: readonly File[], slots: number) =>
  prepareAll(files, slots, (file) => prepareUpload(file, browserCodec));

/** Uploads to an existing expense; returns the error code of every file that failed. */
export function uploadFiles(
  token: string,
  actor: string | null,
  expenseId: string,
  files: readonly PreparedUpload[],
): Promise<string[]> {
  const deps = uploadDeps(token, actor);
  return uploadAll(files, (file) => uploadPrepared(expenseId, file, deps));
}
