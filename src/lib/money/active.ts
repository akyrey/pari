/** True when a row has not been soft-deleted. */
export function isActive(row: { readonly deletedAt?: Date | string | null }): boolean {
  return row.deletedAt === undefined || row.deletedAt === null;
}
