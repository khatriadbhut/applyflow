# Applyflow

A job-application workspace. The app combines a project library, JD-based resume selection, a drag-and-drop LaTeX builder, an application timeline, and a Chrome form-filling extension.

The main screen is a **desk with one universal intake**. Drop/paste an application link, job text, resume or contacts CSV. Saved background is reused. Links prepare a resume/email directly; CSVs get one compact review before batch preparation. Search and drag source modules onto the desk, move them, and connect or disconnect their arrows. Tracker, replies, the form assistant and the drag/drop resume studio remain available. [Design research](docs/DESIGN_RESEARCH_2026.md) covers 20 GitHub repositories, original critiques of generic AI design and the user's Design Lab; [implementation notes](docs/UI_DESIGN.md) record the actual flow and limits.

## Run locally

Requirements: Node 22.13+, Python 3 (extension packaging), Tectonic and Poppler (PDF compilation).

```sh
npm ci
npm run package:extension
npm run setup:local
npm run db:generate  # only after changing db/schema.ts; the initial migration is included
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_amazing_prodigy.sql
npm run dev:full
```

Apply a migration only once to the local database. Existing databases need only pending migrations. `dev:full` starts the local compiler and application; the application prints its URL. To choose a port, start `npm run compiler` and `npm run dev -- --port 5178` separately.

On macOS, install PDF tools with `brew install tectonic poppler`. On Linux, install Tectonic and your distribution's Poppler utilities. The first Tectonic compilation may download its standard TeX packages. Documents compile locally with untrusted mode enabled; the app never sends resumes to a third-party compilation service by default.

Local development simulates a signed-in user on loopback. Production uses Sites authentication. Never expose the local preview as a public authentication service.

## What works

- **Universal intake:** automatic interpretation of links, job text, PDF/DOCX/text/JSON background and role/contact CSVs. A pasted URL can prepare immediately. Missing page details open a compact review in the same object. Background setup is drop/read → confirm facts; new users supply their own identity.
- **Source desk:** searchable, draggable connectors, custom named import/link sources, movable objects, pointer-drawn arrows and click-to-connect alternatives. Arrangement and link state persist; failures stay with the affected source. A routed wire does not claim account authentication. Company feeds, channel exports, public GitHub metadata and configured mail/bot/Tracxn adapters use the existing backend.
- **CSV mail drafts:** maps roles, companies, recipients, descriptions and URLs; editable preview, selection, per-row failures, real resume snapshots and downloadable draft CSV. Missing job descriptions remain explicitly absent. Preparation does not send a message.
- **Leads:** a ranked inbox with persistent search, eligibility questions, canonical-link deduplication, original messages, source attribution, publication/first-seen dates and already-tracked/dismissed views. Import WhatsApp/Telegram/email posts, CSV, JSON, JSONL or JobSpy exports.
- **Company feeds:** direct Greenhouse, Lever and Ashby discovery with visible source health and conservative closed-listing handling. Tracxn CSV builds a company watchlist; a licensed API adapter is configurable.
- **Application tracker:** list/drag board, custom interview stages, deadlines, follow-ups, original JDs, evidence-bearing timeline events and resume-version downloads. Preparing/exporting/filling does not mark a website submission as Applied.
- **Replies:** Gmail polling, pasted messages and authenticated relays feed a review queue. Ambiguous messages can be linked to the correct role, and status suggestions require review. Sending remains an explicit action in the application's email tab, with the existing delivery-receipt and duplicate-send protections.
- **Evidence-backed tailoring:** the full project/profile library plus attributed contribution documents; unverified documents are excluded. Local lexical retrieval ranks projects and selects relevant source sentences. Optional local-model rewrites show citations and require review. Missing skills remain visible.
- **Resume studio:** drag projects directly onto the page, insert between projects, reorder content/sections, add with touch controls, remove/undo, and recover local layout drafts. Two single-column formats; LaTeX export and verified one-page PDF compilation.
- **PDF verification:** actual page count, selectable text/application email and SHA-256. Compilation tries 10, 9.5 and 9 pt and rejects overflow. Rendered output was visually inspected.
- **Form assistant:** a downloadable Chrome extension paired to a chosen application. The frozen profile, structured education/employment, resume wording and PDF travel together. Exact/contextual answers, input validity and read-back, native controls, exact ARIA dropdowns, open shadow roots and same-origin frames. Existing values stay unchanged; conflicting/unknown questions and inaccessible controls need review. Wrong/stale resume packs are rejected and differing existing uploads are flagged.
- **Private connections:** scoped extension and inbox tokens, server-side account secrets, revocation, credential-free workspace JSON export and optimistic conflict protection for evidence/resume saves.


## Research and verification

[Feature-by-feature research](docs/FEATURE_RESEARCH.md) maps existing products/repos, positive reviews, complaints, implementation decisions and tests. The original 62-source register is preserved in `docs/research/`. [Validation results](docs/VALIDATION.md) distinguish tested behavior from account-dependent integrations.

## Resume matching and factual limits

Tailoring works without an LLM key. Retrieval ranks verified source facts and chooses relevant existing sentences; optional Ollama proposals are separate, reviewable drafts. Citation/number/known-skill validation is a guardrail rather than proof of semantic truth. Generated wording does not become a fact in the library.

JD coverage is checked against the actual selected resume content. It is not a universal ATS score or a hiring probability. Single-column structure, standard headings and selectable text help compatibility, but no score or format guarantees hiring.

Application snapshots retain frozen profile/structured-history values, wording, layout, PDF hash and up to 10 previous versions. Later profile changes do not rewrite them. Concurrent resume/evidence changes return a conflict rather than silently overwriting a newer version.

## Install and connect the form assistant

1. Download the ZIP from **Application autofill**, unzip it, and load the folder in `chrome://extensions` with Developer mode enabled.
2. Compile the application's PDF. Create a pairing token under **Connections → Local setup & extension pairing**.
3. In the extension, connect the loopback workspace URL, select the application, and load its pack. An offline answer-pack import is also available.
4. Preview/fill each form step, review exceptions, and submit on the website. You can then record the site's confirmation as a user-confirmed timeline receipt.

Version 0.3 adds a background worker, delayed-dropdown and React Select handling, dynamic-field passes, field teaching, and a separate [DevTools-enabled package](public/applyflow-extension-devtools.zip) for controls requiring browser input. Fill reports persist after the popup closes. See [coverage, setup, tests and remaining work](docs/FORM_SUPPORT.md).

A redirected host needs explicit confirmation. The extension does not promise every employer configuration, fill inaccessible controls, infer eligibility/consent, bypass verification, or autonomously submit arbitrary sites. `/form-demo` exercises the same filling code without contacting an employer.

## Integration setup

See [connection instructions](docs/CONNECTIONS.md) and `.env.example` for Gmail, Telegram, Tracxn, the inbound relay, extension pairing, optional JobSpy and local-model settings. A configured status means settings exist, not that a live account was verified. Gmail/Telegram/feed syncing is on demand, not a hosted background scheduler. A ChatGPT plugin connection does not automatically give this app account credentials.

Personal WhatsApp groups and followed channels can connect through a local linked device: run `npm run dev:full`, open `/whatsapp`, scan the QR and choose sources. The local bridge checks the most recent 100 messages per selected source from the last seven days every minute. This uses an unofficial WhatsApp Web library and requires Chrome and a running local bridge; it does not run on the hosted Site. Text imports, the Business webhook and authenticated relay ingestion remain available. See [setup and limitations](docs/CONNECTIONS.md#personal-whatsapp-groups-and-channels). Tracxn live data needs the licensed account's API contract. Outlook is not a native connector; a separately configured generic email relay can forward replies.

## Hosted versus local PDF compilation

Cloudflare Workers cannot start a TeX process. The hosted site can export `.tex` and offer browser printing immediately. Verified LaTeX PDF compilation requires a reachable compiler service:

```text
LATEX_COMPILER_URL=https://your-compiler.example/compile
LATEX_COMPILER_TOKEN=<random secret of at least 24 characters>
```

The same token is required on the compiler process. `scripts/latex-server.mjs` binds to loopback by default and supports a health endpoint, token authentication, untrusted Tectonic compilation, bounded child processes and one concurrent operation. It also provides document text extraction and native DNS resolution for local background/job imports. Uploads are limited to 600 KB; scanned PDFs need a text export. If deploying it separately, put it behind HTTPS and retain authentication. Local `setup:local` creates a random token and points the app at `127.0.0.1:4317`; the token is never printed or committed.

## Validation

```sh
npm test
npm run typecheck
npm run build
```

The current surface checks are `scripts/check-desk-ui.mjs` and `scripts/check-intake-api.mjs`. The older two-step/visibility script names forward to the current desk check. Additional checks are `scripts/check-career-api.mjs`, `scripts/check-career-ui.mjs`, `scripts/check-form-accuracy.mjs` and `scripts/check-extension-runtime.mjs` (browser scripts need Playwright/Chrome). `scripts/check-resume-drop.mjs` verifies direct page drops and touch fallback. Set `APPLYFLOW_TEST_URL` to a local preview. Checks remove their own fixture IDs and restore desk configuration; no applications or email are sent. `scripts/check-compiler.mjs` validates a real local compilation and writes a sample under `output/pdf/`.

Personal database files, local secrets, output PDFs, QA screenshots and build output are ignored by Git. Production D1 migrations are applied by the Sites deployment workflow.
