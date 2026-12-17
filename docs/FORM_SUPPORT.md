# Form support and extension 0.3

The product goal is to handle forms a person can complete in Chrome, including unfamiliar layouts and widgets. Coverage is established with repeatable fixtures and real-site verification; a generic engine does not establish support for every future form.

## Implemented in 0.3

- Semantic labels, explicit saved answers, structured education/employment and confirmed CGPA facts. Similar wording does not override negations or invent eligibility.
- A site-and-path-scoped teaching interface. Mappings refer to facts in the loaded application rather than copying old personal values.
- A widget adapter interface (`ApplyflowRegisterAdapter`) with a React Select adapter. It reads the selected label separately from the editable search query, waits for delayed listboxes, requires a unique supported option and verifies the selection.
- Native selects, standard text inputs, contenteditable fields, explicit checkbox answers, file inputs, open shadow roots and same-origin frames. Hidden resume controls are recognized through their visible upload group; the application-bound PDF hash is checked.
- Up to four passes for newly revealed fields in discovered DOM roots. No automated Next or Submit navigation.
- A service worker binds each fill to one selected tab, application snapshot and document. Work and reports survive closing the popup. Failed timeline reporting is shown separately from form filling.
- A separate DevTools build uses Chrome's Input protocol when an ordinary combobox interaction fails. It permits only clicking and typing into marked form controls during an active fill in the bound main document. It does not expose arbitrary CDP commands or code execution to the website or workspace.
- Later field resets are rejected in the final read-back. Existing answers and uploads remain preserved; mismatched uploads and unknown answers are reported.

## Packages and setup

`public/applyflow-extension.zip` is the ordinary DOM build. `public/applyflow-extension-devtools.zip` includes Chrome's required `debugger` permission. Chrome does not allow this permission to be declared optional, so it is a separate installation choice.

1. Download the chosen ZIP from Applyflow's Application autofill setup and extract it.
2. In `chrome://extensions`, use Developer mode and Load unpacked for the extracted directory. Chrome presents the permissions for that build.
3. Connect to the local workspace with its pairing token, or import an offline application pack.
4. Open the existing signed-in application tab and load its prepared application and PDF. Confirm a redirected form's exact destination when required.
5. In the DevTools build, enable Browser input for difficult controls. Preview and fill. Unknown labels can be mapped under Teach an unfamiliar field.
6. Review each form step and submit on the employer site. Save its actual confirmation in the timeline.

Building these packages does not install them or grant Chrome permissions. In the current local test session, the user separately installed the DevTools build and completed the initial connection/site grant.

## Verified

- `npm test`: facts, scoped mappings, conflict abstention and Greenhouse company/job-token binding, alongside existing application and integration checks.
- `scripts/check-form-accuracy.mjs`: existing realistic form regression, including invalid/rejected values, repeated history, explicit radios, open shadow DOM, same-origin iframe and PDF matching.
- `scripts/check-custom-forms.mjs`: actual DevTools ZIP loaded into isolated Chrome for Testing. Tests a delayed portal dropdown whose query clears after selection, hidden resume upload, conditional city field, late input reset, learned CGPA mapping, preservation/abstention, actual CDP input on a trusted-event-only widget, popup closure, recovered report and wrong-application rejection. Test-only localhost host permission is added only to the temporary test manifest.
- `scripts/check-extension-runtime.mjs`: ordinary unpacked-extension loading, popup execution and local data import/persistence/clearing.

Browser checks need Playwright and a compatible Chromium/Chrome for Testing. `PLAYWRIGHT_MODULE` selects an installed module; `PLAYWRIGHT_BROWSERS_PATH` and `CHROMIUM_TEST_EXECUTABLE` can select isolated test dependencies. Tests use synthetic candidates and local fixtures, not external applications.

## Further coverage work

- Per-frame injection and explicit access for cross-origin embedded forms; these currently need opening directly. New or closed shadow roots, canvas-only controls and non-ARIA widgets need additional discovery and adapters.
- More ATS and widget fixtures, custom radio groups, date pickers, virtualized multi-selects, repeatable history controls and multi-page navigation with checkpoint recovery.
- An authenticated agent-to-extension command bridge. The current worker is driven by the popup; the app's pairing API loads packs and records reports, rather than remotely controlling tabs.
- Human-corrected field mappings synchronized with the workspace, with clear source and conflict handling.
- Site-supported APIs where available, and visual assistance for elements without semantic DOM information.

CAPTCHAs, access restrictions and missing candidate facts remain explicit handoffs. Form filling, submission authorization and a verified submission receipt are separate events. No universal support or automatic submission is claimed.

Primary references: [content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts), [scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting), [debugger](https://developer.chrome.com/docs/extensions/reference/api/debugger), [non-optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions).

## 1 November live-test findings

- Keep a fixed configured local port and use strict binding. Another app had taken the former port; the extension had to reconnect once. Application switches reuse the saved connection.
- Imported posts can contain a closed requisition, a channel promotion, a hiring email, or LinkedIn instructions. Read the live employer page before deciding the application route. Company Name and bullet-prefixed labels now parse correctly, channel promotions are excluded, and Greenhouse embed tokens deduplicate with ordinary job IDs.
- A changed education block and a mismatched displayed attachment were observed during a Stripe trial. Stop on unplanned repeated history and require the selected resume identity at final read-back. The real-extension fixture reproduces and checks both cases. The Stripe new-grad draft is Paused at the user's request and is not submitted.
- Chrome scripting does not reliably surface rejected page promises; return explicit result/error envelopes so deliberate stops retain the actual reason.
- Application emails bind their selected snapshot/hash before sending and retain the existing duplicate-delivery claim. An automatic approval rejection must remain a blocked send, not be retried through another tool.

## Amazon account migration verification

The live Amazon trial reached a legacy-account migration before the job form. The generic engine filled legal-name fields from scoped facts, retrieved and filled two distinct fresh email challenges using the connected Gmail account, and cleared both transient codes after acknowledgment. Sender review includes the observed Amazon IdPrism sender, tied to the exact approved Amazon authentication destination and matching applicant mailbox. Unknown/stale/ambiguous senders or codes abstain. Login pages without a resume control no longer incorrectly demand a resume.

Redirect discovery retains only the same tab/application/snapshot; it does not grant a newly visited host automatic permission to fill. The next actual step was a required new password, which remains a user handoff. None of these login verifications are a job submission receipt.

## Batch runner 0.4 — 14 November 2026

Use one invocation for the current visible application step:

```sh
node scripts/fill-application-step.mjs \
  --tab EXISTING_TAB_ID --window APPROVED_WORK_WINDOW_ID \
  --pack /absolute/path/to/application-pack.json \
  --output output/form-runs
```

This command uses the existing work Chrome bridge (port 4327) and the installed ApplyFlow extension. It never launches Chrome, focuses a window, navigates, clicks Next or submits. It requires extension 0.4 and an exact, approved application target. The window and tab are checked before every phase. Concurrent runs are refused. If observing a job times out, inspect the checkpoint and bridge health before doing anything else; never restart a job just because the response was slow.

Order: bind application/resume → upload and allow parsing to settle → save the field/answer map and whole-step PDF → batch-fill and discover conditional fields → one targeted repair sweep → final verification. Routine text fields no longer incur a separate 80 ms delay each. Country controls precede state/region and postal/city controls. New conditional controls are processed in the same invocation. The engine is shared with the extension, not a separate hand-written selector script per employer.

Custom controls support listbox options, grid cells, tree/menu choices, React Select committed labels, native multiple selects, and ARIA radios. Option searches have bounded deadlines and at most two input methods; an observed populated menu without the requested answer stops immediately after its bounded lookup. A search query is never accepted merely because it was typed. Existing answer conflicts are reported, not silently overwritten. Optional fields with known answers are filled and verified too. Correct locked values are preserved. A late-cleared supported value gets one repair; a value that keeps resetting is rejected.

Each run writes a PDF, field-map.json, checkpoint.json, report.json, and a timings.jsonl entry. Files containing applicant facts are private. Matching captures are reused until the form structure/answer plan changes. Reports contain actual stage duration and per-field difficulty; unavailable token usage is explicitly null. Ready means this captured step passed validation, not that the entire application was submitted. Missing facts, verification, cross-origin embedded controls and unsupported widgets remain explicit exceptions.

Validation: `scripts/check-batch-pipeline.mjs` exercises the real extension ZIP and runner against local synthetic forms. The measured pre-change engine took 10,438 ms, filled 43 fields and left the step incomplete. The new runner took 2,989 ms, filled 50 known fields, repaired one late reset, and verified the step. An unchanged repeat took 443 ms without retyping correct answers. These are local fixture measurements, not a claim about employer network latency. Evidence: `output/qa/batch-pipeline-benchmark.json`. Existing custom-form extension regression and 19 focused unit tests also passed.


## 20 November portal findings

- Radio recovery now uses the shared pointer/mouse sequence and the existing tab-bound browser-input fallback. `scripts/check-radio-forms.mjs` covers scan abstention, native and mousedown-driven radios, preserved answers, unknown self-ratings and a trusted-only fallback. It accepts the existing PLAYWRIGHT_MODULE and CHROMIUM_TEST_EXECUTABLE environment overrides.
- Check actual control availability before retrying: the Vahan Google Form rendered its radios with disabled RDPZE styling and computed pointer-events:none, and neither ordinary nor existing browser input committed selections. Treat this as a manual-control handoff; do not remove disabled state or claim those choices were filled.
- Google Forms same-origin file picker clears/replaces its file input after accepting a PDF. The exact filename displayed in the form verified the uploaded Vahan CV, despite the stale FileList report. Capture the changed picker step once, preserve the verified attachment, and avoid reuploading it.
- Page-world promises in a minimized tab can be heavily timer-throttled. Prefer the extension-owned shared batch job and do not retry a still-running job.
