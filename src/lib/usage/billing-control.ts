/** Runtime SubQ billing control (administrator kill switch). */

export type SubqBillingControlState = {
  enabled: boolean;
  reason: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};

export const DEFAULT_BILLING_CONTROL: SubqBillingControlState = {
  enabled: true,
  reason: null,
  updatedAt: null,
  updatedBy: null,
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

export function toSubqBillingControlState(
  value: unknown,
): SubqBillingControlState {
  const record = asRecord(value);

  if (!record) {
    return { ...DEFAULT_BILLING_CONTROL };
  }

  return {
    enabled: record.enabled !== false,
    reason:
      typeof record.reason === "string" && record.reason.trim()
        ? record.reason.trim().slice(0, 200)
        : null,
    updatedAt:
      typeof record.updated_at === "string" ? record.updated_at : null,
    updatedBy:
      typeof record.updated_by === "string" ? record.updated_by : null,
  };
}

export function billingDisabledMessage(reason?: string | null) {
  const suffix = reason ? ` Reason: ${reason}` : "";

  return `New SubQ operations are temporarily disabled by an administrator.${suffix} Your saved documents remain available.`;
}

/**
 * Both the deployment switch and the database control must allow billing.
 * Disabling either one blocks new SubQ work.
 */
export function isSubqBillingAllowed({
  control,
  envEnabled = true,
}: {
  control: SubqBillingControlState;
  envEnabled?: boolean;
}): { allowed: boolean; message: string | null } {
  if (!envEnabled) {
    return {
      allowed: false,
      message: billingDisabledMessage("Deployment switch"),
    };
  }

  if (!control.enabled) {
    return {
      allowed: false,
      message: billingDisabledMessage(control.reason),
    };
  }

  return { allowed: true, message: null };
}

export function parseBillingControlInput(
  value: unknown,
): { enabled: boolean; reason: string | null } | null {
  const record = asRecord(value);

  if (!record || typeof record.enabled !== "boolean") {
    return null;
  }

  const reason =
    typeof record.reason === "string"
      ? record.reason.replace(/\s+/g, " ").trim().slice(0, 200)
      : "";

  return { enabled: record.enabled, reason: reason || null };
}
