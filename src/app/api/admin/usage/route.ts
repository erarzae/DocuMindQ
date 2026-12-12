import { NextResponse } from "next/server";

import { isAdminUser, parseAdminUserIds } from "@/lib/admin/access";
import { getCurrentUser } from "@/lib/auth";
import { serverEnv } from "@/lib/env/server";
import {
  aggregateUsageEvents,
  parseUsageWindowDays,
} from "@/lib/usage/aggregate";
import { loadUsageEvents } from "@/lib/usage/query";

/**
 * Administrator-only usage aggregates. It never returns user ids, request ids
 * or per-user records, and it never calls SubQ.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sign in to continue." },
      { status: 401 },
    );
  }

  const adminIds = parseAdminUserIds(serverEnv.ADMIN_USER_IDS);
  if (!isAdminUser(user.id, adminIds)) {
    return NextResponse.json(
      { error: "Administrator access is required." },
      { status: 403 },
    );
  }

  const days = parseUsageWindowDays(
    new URL(request.url).searchParams.get("days"),
  );

  try {
    const events = await loadUsageEvents({ days });

    return NextResponse.json({
      days,
      generatedAt: new Date().toISOString(),
      aggregate: aggregateUsageEvents(events),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load usage data." },
      { status: 500 },
    );
  }
}
