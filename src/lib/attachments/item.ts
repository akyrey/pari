import type { AttachmentMime } from "./limits";

/** An attachment as the browser sees it: no storage path, a read URL valid for about an hour. */
export interface AttachmentItem {
  readonly id: string;
  readonly expenseId: string;
  readonly mime: AttachmentMime;
  readonly sizeBytes: number;
  readonly url: string | null;
}
