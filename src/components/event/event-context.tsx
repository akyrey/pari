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
  /** True when the visitor must pick a family (none chosen, or theirs was removed). */
  readonly needsIdentity: boolean;
  /** `pending`: the family was just created and is not in `participants` until the refresh lands. */
  readonly setMe: (participantId: string | null, options?: { pending?: boolean }) => void;
  readonly readOnly: boolean;
  /** An editor on this page holds typed changes that leaving would discard. */
  readonly hasUnsavedChanges: boolean;
  readonly setUnsavedChanges: (value: boolean) => void;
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
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [hasUnsavedChanges, setUnsavedChanges] = useState(false);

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
    (participantId: string | null, options: { pending?: boolean } = {}) => {
      setIdentity(event.id, participantId);
      setMeId(participantId);
      setPendingId(options.pending ? participantId : null);
    },
    [event.id],
  );

  const value = useMemo<EventContextValue>(() => {
    const me = participants.find((p) => p.id === meId) ?? null;
    const readOnly = event.status !== "open";
    const waitingForNewFamily = pendingId !== null && pendingId === meId;
    return {
      token,
      event,
      participants,
      me,
      identityLoaded,
      needsIdentity: identityLoaded && !me && !waitingForNewFamily && !readOnly,
      setMe,
      readOnly,
      hasUnsavedChanges,
      setUnsavedChanges,
    };
  }, [token, event, participants, meId, pendingId, identityLoaded, setMe, hasUnsavedChanges]);

  return <EventContext.Provider value={value}>{children}</EventContext.Provider>;
}

export function useEvent(): EventContextValue {
  const value = useContext(EventContext);
  if (!value) throw new Error("useEvent must be used inside <EventProvider>");
  return value;
}
