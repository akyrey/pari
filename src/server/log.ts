const TOKEN_IN_PATH = /\/e\/[A-Za-z0-9_-]{22}/g; // over-redacting is safe

/** Event tokens are bearer secrets: never let them reach logs (SPEC §8.1). */
export function scrubTokens(text: string): string {
  return text.replace(TOKEN_IN_PATH, "/e/[token]");
}

function describeError(error: unknown): Record<string, unknown> {
  if (error instanceof Error)
    return { errorName: error.name, errorMessage: error.message, stack: error.stack };
  return { errorMessage: String(error) };
}

/** Structured server-side error log, scrubbed of tokens. */
export function logError(
  message: string,
  error: unknown,
  context: Record<string, unknown> = {},
): void {
  const entry = {
    level: "error",
    time: new Date().toISOString(),
    message,
    ...context,
    ...describeError(error),
  };
  console.error(scrubTokens(JSON.stringify(entry)));
}
