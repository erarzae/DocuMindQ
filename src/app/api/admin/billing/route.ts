import { NextResponse } from "next/server";

import { isAdminUser, parseAdminUserIds } from "@/lib/admin/access";
import { getCurrentUser } from "@/lib/auth";
import { needsMfaVerification } from "@/lib/auth/mfa";
import { serverEnv } from "@/lib/env/server";
import { parseBillingControlInput } from "@/lib/usage/billing-control";
import {
  readSubqBillingControl,
  setSubqBillingControl,
} from "@/lib/usage/subq-usage";
import { createClient } from "@/lib/supabase/server";

async function authorize() {
  const user = await getCurrentUser();

  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Sign in to continue." },
        { status: 401 },
      ),
    };
  }

  if (!isAdminUser(user.id, parseAdminUserIds(serverEnv.ADMIN_USER_IDS))) {
    return {
      response: NextResponse.json(
        { error: "Administrator access is required." },
        { status: 403 },
      ),
    };
  }

  const supabase = await createClient();
  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aal && needsMfaVerification(aal)) {
    return {
      response: NextResponse.json(
        {
          error: "Verify your second factor first.",
          code: "mfa_required",
        },
        { status: 403 },
      ),
    };
  }

  return { user };
}

/** Administrator-only kill switch state. */
export async function GET() {
  const auth = await authorize();
  if ("response" in auth) return auth.response;

  try {
    const billing = await readSubqBillingControl();

    return NextResponse.json({
      billing,
      deploymentEnabled: serverEnv.SUBQ_BILLING_ENABLED !== "false",
    });
  } catch {
    return NextResponse.json(
      { error: "Could not read the SubQ billing control." },
      { status: 500 },
    );
  }
}

/** Administrator-only kill switch update. Ordinary users cannot reach it. */
export async function POST(request: Request) {
  const auth = await authorize();
  if ("response" in auth) return auth.response;

  const payload = await request.json().catch(() => null);
  const parsed = parseBillingControlInput(payload);

  if (!parsed) {
    return NextResponse.json(
      { error: "Provide { enabled: boolean, reason?: string }." },
      { status: 400 },
    );
  }

  try {
    const billing = await setSubqBillingControl({
      enabled: parsed.enabled,
      reason: parsed.reason,
      updatedBy: auth.user.id,
    });

    return NextResponse.json({ billing });
  } catch {
    return NextResponse.json(
      { error: "Could not update the SubQ billing control." },
      { status: 500 },
    );
  }
}
