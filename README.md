# DocuMindQ

**Scientific document intelligence with page-level evidence.**

DocuMindQ is a web app for people who have to read scientific documents closely: research papers, laboratory manuals, SOPs and reports. You upload a PDF once, SubQ Savant reads the whole document, and DocuMindQ turns the result into sections you can actually work with, including objectives, methods, findings, statistics, limitations and the evidence behind each one.

What separates it from a generic document chatbot is the citation check. Every page number and quotation shown in the interface is verified against text extracted locally from the PDF. If a quote cannot be found on its page, it is hidden instead of being displayed as if it were real. That matters in scientific work, where a plausible summary is not the same thing as a claim you can trace back to the source.

---

## Overview

Scientific PDFs are long, structurally complex and easy to misquote. A single paper can mix the authors' own results, results reported from other studies, statistics, limitations and future work across dozens of pages. Manual reading does not scale, and generic chatbots often answer confidently without being able to point to the exact page that supports a claim.

The workflow a document goes through looks like this:

1. The PDF is stored privately and uploaded **once** to the SubQ Files API.
2. Savant reads the whole document through the SubQ Responses API. DocuMindQ does not chunk the PDF or use embeddings for retrieval.
3. The model returns structured JSON, including page numbers and verbatim quotations for its evidence.
4. DocuMindQ verifies those quotations against page text extracted locally with PDF.js. A citation is shown only if the quotation is actually found on the claimed page (or on the page where it was found).
5. Results are cached in Supabase, so reopening a document does not repeat the SubQ request.

---

## Problem

Reading one paper is manageable. Keeping ten of them straight is not. The hard part is rarely the abstract; it is the details: which result belongs to the paper itself and which was reported from a cited study, which number came from which experiment, what the authors admitted as a limitation, and where on the page a claim actually appears.

That gets worse when the work is time-limited. You have to read, understand, compare and then verify. A summary that sounds right but cannot be traced to a page is not much use, and a comparison that silently mixes two experimental conditions is worse than no comparison at all.

DocuMindQ is aimed at researchers, students, laboratory professionals, academics and scientific institutions who need to move through documents faster without giving up the source.

## Solution

DocuMindQ keeps the document as the unit of context instead of trying to pre-chunk it. Savant reads the whole file, the app asks for structured output, and a local verifier decides what is allowed on screen.

- **One SubQ file per document**, reused by analysis, research intelligence, chat and comparison.
- **Strict JSON-schema outputs** for every Savant workflow, validated with Zod before storage.
- **Local citation verification**: page text comes from PDF.js, and a quote is shown only if it is found on the page.
- **Cached, explicit operations**: results are stored per document, and a billable request is reserved against per-user limits before it starts.
- **Private by default**: Supabase Row Level Security, private Storage, and ownership checks on every server operation.

---

## Key features

- **Document library** with direct-to-Storage PDF uploads, processing status and deletion.
- **Document analysis**: objectives, methodology, findings, limitations, conclusion, plus laboratory SOP intelligence (materials, equipment, steps, precautions, acceptance criteria).
- **Scientific research intelligence**: document type, study attribution, methods, statistics, numerical results and evidence classified as explicit, inferred or not reported.
- **Evidence-based document chat** with follow-up questions and page-verified citations.
- **Multi-document comparison** of 2–5 documents across objectives, methodology, findings, limitations and conclusions, including similarities, differences, apparent contradictions and research-gap candidates.
- **Comparison follow-up chat** over a saved comparison.
- **Research appraisal**: document-type-aware criteria that report what information is present, without producing a quality score.
- **Research synthesis foundation**: deterministic cross-document evidence grouping, comparability guards and gap classification.
- **Account controls**: JSON/PDF/DOCX data export, account deletion and TOTP multi-factor authentication.
- **Usage protection**: per-user rate, concurrency, daily and monthly request limits with an administrator kill switch.

---

## How DocuMindQ Uses SubQ Savant

### Two SubQ services, one model

It is easy to blur these together, so here is the split exactly as the code uses it:

| SubQ service | Endpoint used | Purpose in DocuMindQ |
|---|---|---|
| **Files API** | `POST /files` (purpose `assistants`), `GET /files/{file_id}`, `DELETE /files/{file_id}` | Uploads each PDF once, reports processing status, deletes the file when the document is deleted |
| **Responses API** | `POST /responses` with model `subq-savant-1.4` | Runs every Savant inference: analysis, research intelligence, document chat, comparison and comparison chat |

There is no SDK wrapper: `src/lib/subq/files.ts` and `src/lib/subq/responses.ts` call the REST API with `fetch`, using a server-only bearer key. The base URL defaults to `https://api.subq.ai/v1` and the model defaults to `subq-savant-1.4`; both are configurable with `SUBQ_BASE_URL` and `SUBQ_MODEL`.

### What is sent to Savant

Every Responses API call contains:

- `model`: `subq-savant-1.4` by default.
- `instructions`: a workflow-specific system prompt.
- `input`: either a PDF reference (`{"type": "input_file", "file_id": "..."}`) plus a short instruction, or plain text.
- `text.format`: a strict JSON schema for the expected output.
- `max_output_tokens`: 32,000.
- `reasoning.effort`: `low` for extraction and chat, `high` for multi-document comparison.
- `previous_response_id`: only for follow-up chat turns.

DocuMindQ does **not** send extracted page text to Savant. Page text stays in Supabase and is used locally for verification.

### Where Savant is called

| Workflow | Implementation | Input to Savant | Reasoning effort | Timeout |
|---|---|---|---|---|
| Document analysis | `src/lib/analysis/run.ts` | PDF `file_id` + instruction | low | 295 s |
| Research intelligence | `src/lib/research/run.ts` | PDF `file_id` + instruction | low | 295 s |
| Document chat (first turn) | `src/app/api/documents/[id]/chat/route.ts` | PDF `file_id` + question | low | 55 s |
| Document chat (follow-up) | same route | Question + `previous_response_id` | low | 55 s |
| Multi-document comparison | `src/lib/comparison/run.ts` | Text dossier of cached analyses + comparison question | high | 295 s |
| Comparison follow-up chat | `src/lib/comparison/chat-run.ts` | Question + prior response id, or saved comparison context + history | low | 115 s |

Analysis, research intelligence and comparison run in Next.js `after()` callbacks after the route returns `202`. Chat runs synchronously.

### How long-context processing works

The strategy is simple to describe: upload the PDF once, then reference it instead of pasting it in pieces.

- **One upload per document.** `POST /files` returns a `file_id`, stored in `documents.subq_file_id`. Every later Savant call references that same file; the PDF is never uploaded again.
- **No chunking or embeddings.** The document is passed to Savant as a whole file reference. Long documents are handled by the model's long-context window rather than by a vector store or retrieval pipeline.
- **Comparison is text-context work.** The comparison route builds a bounded dossier from cached analyses (page-referenced statements and verified quotations, capped at 60,000 characters overall and 12,000 per document) and asks Savant to reason across it. No PDFs are sent for comparison.
- **Follow-ups preserve context server-side.** The Responses API returns a response id; DocuMindQ stores it in `conversations.subq_previous_response_id` or `comparison_conversations.subq_previous_response_id` and sends only the new question on the next turn.
- **Expired context is recovered explicitly.** If SubQ returns 404 for a stored context, DocuMindQ clears the id and asks the user to rebuild. A rebuild is a new, explicitly requested, usage-reserved request: document chat reuses the existing PDF `file_id` plus bounded saved history; comparison chat rebuilds from the saved comparison and saved conversation history. No automatic second request is made.

### How responses are handled

The route treats the response as data to validate, not as an answer to display directly:

1. The response must have `status: "completed"` and no `incomplete_details`.
2. The text is taken from the last `message` output item (not the first), falling back to `output_text`.
3. The JSON is parsed and validated with the workflow's Zod schema.
4. Evidence items are verified locally against page text.
5. The result is stored as JSONB with the model, timestamp, page count and omission counters.
6. Provider token usage is stored in the usage ledger only when SubQ actually returns it.

Failures are stored as an error state and are **not retried automatically**, because a retry is another billable request.

### How citations are generated and verified

This is what gives the evidence labels meaning.

Savant is instructed to return, for each evidence item, a short verbatim quotation and the 1-based PDF page. DocuMindQ then:

1. Extracts page text once with PDF.js and caches it in `document_pages`.
2. Normalizes the quotation and page text (Unicode, quotes, dashes, whitespace, hyphenation).
3. Requires an exact normalized match, or a conservative contiguous token-sequence match.
4. Corrects the page if the quotation exists on a different page.
5. Rejects the item if it cannot be found, hides it from the UI and increments an omission counter.

This verifies that the quotation exists. It does not prove that the quotation logically supports the claim, so the interface always distinguishes verified document evidence from model interpretation.

### Integration diagram

```mermaid
flowchart TD
    A["User uploads a PDF"] --> B["Supabase Storage (private)"]
    A --> C["documents row"]
    C --> D["SubQ Files API<br/>POST /files"]
    D --> E["subq_file_id stored once"]
    E --> F["Savant Responses API<br/>document analysis"]
    E --> G["Savant Responses API<br/>research intelligence"]
    E --> H["Savant Responses API<br/>document chat, first turn"]
    H --> I["previous_response_id<br/>follow-up turns"]
    F --> J["Cached analysis"]
    G --> K["Cached research intelligence"]
    J --> L["Comparison dossier (text)"]
    K --> L
    L --> M["Savant Responses API<br/>multi-document comparison"]
    M --> N["Comparison follow-up chat"]
    F --> O["Local PDF.js page text"]
    G --> O
    H --> O
    M --> O
    O --> P["Quotation and page verification"]
    P --> Q["Verified evidence shown to the user"]
```

### Follow-up sequence

```mermaid
sequenceDiagram
    autonumber
    participant User
    participant Route as Next.js route
    participant DB as Supabase
    participant Savant as SubQ Savant

    User->>Route: Ask a question
    Route->>DB: Load conversation and saved response id
    alt First turn
        Route->>Savant: Responses API with file_id and question
    else Follow-up
        Route->>Savant: Responses API with previous_response_id and question
    end
    Savant-->>Route: Structured answer and evidence
    Route->>Route: Verify quotations against page text
    Route->>DB: Save messages and the new response id
    Route-->>User: Answer with verified citations
```

### Which features depend on Savant

Savant is required for document analysis, research intelligence, document chat (including follow-ups), multi-document comparison and comparison follow-up chat.

Research appraisal and the synthesis planner are deterministic local code. They consume cached research intelligence and do not call Savant. Account management, exports, MFA and the usage dashboard also do not call Savant.

---

## Document processing workflow

1. The browser asks `POST /api/documents` for an upload slot.
2. The server validates the filename, size and MIME type, inserts a `documents` row owned by the session user and returns a short-lived signed upload URL.
3. The browser uploads the PDF directly to Supabase Storage with progress.
4. `POST /api/documents/[id]/finalize` downloads the object, checks its size and `%PDF-` header, uploads it once to the SubQ Files API and stores `subq_file_id`.
5. While SubQ processes the file, the client polls `GET /api/documents/[id]/status`, which persists the status.
6. Analysis, research intelligence, chat and comparison reuse the stored file id.
7. Page text is extracted locally on first use and cached for verification.
8. Completed results are cached in Supabase and reused.

---

## System architecture

```mermaid
flowchart LR
    Browser["Browser<br/>Next.js client components"] --> App["Next.js App Router<br/>server components and route handlers"]
    App --> Auth["Supabase Auth"]
    App --> DB["Supabase Postgres<br/>RLS-protected"]
    App --> Storage["Supabase Storage<br/>private PDF bucket"]
    App --> SubQ["SubQ API<br/>Files + Responses"]
    App --> PDF["PDF.js<br/>page text extraction"]
    DB --> Cache["Cached analyses, research intelligence and comparisons"]
```

- The browser never receives the SubQ key or the service-role key.
- Route handlers authenticate with Supabase, check document ownership, and use the service role only for trusted state changes.
- Long-running SubQ calls are claimed in the database and executed in `after()` callbacks; results are saved as JSONB.
- The `background_jobs` table and its claim functions are a durable-job foundation. No worker is deployed in this repository, so the actual execution path is still `after()`.
- A usage ledger reserves each billable request before it starts.

---

## Technology stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Authentication | Supabase Auth (email/password, password recovery, TOTP MFA) |
| Database | Supabase Postgres with Row Level Security |
| Storage | Supabase Storage (private bucket) |
| Model | SubQ Savant 1.4 (`subq-savant-1.4`) via the SubQ Responses API |
| SubQ file handling | SubQ Files API |
| PDF processing | PDF.js (`pdfjs-dist`) |
| Validation | Zod |
| Export rendering | `pdf-lib` (+ `@pdf-lib/fontkit`), `docx` |
| Tests | Node.js ESM test scripts with fixtures |

---

## Security and privacy

- **Authentication** is required on every application page and API route.
- **Row Level Security** is enabled on every user-facing table; browser roles are read-only apart from explicitly scoped deletions.
- **Private storage**: PDFs live in a private bucket, in a folder named after the authenticated user.
- **Ownership checks** precede every server-side document, conversation or comparison operation.
- **Server-only secrets**: SubQ and service-role keys are imported only in `server-only` modules.
- **Citation verification**: unverified quotations are never displayed as evidence.
- **Usage protection**: atomic per-user reservations, concurrency caps, daily/monthly request budgets, duplicate-request keys and an administrator kill switch.
- **Data controls**: account export, account deletion and MFA are available in Account settings.
- **Logging**: operational logs contain identifiers, durations, outcomes and token usage when reported. They do not contain PDF text, chat messages, passwords, tokens or API keys.

Documents are sent to SubQ only when the user explicitly starts an analysis, research, chat or comparison operation.

A note on verification: the controls above are implemented in the repository and covered by offline checks. That is not the same as live verification. Two-account isolation, email delivery, MFA enrollment and real SubQ behaviour need a configured Supabase project, and the gated isolation harness reports **NOT VERIFIED** until one is supplied. I would rather state that plainly than imply those flows have been proven in production.

---

## Installation

Requirements: Node.js 20.9 or later and a Supabase project.

```bash
# Clone or download this repository, then:
cd DocuMindQ
npm install
```

Create `.env.local` in the project root (copy `.env.example` if your checkout includes it) and fill in the values described below.

### Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. Enable the **Email** authentication provider.
3. Set the **Site URL** and add `${APP_URL}/auth/callback` as a redirect URL.
4. Apply the SQL files in `supabase/migrations/` **in filename order** using the Supabase SQL editor.
5. Optionally enable TOTP MFA in the Supabase Auth settings.

> **Before applying migrations:** read each file, check which ones your project has already run, and take a backup first. Pasting pending migrations into an existing production database without checking can change permissions (for example, it removes direct browser deletion of documents) or fail halfway through. Use a fresh project, or one you have deliberately prepared for the current code.
>
> The application in this repository expects the full migration set. A database missing recent migrations can return errors such as `PGRST202` (a missing function) or `PGRST205` (a missing table), and SubQ operations will fail closed rather than run unprotected.

### SubQ setup

Create an API key in the SubQ console (`https://console.subq.ai`) and set `SUBQ_API_KEY`. The default model is `subq-savant-1.4`.

---

## Environment variable configuration

All variables are read on the server except the two `NEXT_PUBLIC_` Supabase values.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL (browser-safe) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon key, protected by RLS (browser-safe) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-side document processing and cleanup |
| `SUBQ_API_KEY` | Yes | SubQ bearer key (server only) |
| `SUBQ_BASE_URL` | No | Defaults to `https://api.subq.ai/v1` |
| `SUBQ_MODEL` | No | Defaults to `subq-savant-1.4` |
| `APP_URL` | Production | Public origin used for auth email links and metadata |
| `ADMIN_USER_IDS` | No | Comma-separated Supabase user UUIDs allowed to view admin usage |
| `SUBQ_RATE_LIMIT_PER_MINUTE` | No | Billable requests per rolling minute (default 6) |
| `SUBQ_CONCURRENT_LIMIT` | No | Simultaneous SubQ operations (default 2) |
| `SUBQ_DAILY_REQUEST_LIMIT` | No | Billable requests per UTC day (default 50) |
| `SUBQ_MONTHLY_REQUEST_LIMIT` | No | Billable requests per UTC month (default 500) |
| `SUBQ_USAGE_STALE_MINUTES` | No | Age at which a stuck reservation stops counting as concurrent (default 15) |
| `SUBQ_BILLING_ENABLED` | No | Deployment kill switch; `false` stops new billable SubQ work |

Never commit `.env.local`. Never prefix a secret with `NEXT_PUBLIC_`.

---

## Local development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The landing page is public; sign in to reach the workspace.

Other scripts:

```bash
npm run build      # production build
npm run start      # run the production build
npm run lint       # ESLint
npm run typecheck  # TypeScript, no emit
npm run test:research  # offline regression suite
```

Password recovery and email confirmation require SMTP configured in Supabase. Without it, the app still works but those emails are not delivered.

---

## Project structure

```
src/
  app/
    (app)/              protected shell: dashboard, documents, compare, account, admin
    (auth)/             login, signup, password recovery, MFA challenge
    (legal)/            privacy and terms
    api/                document, comparison, account, admin and chat routes
    auth/callback/      Supabase email/recovery callback
    page.tsx            public landing page
  components/           analysis, appraisal, auth, chat, comparison, documents,
                        layout, research, account and UI components
  lib/
    account/            export bundle, readable model, PDF/DOCX renderers, deletion plan
    admin/              administrator allowlist
    analysis/           analysis schema, prompt, run and verification
    appraisal/          deterministic appraisal profiles, criteria and builder
    auth/               redirect validation, rate limits, MFA helpers, routing paths
    chat/               chat schema, prompt, DTOs, history and request ids
    comparison/         dossier, schema, prompt, run, build and follow-up chat
    documents/          constants, schemas, PDF text, citations and status
    env/                validated public and server environment
    jobs/               durable job-state foundation
    observability/      structured operation logs
    processing/         processing-state presentation and polling backoff
    research/           research schema, prompt, run, build, state and cache keys
    subq/               server-only SubQ Files and Responses clients
    supabase/           browser, server, proxy and admin clients
    synthesis/          deterministic cross-document planner, table and gaps
    usage/              limits, policy, ledger client, aggregation and billing control
supabase/
  migrations/           ordered SQL migrations
tests/                  offline regression and integration harnesses
fixtures/               Clearly labelled synthetic test fixtures
public/brand/           official logo, icon and generated metadata images
src/assets/fonts/       Liberation Sans (SIL OFL) embedded in PDF exports
```

---

## Testing

```bash
npm run test:research   # all offline suites
npm run typecheck
npm run lint
npm run build
```

The suite covers synthetic research extraction regression, PDF page extraction and evidence verification, legacy cache compatibility, deterministic appraisal and synthesis, cache keys, SubQ usage policy, processing recovery, auth redirects, chat context and duplicate handling, usage aggregation, log redaction, polling backoff, frontend structure, landing/brand checks, production-readiness guards, account lifecycle, export formats and credit protection.

These tests never call SubQ. A separate two-account isolation harness (`tests/staging-isolation.mjs`) runs only when a dedicated staging project is explicitly configured through `STAGING_*` environment variables; otherwise it prints **NOT VERIFIED** and exits.

---

## Competition context and acknowledgements

DocuMindQ was prepared as a competition project demonstrating long-context scientific document intelligence on **SubQ Savant 1.4**. The competition's rules and judging criteria are defined by its organizers.

Acknowledgements:

- **SubQ** for Savant 1.4 and the Files and Responses APIs.
- **Supabase** for authentication, Postgres, Row Level Security and Storage.
- **Next.js** and **React** for the application framework.
- **PDF.js** for local page-text extraction.
- **pdf-lib**, **@pdf-lib/fontkit** and **docx** for account-export rendering.
- **Liberation Sans** (SIL Open Font License) for Unicode PDF export.

---

## Known limitations

- Background processing still depends on `after()`. The database job foundation exists, but no worker is deployed.
- SubQ budgets are request-based. The provider does not expose a reliable credit balance, so the app does not pretend to know one.
- Scanned/image-only PDFs are not supported; there is no OCR.
- Two-account isolation has a harness but has not been run against a staging project here.
- Email confirmation/recovery and MFA need Supabase project configuration and were not live-verified here.
- PDF exports embed Liberation Sans, which does not cover CJK or emoji.
- The administrator dashboard needs `ADMIN_USER_IDS` and an MFA-enrolled admin to be fully exercised.
- On phones, the comparison table scrolls horizontally inside its container.
- Recent migrations must be applied before the current code is deployed.

---

## Future improvements

- Deploy a worker for the durable background-job table so long extractions do not depend on `after()`.
- Add per-operation usage limits alongside the global request budgets.
- Add OCR for scanned/image-only PDFs.
- Benchmark consolidating the analysis and research-intelligence extractions to reduce repeated PDF input.
- Extend the staging isolation harness to cover every table and route.
- Add external alerting on top of the structured logs.
- Expand CJK and emoji coverage in PDF exports with an additional open-source font.
- Add more automated UI interaction tests.

---

## License

DocuMindQ is released under the MIT License. See [LICENSE](LICENSE).

The bundled Liberation Sans fonts are used under the SIL Open Font License; see `src/assets/fonts/LICENSE`.
