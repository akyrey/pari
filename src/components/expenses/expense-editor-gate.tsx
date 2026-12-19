"use client";

import { useEvent } from "@/components/event/event-context";
import { ExpenseEditor, type EditableExpense } from "./expense-editor";

/** Mounts the editor after the visitor's identity is known, so "paid by me" defaults correctly. */
export function ExpenseEditorGate({ record }: { readonly record?: EditableExpense }) {
  const { identityLoaded, me } = useEvent();
  if (!identityLoaded) return null;
  // A new expense defaults "paid by me": restart it if the visitor switches family.
  return (
    <ExpenseEditor key={record ? record.expense.id : (me?.id ?? "anonymous")} record={record} />
  );
}
