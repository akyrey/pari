"use client";

import { useEvent } from "@/components/event/event-context";
import { ExpenseEditor, type EditableExpense } from "./expense-editor";

/** Mounts the editor after the visitor's identity is known, so "paid by me" defaults correctly. */
export function ExpenseEditorGate({ record }: { readonly record?: EditableExpense }) {
  const { identityLoaded } = useEvent();
  return identityLoaded ? <ExpenseEditor record={record} /> : null;
}
