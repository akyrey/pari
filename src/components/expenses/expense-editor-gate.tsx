"use client";

import { useEvent } from "@/components/event/event-context";
import type { AttachmentItem } from "@/lib/attachments/item";
import { ExpenseEditor, type EditableExpense } from "./expense-editor";

interface ExpenseEditorGateProps {
  readonly record?: EditableExpense;
  readonly attachments?: readonly AttachmentItem[];
  readonly uploadFailed?: boolean;
}

/** Mounts the editor after the visitor's identity is known, so "paid by me" defaults correctly. */
export function ExpenseEditorGate(props: ExpenseEditorGateProps) {
  const { identityLoaded } = useEvent();
  return identityLoaded ? <ExpenseEditor {...props} /> : null;
}
