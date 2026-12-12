/**
 * Live two-account isolation harness.
 *
 * It is intentionally gated: it does nothing unless a dedicated staging
 * Supabase project is explicitly configured. Never point it at production.
 *
 * Required environment variables (set in your shell, never commit them):
 *   STAGING_SUPABASE_URL
 *   STAGING_SUPABASE_ANON_KEY
 *   STAGING_SUPABASE_SERVICE_ROLE_KEY
 *   STAGING_CONFIRM=yes
 *
 * Optional:
 *   STAGING_APP_URL  (reserved for browser/cookie-based API tests)
 *
 * The script creates two disposable confirmed accounts, seeds owned rows
 * with the service role, and verifies that account B cannot read or delete
 * account A's rows through PostgREST or Storage. It cleans up afterwards.
 */

const env = process.env;
const url = env.STAGING_SUPABASE_URL;
const anon = env.STAGING_SUPABASE_ANON_KEY;
const service = env.STAGING_SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anon || !service) {
  console.log("NOT VERIFIED: staging Supabase is not configured.");
  console.log(
    "Set STAGING_SUPABASE_URL, STAGING_SUPABASE_ANON_KEY and STAGING_SUPABASE_SERVICE_ROLE_KEY for a dedicated staging project.",
  );
  process.exit(0);
}

if (env.STAGING_CONFIRM !== "yes") {
  console.log("NOT VERIFIED: staging confirmation missing.");
  console.log(
    "Confirm the target project is staging (never production), then set STAGING_CONFIRM=yes.",
  );
  process.exit(0);
}

const base = url.replace(/\/+$/, "");
const failures = [];
const createdUserIds = [];
let storagePath = null;

function check(condition, label, detail = "") {
  if (condition) {
    console.log(`PASS ${label}`);
  } else {
    failures.push(`${label}${detail ? `: ${detail}` : ""}`);
    console.log(`FAIL ${label}${detail ? `: ${detail}` : ""}`);
  }
}

async function request(path, { token, key = anon, method = "GET", body, headers = {} } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token ?? key}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, ok: response.ok, json, text };
}

async function createAccount(label) {
  const email = `documindq-isolation-${label}-${crypto.randomUUID()}@example.invalid`;
  const password = `${crypto.randomUUID()}Aa1!`;
  const created = await request("/auth/v1/admin/users", {
    token: service,
    key: service,
    method: "POST",
    body: { email, password, email_confirm: true },
  });

  if (!created.ok || !created.json?.id) {
    throw new Error(`Could not create the ${label} staging account.`);
  }

  createdUserIds.push(created.json.id);

  const signIn = await request("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email, password },
  });

  if (!signIn.ok || !signIn.json?.access_token) {
    throw new Error(`Could not sign in the ${label} staging account.`);
  }

  return {
    id: created.json.id,
    email,
    token: signIn.json.access_token,
  };
}

function rows(result) {
  return Array.isArray(result.json) ? result.json : [];
}

async function main() {
  const accountA = await createAccount("a");
  const accountB = await createAccount("b");

  const documentId = crypto.randomUUID();
  const conversationId = crypto.randomUUID();
  const comparisonId = crypto.randomUUID();
  const comparisonConversationId = crypto.randomUUID();
  const usageRequestId = crypto.randomUUID();
  storagePath = `${accountA.id}/${documentId}.pdf`;

  // Seed account A's data with the service role.
  const seeds = [
    ["/rest/v1/documents", {
      id: documentId,
      user_id: accountA.id,
      filename: "isolation-test.pdf",
      storage_path: storagePath,
      file_size: 128,
      mime_type: "application/pdf",
      processing_status: "processed",
    }],
    ["/rest/v1/document_pages", {
      document_id: documentId,
      page_number: 1,
      page_text: "Account A private page text",
    }],
    ["/rest/v1/document_analyses", {
      document_id: documentId,
      status: "completed",
      analysis: { title: "Account A analysis" },
      model: "staging-test",
    }],
    ["/rest/v1/document_research_intelligence", {
      document_id: documentId,
      status: "completed",
      intelligence: { title: { value: "Account A research" } },
      model: "staging-test",
    }],
    ["/rest/v1/conversations", {
      id: conversationId,
      user_id: accountA.id,
      document_id: documentId,
    }],
    ["/rest/v1/messages", {
      conversation_id: conversationId,
      role: "user",
      content: "Account A private message",
    }],
    ["/rest/v1/comparisons", {
      id: comparisonId,
      user_id: accountA.id,
      title: "Account A comparison",
      document_set_key: `staging-${comparisonId}`,
      status: "completed",
      result: { overview: "Account A comparison result" },
      model: "staging-test",
    }],
    ["/rest/v1/comparison_documents", {
      comparison_id: comparisonId,
      document_id: documentId,
      position: 1,
      analysis_updated_at: new Date().toISOString(),
    }],
    ["/rest/v1/comparison_conversations", {
      id: comparisonConversationId,
      comparison_id: comparisonId,
      user_id: accountA.id,
      title: "Account A follow-up",
    }],
    ["/rest/v1/comparison_messages", {
      comparison_id: comparisonId,
      conversation_id: comparisonConversationId,
      role: "assistant",
      content: "Account A comparison answer",
    }],
    ["/rest/v1/subq_usage_events", {
      user_id: accountA.id,
      request_id: usageRequestId,
      operation: "analysis",
      document_id: documentId,
      status: "succeeded",
    }],
  ];

  for (const [path, body] of seeds) {
    const result = await request(path, {
      token: service,
      key: service,
      method: "POST",
      body,
      headers: { Prefer: "return=minimal" },
    });
    if (!result.ok) {
      throw new Error(`Could not seed ${path} (status ${result.status}).`);
    }
  }

  // Upload a small object owned by A.
  const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
  const upload = await fetch(
    `${base}/storage/v1/object/documents/${storagePath}`,
    {
      method: "POST",
      headers: {
        apikey: anon,
        Authorization: `Bearer ${accountA.token}`,
        "Content-Type": "application/pdf",
      },
      body: pdfBytes,
    },
  );
  if (!upload.ok) {
    throw new Error(`Could not upload the staging test object (${upload.status}).`);
  }

  // Positive control: A can read its own rows.
  const ownDocument = await request(
    `/rest/v1/documents?select=id&id=eq.${documentId}`,
    { token: accountA.token },
  );
  check(rows(ownDocument).length === 1, "A can read its own document");

  // Negative checks: B sees nothing.
  const cases = [
    ["document", `/rest/v1/documents?select=id&id=eq.${documentId}`],
    ["page text", `/rest/v1/document_pages?select=*&document_id=eq.${documentId}`],
    ["analysis", `/rest/v1/document_analyses?select=*&document_id=eq.${documentId}`],
    ["research intelligence", `/rest/v1/document_research_intelligence?select=*&document_id=eq.${documentId}`],
    ["conversation", `/rest/v1/conversations?select=*&id=eq.${conversationId}`],
    ["messages", `/rest/v1/messages?select=*&conversation_id=eq.${conversationId}`],
    ["comparison", `/rest/v1/comparisons?select=*&id=eq.${comparisonId}`],
    ["comparison messages", `/rest/v1/comparison_messages?select=*&comparison_id=eq.${comparisonId}`],
    ["comparison conversations", `/rest/v1/comparison_conversations?select=*&comparison_id=eq.${comparisonId}`],
    ["comparison membership", `/rest/v1/comparison_documents?select=*&comparison_id=eq.${comparisonId}`],
  ];

  for (const [label, path] of cases) {
    const result = await request(path, { token: accountB.token });
    check(
      result.ok && rows(result).length === 0,
      `B cannot read A's ${label}`,
      `status ${result.status}`,
    );
  }

  // Usage ledger has no browser grant at all.
  const usageAsB = await request("/rest/v1/subq_usage_events?select=*", {
    token: accountB.token,
  });
  check(
    !usageAsB.ok || rows(usageAsB).length === 0,
    "B cannot inspect the SubQ usage ledger",
    `status ${usageAsB.status}`,
  );

  // B cannot delete A's document row.
  const deleteAsB = await request(`/rest/v1/documents?id=eq.${documentId}`, {
    token: accountB.token,
    method: "DELETE",
    headers: { Prefer: "return=representation" },
  });
  check(
    rows(deleteAsB).length === 0,
    "B cannot delete A's document",
    `status ${deleteAsB.status}`,
  );

  const stillThere = await request(
    `/rest/v1/documents?select=id&id=eq.${documentId}`,
    { token: service, key: service },
  );
  check(rows(stillThere).length === 1, "A's document still exists after B's delete");

  // B cannot download A's stored file.
  const downloadAsB = await fetch(
    `${base}/storage/v1/object/documents/${storagePath}`,
    {
      headers: {
        apikey: anon,
        Authorization: `Bearer ${accountB.token}`,
      },
    },
  );
  check(
    !downloadAsB.ok,
    "B cannot download A's stored PDF",
    `status ${downloadAsB.status}`,
  );

  if (env.STAGING_APP_URL) {
    console.log(
      "NOTE: route-level cookie-session tests require a browser harness; this script covers PostgREST and Storage.",
    );
  }
}

try {
  await main();
} catch (error) {
  failures.push(error instanceof Error ? error.message : "unknown harness error");
  console.error("Harness error:", error instanceof Error ? error.message : error);
} finally {
  if (storagePath) {
    await fetch(`${base}/storage/v1/object/documents/${storagePath}`, {
      method: "DELETE",
      headers: { apikey: service, Authorization: `Bearer ${service}` },
    }).catch(() => undefined);
  }

  for (const userId of createdUserIds) {
    await request(`/auth/v1/admin/users/${userId}`, {
      token: service,
      key: service,
      method: "DELETE",
    }).catch(() => undefined);
  }
}

if (failures.length > 0) {
  console.error(`\n${failures.length} isolation check(s) failed:`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("\nStaging two-account isolation harness completed.");
