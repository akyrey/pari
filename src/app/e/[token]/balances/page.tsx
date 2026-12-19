import { getTranslations } from "next-intl/server";
import { SettlementView, type SettlementData } from "@/components/settlement/settlement-view";
import { Card } from "@/components/ui/card";
import { explain } from "@/lib/money/explain";
import { getDb } from "@/server/db";
import { loadEventPage } from "@/server/events/context";
import { logError } from "@/server/log";
import { getSettlement } from "@/server/settlement/repository";

async function loadSettlement(eventId: string): Promise<SettlementData | null> {
  try {
    const settlement = await getSettlement(await getDb(), eventId);
    const expenses = settlement.expenses.map((record) => record.expense);
    return {
      balances: Object.fromEntries(settlement.balances),
      plan: settlement.plan,
      payments: settlement.payments.map(
        ({ id, fromParticipantId, toParticipantId, amountCents }) => ({
          id,
          fromParticipantId,
          toParticipantId,
          amountCents,
        }),
      ),
      explanations: settlement.participants.map((participant) =>
        explain(participant.id, expenses, settlement.payments, settlement.participants),
      ),
      hasExpenses: settlement.hasExpenses,
    };
  } catch (error) {
    logError("settlement could not be computed", error, { eventId });
    return null;
  }
}

export default async function BalancesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { event } = await loadEventPage(token);
  const data = await loadSettlement(event.id);
  if (!data) {
    const t = await getTranslations("errors");
    return (
      <Card role="alert">
        <p className="text-owes">{t("unexpected")}</p>
      </Card>
    );
  }
  return <SettlementView data={data} />;
}
