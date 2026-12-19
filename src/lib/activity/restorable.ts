interface ActivityEntryLike<Id> {
  readonly id: Id;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string;
}

/**
 * Activity entries (newest first) that should show "Restore": the newest delete of each expense
 * that is still deleted. Older deletes of the same expense would be ambiguous duplicates.
 */
export function restorableEntryIds<Id>(
  entries: readonly ActivityEntryLike<Id>[],
  deletedExpenseIds: ReadonlySet<string>,
): Set<Id> {
  const seen = new Set<string>();
  const result = new Set<Id>();
  for (const entry of entries) {
    if (entry.entityType !== "expense" || entry.action !== "delete") continue;
    if (seen.has(entry.entityId)) continue;
    seen.add(entry.entityId);
    if (deletedExpenseIds.has(entry.entityId)) result.add(entry.id);
  }
  return result;
}
