/** Administrator access for server-only usage views. */

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Parses a comma-separated allowlist of user UUIDs. Invalid entries are
 * dropped; an empty or missing value means nobody is an administrator.
 */
export function parseAdminUserIds(
  value: string | null | undefined,
): string[] {
  if (!value) {
    return [];
  }

  return [
    ...new Set(
      value
        .split(",")
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => UUID.test(entry)),
    ),
  ];
}

export function isAdminUser(
  userId: string | null | undefined,
  adminUserIds: string[],
): boolean {
  if (!userId) {
    return false;
  }

  return adminUserIds.includes(userId.trim().toLowerCase());
}
