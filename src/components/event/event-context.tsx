"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getIdentity, rememberEvent, setIdentity } from "@/lib/local/storage";

export interface EventParticipant {
  readonly id: string;
  readonly name: string;
  readonly weight: number;
  readonly sortOrder: number;
  readonly satispayId: string | null;
}

export interface EventInfo {
  readonly id: string;
  readonly name: string;
  readonly date: string;
  readonly status: "open" | "settled" | "archived";
  readonly revision: number;
}

interface EventContextValue {
  readonly token: string;
  readonly event: EventInfo;
  readonly participants: readonly EventParticipant[];
  /** The visitor's family, or null if not chosen yet (or removed). */
  readonly me: EventParticipant | null;
  readonly identityLoaded: boolean;
  readonly setMe: (participantId: string | null) => void;
  readonly readOnly: boolean;
}

const EventContext = createContext<EventContextValue | null>(null);

interface EventProviderProps {
  readonly token: string;
  readonly event: EventInfo;
  readonly participants: readonly EventParticipant[];
  readonly children: ReactNode;
}

export function EventProvider({ token, event, participants, children }: EventProviderProps) {
  const [meId, setMeId] = useState<string | null>(null);
  const [identityLoaded, setIdentityLoaded] = useState(false);

  useEffect(() => {
    // localStorage is only readable after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMeId(getIdentity(event.id));
    setIdentityLoaded(true);
  }, [event.id]);

  useEffect(() => {
    rememberEvent({ token, name: event.name, date: event.date });
  }, [token, event.name, event.date]);

  const setMe = useCallback(
    (participantId: string | null) => {
      setIdentity(event.id, participantId);
      setMeId(participantId);
    },
    [event.id],
  );

  const value = useMemo<EventContextValue>(
    () => ({
      token,
      event,
      participants,
      me: participants.find((p) => p.id === meId) ?? null,
      identityLoaded,
      setMe,
      readOnly: event.status !== "open",
    }),
    [token, event, participants, meId, identityLoaded, setMe],
  );

  return <EventContext.Provider value={value}>{children}</EventContext.Provider>;
}

export function useEvent(): EventContextValue {
  const value = useContext(EventContext);
  if (!value) throw new Error("useEvent must be used inside <EventProvider>");
  return value;
}
