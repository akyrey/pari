import { notFound } from "next/navigation";
import { ExpenseEditorGate } from "@/components/expenses/expense-editor-gate";
import { listAttachments, withReadUrls } from "@/server/attachments/repository";
import { getDb } from "@/server/db";
import { loadEventPage } from "@/server/events/context";
import { getExpense } from "@/server/expenses/repository";
import { getStorage } from "@/server/storage";

export default async function EditExpensePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string; id: string }>;
  searchParams: Promise<{ receipts?: string }>;
}) {
  const [{ token, id }, { receipts }] = await Promise.all([params, searchParams]);
  const { event } = await loadEventPage(token);
  const db = await getDb();
  const record = await getExpense(db, event.id, id);
  if (!record || record.deletedAt) notFound();
  const attachments = await withReadUrls(getStorage(), await listAttachments(db, event.id, id));
  const { deletedAt: _deleted, ...expense } = record.expense;
  return (
    <ExpenseEditorGate
      record={{ expense, date: record.date, version: record.version }}
      attachments={attachments}
      uploadFailed={receipts === "failed"}
    />
  );
}
