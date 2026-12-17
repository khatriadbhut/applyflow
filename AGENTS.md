# Job application work

Read `data/application-standing-preferences.md` before application work and preserve the user's current instructions and employer-specific holds.

Default form workflow: save each whole form step to PDF once, map the supported answers, batch-fill, then perform one final check. Reuse the PDF until the step materially changes or validation makes it stale. Follow the current fill-only/manual-submission instruction in the standing preferences.

For each target company, inspect its full current job board and process every relevant eligible fresher/junior full-time role and internship, including six-month internships. Do not stop after one application. Keep a requisition-level checklist, tailor each resume to the actual JD, deduplicate earlier applications and drafts, respect employer limits, and record any genuine eligibility or user-verification blocker. Do not mark a company complete while eligible authorized roles remain unprocessed.

Log application work end to end and by stage, including preparation, capture/mapping, filling, validation, submission, interruptions and blockers. Record actual token usage only when available; label unavailable per-form token counts rather than estimating them as measured. Continue ready forms instead of repeating historical status checks.

For dropdowns, cache observed option labels and exact supported answers by site/form/field, reuse committed selections, and return exceptions only. Prefer native selects. Do not assume labels are literally Yes/No; do not treat a search string as a saved selection. Recover failed fields without restarting the form.

Use the shared batch runner (`scripts/fill-application-step.mjs`, documented in `docs/FORM_SUPPORT.md`) for prepared application steps instead of issuing one browser command per field. Supply the existing approved work tab/window and a verified application pack. Capture PDF and field map once, fill all known optional/required answers, and consume only the exception report. Turn recurring unsupported controls into reusable, fixture-tested engine fixes. Never claim a ready step is a submitted application. Preserve explicit current submission holds and manual verification handoffs. Never retry a still-running job after an observation timeout.
