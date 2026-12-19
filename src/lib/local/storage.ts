/**
 * Browser-only conveniences (SPEC §4): local profile, "my events" and "who am I" per event.
 * None of this is security; every read is validated and every access tolerates blocked storage.
 */
import { z } from "zod";

const PROFILE_KEY = "pari:profile";
const EVENTS_KEY = "pari:events";
const IDENTITY_KEY = "pari:identity";
const MAX_REMEMBERED_EVENTS = 50;

const profileSchema = z.object({
  name: z.string().min(1).max(40),
  weight: z.number().positive().max(20),
  satispayLink: z.string().max(500).optional(),
});
export type LocalProfile = z.infer<typeof profileSchema>;

const myEventSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  name: z.string().max(80),
  date: z.string().max(10),
});
export type MyEvent = z.infer<typeof myEventSchema>;

const identitySchema = z.record(z.string(), z.uuid());

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full, blocked or private mode: these are conveniences only.
  }
}

export function getProfile(): LocalProfile | null {
  const parsed = profileSchema.safeParse(read(PROFILE_KEY));
  return parsed.success ? parsed.data : null;
}

const PROFILE_CHANGE_EVENT = "pari:profile-change";

export function setProfile(profile: LocalProfile): void {
  write(PROFILE_KEY, profile);
  window.dispatchEvent(new Event(PROFILE_CHANGE_EVENT));
}

/** Raw stored profile: a stable primitive for useSyncExternalStore. */
export function profileSnapshot(): string | null {
  try {
    return localStorage.getItem(PROFILE_KEY);
  } catch {
    return null;
  }
}

/** Calls `listener` when the profile is saved in this tab or in another one. */
export function subscribeProfile(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === PROFILE_KEY || event.key === null) listener();
  };
  window.addEventListener(PROFILE_CHANGE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PROFILE_CHANGE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getMyEvents(): MyEvent[] {
  const raw = read(EVENTS_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    const parsed = myEventSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

export function rememberEvent(event: MyEvent): void {
  const others = getMyEvents().filter((e) => e.token !== event.token);
  write(EVENTS_KEY, [event, ...others].slice(0, MAX_REMEMBERED_EVENTS));
}

export function forgetEvent(token: string): void {
  write(
    EVENTS_KEY,
    getMyEvents().filter((e) => e.token !== token),
  );
}

function getIdentities(): Record<string, string> {
  const parsed = identitySchema.safeParse(read(IDENTITY_KEY));
  return parsed.success ? parsed.data : {};
}

export function getIdentity(eventId: string): string | null {
  return getIdentities()[eventId] ?? null;
}

export function setIdentity(eventId: string, participantId: string | null): void {
  const { [eventId]: _previous, ...rest } = getIdentities();
  write(IDENTITY_KEY, participantId ? { ...rest, [eventId]: participantId } : rest);
}
