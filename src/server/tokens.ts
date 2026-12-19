import "server-only";
import { createHash, randomBytes } from "node:crypto";

const TOKEN_BYTES = 16; // 128 bits
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

/** A new secret event token: 128 bits from the CSPRNG, base64url (22 chars). */
export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function isTokenFormat(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

/** Only sha256(token) is stored; lookups compare hashes through a unique index. */
export function hashToken(token: string): Uint8Array {
  return new Uint8Array(createHash("sha256").update(token, "utf8").digest());
}
