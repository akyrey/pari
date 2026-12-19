import type { Metadata } from "next";
import { EventProvider } from "@/components/event/event-context";
import { EventHeader } from "@/components/event/event-header";
import { RevisionPoller } from "@/components/event/revision-poller";
import { TabNav } from "@/components/event/tab-nav";
import { loadEventPage } from "@/server/events/context";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function EventLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const { event, participants } = await loadEventPage(token);
  return (
    <EventProvider
      token={token}
      event={{
        id: event.id,
        name: event.name,
        date: event.date,
        status: event.status,
        revision: event.revision,
      }}
      participants={participants}
    >
      <RevisionPoller token={token} revision={event.revision} />
      <EventHeader />
      <main className="mx-auto flex max-w-md flex-col gap-4 px-4 pb-28 pt-4">{children}</main>
      <TabNav token={token} />
    </EventProvider>
  );
}
