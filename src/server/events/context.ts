import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getDb } from "../db";
import { DomainError } from "../errors";
import {
  findEventByToken,
  getEventSnapshot,
  isUuid,
  type EventRow,
  type EventSnapshot,
} from "./repository";

/** Resolves a token for a server action, or throws not_found. */
export async function requireEvent(token: unknown): Promise<EventRow> {
  if (typeof token !== "string") throw new DomainError("not_found", "event not found");
  const event = await findEventByToken(await getDb(), token);
  if (!event) throw new DomainError("not_found", "event not found");
  return event;
}

/** Per-request cached snapshot for event pages; renders the 404 page for unknown tokens. */
export const loadEventPage = cache(async (token: string): Promise<EventSnapshot> => {
  const db = await getDb();
  const event = await findEventByToken(db, token);
  if (!event) notFound();
  return getEventSnapshot(db, event.id);
});

/** Attribution only: anything that is not a UUID is ignored rather than failing the write. */
export function actorFrom(value: unknown): string | null {
  return typeof value === "string" && isUuid(value) ? value : null;
}
