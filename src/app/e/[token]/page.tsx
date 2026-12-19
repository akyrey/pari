import { ExpenseList, type ExpenseSummary } from "@/components/expenses/expense-list";
import { UndoToast } from "@/components/expenses/undo-toast";
import { computeShares } from "@/lib/money/shares";
import type { Participant } from "@/lib/money/types";
import { listAttachments } from "@/server/attachments/repository";
import { getDb } from "@/server/db";
import { loadEventPage } from "@/server/events/context";
import { getExpense, listExpenses } from "@/server/expenses/repository";
import { logError } from "@/server/log";

function safeShares(
  record: Awaited<ReturnType<typeof listExpenses>>[number],
  participants: readonly Participant[],
) {
  try {
    return Object.fromEntries(computeShares(record.expense, participants));
  } catch (error) {
    logError("stored expense could not be computed", error, { expenseId: record.expense.id });
    return null;
  }
}

export default async function ExpensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ deleted?: string }>;
}) {
  const [{ token }, { deleted }] = await Promise.all([params, searchParams]);
  const { event, participants } = await loadEventPage(token);
  const db = await getDb();
  const [records, deletedRecord, attachments] = await Promise.all([
    listExpenses(db, event.id),
    deleted ? getExpense(db, event.id, deleted) : Promise.resolve(null),
    listAttachments(db, event.id),
  ]);
  const attachmentCounts = Map.groupBy(attachments, (a) => a.expenseId);
  const summaries: ExpenseSummary[] = records.map((record) => ({
    id: record.expense.id,
    title: record.expense.title,
    date: record.date,
    totalCents: record.expense.totalCents,
    splitMode: record.expense.splitMode,
    payerIds: record.expense.payers.map((p) => p.participantId),
    shares: safeShares(record, participants),
    attachmentCount: attachmentCounts.get(record.expense.id)?.length ?? 0,
  }));
  return (
    <>
      <ExpenseList expenses={summaries} />
      {deletedRecord?.deletedAt && (
        <UndoToast
          key={deletedRecord.expense.id}
          expenseId={deletedRecord.expense.id}
          title={deletedRecord.expense.title}
        />
      )}
    </>
  );
}
