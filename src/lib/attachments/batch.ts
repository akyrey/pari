import { PrepareError, type PreparedUpload } from "./prepare";
import type { UploadOutcome } from "./upload";

/** Prepares each picked file, skipping (and reporting) the ones that cannot be used. */
export async function prepareAll(
  files: readonly File[],
  slots: number,
  prepare: (file: File) => Promise<PreparedUpload>,
): Promise<{ prepared: PreparedUpload[]; failures: string[] }> {
  const free = Math.max(0, slots);
  const prepared: PreparedUpload[] = [];
  const failures: string[] = files.slice(free).map(() => "too_many_attachments");
  for (const file of files.slice(0, free)) {
    try {
      prepared.push(await prepare(file));
    } catch (cause) {
      failures.push(cause instanceof PrepareError ? cause.code : "unreadable");
    }
  }
  return { prepared, failures };
}

/** Uploads files one by one (phones on mobile data), returning the error of each failure. */
export async function uploadAll(
  prepared: readonly PreparedUpload[],
  upload: (file: PreparedUpload) => Promise<UploadOutcome>,
): Promise<string[]> {
  const failures: string[] = [];
  for (const file of prepared) {
    const outcome = await upload(file);
    if (!outcome.ok) failures.push(outcome.error);
  }
  return failures;
}
