import type { Participant } from "./types";

/** Test fixtures shared across money engine tests. */
export const rossi: Participant = { id: "rossi", name: "Rossi", weight: 4, sortOrder: 0 };
export const bianchi: Participant = { id: "bianchi", name: "Bianchi", weight: 2.5, sortOrder: 1 };
export const verdi: Participant = { id: "verdi", name: "Verdi", weight: 2, sortOrder: 2 };
export const family = [rossi, bianchi, verdi] as const;
