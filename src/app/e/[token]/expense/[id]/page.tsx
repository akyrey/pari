import { notFound } from "next/navigation";
import { ExpenseEditorGate } from "@/components/expenses/expense-editor-gate";
import { getDb } from "@/server/db";
import { loadEventPage } from "@/server/events/context";
import { getExpense } from "@/server/expenses/repository";

export default async function EditExpensePage({
  params,
}: {
  params: Promise<{ token: string; id: string }>;
}) {
  const { token, id } = await params;
  const { event } = await loadEventPage(token);
  const record = await getExpense(await getDb(), event.id, id);
  if (!record || record.deletedAt) notFound();
  const { deletedAt: _deleted, ...expense } = record.expense;
  return <ExpenseEditorGate record={{ expense, date: record.date, version: record.version }} />;
}
