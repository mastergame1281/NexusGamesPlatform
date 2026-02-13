const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Check if a string is a valid UUID format
 */
export function isUUID(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Normalize a player ID by trimming whitespace and lowercasing UUIDs.
 * Non-UUID values (usernames) are returned trimmed but case-preserved.
 */
export function normalizePlayerId(playerId: string): string {
  const trimmed = playerId?.trim();
  if (!trimmed) return trimmed;
  return isUUID(trimmed) ? trimmed.toLowerCase() : trimmed;
}
