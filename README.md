<div align="center">

# applyflow

**One desk for a job search: drop in a link, get a resume that fits the role, an email, and a form that fills itself.**

Every line on the resume comes from facts you have already confirmed. A local model can suggest rewrites, but each one shows its source and nothing is sent or submitted without you.

[![Node](https://img.shields.io/badge/node-%E2%89%A522.13-brightgreen.svg)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-React-3178c6.svg)](package.json)
[![Runtime](https://img.shields.io/badge/runs%20on-Cloudflare%20Workers%20%2B%20D1-f38020.svg)](#how-it-works)
[![LLM](https://img.shields.io/badge/LLM-optional%2C%20local%20(Ollama)-8957e5.svg)](#tailoring-without-making-things-up)
[![Tests](https://img.shields.io/badge/tests-node%20--test-lightgrey.svg)](#tests)

[The desk](#the-desk) · [Tailoring](#tailoring-without-making-things-up) · [Form assistant](#form-assistant) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Rules](#rules-and-decisions)

</div>

<br>

<p align="center">
  <img src="docs/images/desk.png" alt="The Applyflow desk: a Background card holding the candidate's profile and projects, wired into one Input card that accepts a link, job text, resume or CSV, with Connectors, files and mail in a dock below" width="100%">
</p>

<p align="center">
  <sub>The desk. Your background is added once; everything else goes into the one input. Screens in this README use a made-up sample profile.</sub>
</p>

---

## The desk

Paste a job link, a job description, your old resume or a CSV of roles and contacts. Applyflow works out what it is and does the next sensible thing: a link prepares an application, a resume fills your background, a CSV becomes a batch to review. Sources such as company job boards, mail and chat exports sit on the desk as cards you can move and wire together.

<table>
<tr>
  <td width="60%"><img src="docs/images/tailored-application.png" alt="A prepared application: tailored resume saved with three selected projects, matched skills, and an editable email draft"></td>
  <td valign="top">
    <strong>One click from job to application</strong><br><br>
    <strong>Prepare application</strong> ranks your projects against the job description, picks the ones that fit, builds the resume and drafts a short email that names a relevant project.<br><br>
    Skills the job asks for that you have are shown; skills you don't have stay listed as missing instead of being added. Every prepared resume is frozen as a version, so later profile edits never rewrite what you already sent.
  </td>
</tr>
<tr>
  <td width="60%"><img src="docs/images/resume-studio.png" alt="Resume studio: projects list on the left, a live one-page resume on the right"></td>
  <td valign="top">
    <strong>Resume studio</strong><br><br>
    Drag projects onto the page, reorder sections, click any text to edit, undo anything. <strong>Tailor to JD</strong> re-ranks for a role; <strong>Layout</strong> switches between two single-column formats.<br><br>
    Export compiles real LaTeX and checks the PDF: the actual page count, selectable text and a SHA-256 of the file. It tries 10, 9.5 and 9 pt and refuses a second page rather than squeezing margins.
  </td>
</tr>
<tr>
  <td width="60%"><img src="docs/images/tracker.png" alt="Application tracker listing six sample roles with statuses Applied, Interviewing, Prepared, Saved, Assessment and Rejected"></td>
  <td valign="top">
    <strong>Tracker and replies</strong><br><br>
    A list or board of every role, from <em>Saved</em> through <em>Applied</em>, <em>Interviewing</em> and <em>Offer</em>, with deadlines, follow-ups, the original job description and a timeline of what happened.<br><br>
    Replies come in from Gmail or a pasted email and wait for review before they change a status. Preparing or filling a form never marks anything as applied; only a real confirmation does.
  </td>
</tr>
</table>

### Finding roles

- **Company job boards:** follows Greenhouse, Lever and Ashby boards directly, shows each feed's health and handles closed listings carefully.
- **Leads inbox:** imports job posts from WhatsApp, Telegram, email, CSV, JSON or JobSpy exports, removes duplicate links (tracking parameters stripped) and keeps the original message.
- **Watchlists:** a CSV of companies becomes a watchlist; a licensed Tracxn API can be plugged in.

---

## Tailoring without making things up

Applyflow is retrieval first, generation second.

1. **Retrieve.** A local lexical ranker scores every confirmed project and sentence in your library against the job description. This works with no API key and no model.
2. **Generate (optional).** If you point it at a local model (Ollama), it proposes rewrites of the retrieved sentences. Each proposal carries citations back to its source facts and lands as a draft you approve.
3. **Check.** Numbers, skills and citations in a rewrite are validated against the sources; anything that doesn't match is flagged. Generated wording never becomes a fact in your library.

Coverage of the job description is measured on the resume you actually chose. It is not an "ATS score" and makes no hiring promise.

---

## Form assistant

<table>
<tr>
  <td width="60%"><img src="docs/images/form-assistant.png" alt="Practice application form filled by the assistant: name, email, phone, LinkedIn, GitHub, university and notice period filled; 'Why this company?' and the accuracy checkbox left for review"></td>
  <td valign="top">
    <strong>A Chrome extension that fills, and stops there</strong><br><br>
    Pair it with one prepared application and it fills the employer's form from that application's frozen profile, answers and PDF.<br><br>
    It handles native selects, React Select and Workday-style dropdowns, open shadow roots and same-origin frames, then reads every value back. Fields you already filled are kept. Anything it can't answer for sure, like <em>Why this company?</em> or a declaration checkbox, is left for you.<br><br>
    It never submits. Try it without an employer on <code>/form-demo</code>.
  </td>
</tr>
</table>

Install: open **Application autofill**, download the extension, load it unpacked in `chrome://extensions`, create a pairing token under **Connections**, and pick the application in the popup. Details and coverage: [docs/FORM_SUPPORT.md](docs/FORM_SUPPORT.md).

---

## Quick start

**Node.js 22.13 or newer**, Python 3, and Tectonic + Poppler for PDFs (`brew install tectonic poppler` on macOS).

```sh
npm ci
npm run package:extension
npm run setup:local
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local \
  --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_amazing_prodigy.sql
npm run dev:full
```

`dev:full` starts the LaTeX compiler and the app and prints its URL. Local development signs you in as a mock user on loopback; never expose it publicly. The migration only needs to run once.

The repo ships with a **sample profile** (`lib/master-profile.ts`) and **sample project catalogue** (`data/project-catalog.json`). Replace them, or drop your own resume onto the desk, to make it yours.

Optional settings (Gmail, Telegram, Tracxn, WhatsApp bridge, Ollama) are in [`.env.example`](.env.example) and [docs/CONNECTIONS.md](docs/CONNECTIONS.md).

---

## How it works

| Part | What it is |
| --- | --- |
| App | React (vinext / Next-style routes) on **Cloudflare Workers**, data in **D1** through Drizzle |
| Tailoring | `lib/domain.mjs` ranking and selection; optional Ollama drafts with citation, number and skill checks |
| Resumes | `lib/resume.mjs` builds LaTeX; `scripts/latex-server.mjs` compiles it with Tectonic in untrusted mode, on loopback, behind a token, one job at a time |
| Extension | Manifest V3 in `extension/`: adapters for custom controls, read-back after every fill, no auto-submit |
| Inbox | Gmail polling, pasted mail and an authenticated relay feed a review queue |
| Secrets | Account keys stay on the server; extension and inbox tokens are scoped and revocable; workspace export contains no credentials |

Workers can't run TeX, so a hosted deployment exports `.tex` and uses a separately hosted compiler (`LATEX_COMPILER_URL` + `LATEX_COMPILER_TOKEN`) for verified PDFs. Resumes are never sent to a third-party compile service.

### Tests

```sh
npm test          # node --test, no network
npm run typecheck
npm run build
```

Browser checks (`scripts/check-*.mjs`, `scripts/e2e-browser.mjs`) need Playwright and a running preview (`APPLYFLOW_TEST_URL`). They clean up their own fixtures and never send mail or submit forms. What is tested versus what depends on a live account is listed in [docs/VALIDATION.md](docs/VALIDATION.md).

---

## Rules and decisions

Applyflow was built by directing coding agents, and the rules they followed are part of the project:

- [`RULES.md`](RULES.md): the decision record, covering requirements, the application lifecycle, form-filling algorithms and every later change with its reason.
- [`data/application-standing-preferences.md`](data/application-standing-preferences.md): standing instructions for running applications (fill but don't submit, fresher roles only, how emails are written, and so on).
- [`AGENTS.md`](AGENTS.md): the short brief every agent reads first.

Personal details in these files are replaced with placeholders such as `<university>` and `<email>`.

Research behind the design: [feature research](docs/FEATURE_RESEARCH.md), [design research](docs/DESIGN_RESEARCH_2026.md), [UI notes](docs/UI_DESIGN.md).

## Status

A working personal tool, being shaped into a general app. Gmail, Telegram, WhatsApp and Tracxn need your own accounts; "configured" means settings exist, not that a live account was verified.
