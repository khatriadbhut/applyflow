# Validation of the local experiment

Date: 23 October 2026. No deployment, source upload, employer submission, or live email send was performed.

## Passed

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed. |
| `npm test` | 39 tests passed, 0 failed. Includes evidence attribution, unsupported claims, actual-content keyword coverage, canonical dedup, source dates/closure, preference uncertainty, message ambiguity, exact/scoped answers, repeated history, specific redirect targets, public-address policy and factual intake/merge behavior. |
| `node scripts/check-career-api.mjs` | Passed nine workflow groups: authentication/origin, cross-channel provenance, evidence revisions, real tailoring/PDF, paired file identity and stale reports, ambiguous reply review/replay, authenticated relay, custom rounds/frozen history/stale edits, and credential-free export. Fixtures were removed. |
| `scripts/check-form-accuracy.mjs` | Passed in isolated Chrome. Twelve verified fills on the fixture; preserved manual answers and selected radios; distinct negated eligibility; exact custom dropdown; two education entries and employment; unknown/ambiguous fields left for review; controlled-input and invalid-phone rejection; open shadow root, same-origin iframe, PDF hash, wrong target/tampered PDF rejection, and differing existing-upload warning. |
| `scripts/check-career-ui.mjs` | Passed six UI groups: lead dialogs, Escape behavior, source-backed tailoring review, reply UI, connections and mobile width. No page errors. |
| `scripts/check-resume-drop.mjs` | Passed nine groups: actual page drop, insertion, movement, dedup, remove/undo, section reorder, reviewed JD match, touch fallback and mobile overflow. |
| `scripts/check-extension-runtime.mjs` | Real unpacked Manifest V3 extension loaded in a temporary Chromium profile. Popup executed, pack import persisted through Chrome storage, correct company/role displayed, clear action removed stored data; no page errors. |
| PDF production | Real Tectonic compilation returned exactly one A4 page at 10 pt, selectable text, retained application email, and a matching SHA-256. The PDF was rendered with Poppler and visually inspected for clipping/overlap and readable hierarchy. |
| `npm run build` | Passed all client, server, RSC and SSR phases, including `/api/intake` and the link-first UI. Prebuild packages the current extension to avoid stale ZIP assets. |
| `scripts/check-intake-api.mjs` | Passed authenticated imports/address rejection, text proposals, real PDF and DOCX extraction, mismatched-file rejection, live public GitHub repository import and live Ashby job-link import. No background was saved. |
| `scripts/check-two-step-ui.mjs` | Passed the two-input workflow, pointer tilt/keyboard flip, source/lead/tracker navigation with input retention, review-before-save cancellation, mobile width, reduced motion, real one-page PDF/email/Prepared persistence, and passing the selected application to advanced tools. No browser errors. |

Browser scripts require Playwright/Chrome. `PLAYWRIGHT_MODULE` can point to an installed Playwright module. For the actual-extension runtime check, `CHROMIUM_TEST_EXECUTABLE` can select a Chromium build supporting unpacked extensions. The Codex in-app browser could not initialize because its runtime reported `missing field sandboxPolicy`; isolated Chrome/Chromium was used instead.

## Live public feed reads

These checks used unauthenticated GET requests and did not store or apply to jobs:

- Greenhouse, Cloudflare: HTTP 200; 446 published records normalized with description and board attribution.
- Lever, Wealthfront: HTTP 200; 23 records normalized with description and board attribution.
- Ashby, Linear: HTTP 200; 34 records normalized with description and board attribution.
- A Postman Greenhouse slug returned HTTP 404. It was not interpreted as an empty successful board or used to close any job. Board slugs and providers can change.

Counts are observations at test time, not promises of present availability or suitable roles for the candidate.

## Configuration-dependent / not live tested

Gmail, a Telegram bot/chat, licensed Tracxn data, a WhatsApp relay and a local Ollama model need the user's account/service configuration. Their adapters and explicit failure paths exist, but no credentialed end-to-end delivery or inference result is claimed here. The optional JobSpy helper's CLI and import formats were checked; live board scraping through that optional dependency was not run.

Native Meta webhook registration, arbitrary personal WhatsApp-channel access, an Outlook OAuth connector, background scheduling, universal employer-portal compatibility, autonomous arbitrary form submission, and a universal ATS pass score are not implemented or claimed.

Read-back, classification and eligibility are bounded heuristics. The form tests are meaningful regression scenarios, not a measurement of every site's accuracy. Native validation or later server-side validation can still require correction. Large datasets will benefit from paginated inbox queries and separate snapshot storage; the current JSON-record architecture is intended for the personal experiment.

Personal data, tokens, database state, generated PDFs, screenshots and build output remain ignored local artifacts. Research evidence committed under `docs/research/` contains public-source research, not account credentials.

## Link-first redesign

The earlier three-action Applications landing was replaced by an application URL input, a background step and an interactive card. A saved profile is reused automatically. The tracker and advanced tools open on demand; root and `#apply` show the main flow. `scripts/check-ui-visibility.mjs` now points to the current `check-two-step-ui.mjs` test. Desktop, mobile and prepared-result screenshots were visually inspected, as was the rendered one-page PDF. The preview is on port 5178. [Design references](UI_DESIGN.md) document the user's Design Lab and GitHub sources.

The preview runtime could not reach external DNS-over-HTTPS resolvers. Local imports therefore use the authenticated document service's native DNS resolver, retaining public-address validation and redirect checks. No TLS validation was disabled. URL imports remain bounded page/API readers, not a universal browser for login-only application portals.
