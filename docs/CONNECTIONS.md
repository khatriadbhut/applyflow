# Local connection setup

Drop a connector onto the desk and finish its short setup there. Account tokens are encrypted per user; webhook and extension tokens are stored as hashes and shown once. The local Chrome extension connects to this workspace.

## Company job feeds

Connect a company name, provider and board slug. Supported URLs correspond to:

- Greenhouse: `boards.greenhouse.io/BOARD` / `job-boards.greenhouse.io/BOARD`.
- Lever: `jobs.lever.co/BOARD`.
- Ashby: `jobs.ashbyhq.com/BOARD`.
- RSS or Atom: any public HTTPS feed containing role links.
- JSON Feed: any public HTTPS JSON Feed endpoint.

**Sync** fetches published roles. RSS/Atom and JSON Feed make it possible to follow public job feeds from other boards and communities without a provider-specific connector. Feed requests reject private hosts and redirects, send no account credentials, and are size limited. A provider error is shown on the feed and never interpreted as a closed listing. Complete successful lists can mark missing jobs closed; imported applications and their snapshots remain intact. Feeds are synced on demand, not on a hosted schedule.

## Chrome form assistant

Download/unzip `/applyflow-extension.zip`, then use Chrome's **Load unpacked**. Compile the selected application's PDF first. Create a pairing token, connect the local workspace URL in the extension, select the application, and load its pack. Its profile snapshot, exact custom answers, structured history, resume text and PDF travel together. A stale pack is rejected on the next fill; reload it after changing the resume.

If an employer redirects to another host, inspect the displayed company/role and explicitly approve that form URL. Approval is limited to that path and its steps, with job-ID query values retained. Preview matches before filling. Existing answers remain intact; an existing PDF with another hash is flagged. Actual website submission stays on the website. Afterward the extension can record the confirmation text you provide as a **user-confirmed receipt**.

Offline JSON packs also work. Version 2 packs carry their own application PDF; the independent file picker only applies to unbound version 1 packs.

## Personal WhatsApp groups and channels

Use the local Applyflow workspace. Run `npm run setup:local`, then `npm run dev:full` to start the app, compiler and WhatsApp bridge. If the app is already running, start the bridge separately with `npm run whatsapp` and restart the app once after initial setup. Chrome on macOS is detected automatically; elsewhere set `WHATSAPP_CHROME_PATH` to your Chrome executable (or install the Puppeteer browser separately).

Open `/whatsapp`, or add the WhatsApp connector to the desk. Choose **Connect personal WhatsApp**, then scan the QR from WhatsApp on your phone under **Linked devices → Link a device**. Select and save up to 30 groups or followed channels. No sources are selected automatically. **Sync now** imports immediately; the bridge also checks once per minute while it runs, including when the app tab is closed. Each check reads up to the latest 100 messages per selected source from the last seven days; this is not a complete historical archive. Channel discovery queries WhatsApp's account-level channel metadata list rather than relying on cached preview chats. When that API is unavailable, the connector explicitly reports a partial cached list. When a channel is missing, expand **Missing a channel? Add its link** and paste its `https://whatsapp.com/channel/…` share link. The lookup does not subscribe or select it automatically; select and save it after it appears.

The connection panel separates pairing/device sync, group discovery, channel discovery and job imports. It shows provider-reported device-sync percentages when available, independent source counts, a last-activity age, and selected-source/message counts during imports. **Followed channels: N retrieved** appears only after a valid account query; otherwise the count is labeled as channels available in Applyflow and explicitly partial. Individually added channels merge with this list. Device sync reaching 100% does not certify that channel discovery completed. A source discovery call times out after 20 seconds and retries empty/failed discovery after 15 seconds; one failed list does not hide the other. **No job posts are being imported yet** means no sources have been selected, regardless of whether WhatsApp is linked. A loading stage with no new activity for 45 seconds displays a stalled-loading notice. Refreshing sources and starting imports return immediately, with progress updated by polling every two seconds. Link lookup shows metadata resolution separately from checking posts; a timeout is reported as a timeout, not as a confirmed access restriction.

Messages with URLs feed the existing lead importer. The original text, group/channel name, message ID and message timestamp are retained. Repeated job URLs merge with existing leads; a message timestamp does not replace a job's original publication date. Failed deliveries retry. Imports prepare no applications and send no WhatsApp messages. **Pause all imports** saves an empty source selection. **Disconnect WhatsApp** logs out the ready linked device and revokes its dedicated inbox key.

This uses [whatsapp-web.js](https://github.com/wwebjs/whatsapp-web.js), an unofficial WhatsApp Web client. WhatsApp changes can require re-pairing or break imports; unofficial clients can cause account restrictions. Session data and the source selection stay in the ignored `output/whatsapp/` directory. Keep that directory private. The bridge binds only to `127.0.0.1:4319`, requires a server-only token, rejects browser-origin requests, and binds the session to one workspace. Personal WhatsApp pairing is local only; the hosted Site cannot reach your computer's loopback service.

## WhatsApp Business and generic inbox relays

Drag WhatsApp onto the desk. Applyflow creates a callback URL and verify token. In your Meta app, add WhatsApp, register the callback under Webhooks, subscribe to `messages`, then paste the Meta App Secret into Applyflow. The endpoint validates Meta's `X-Hub-Signature-256` and imports job links from new messages sent to your connected WhatsApp Business number. Meta requires a publicly reachable HTTPS URL; a local `127.0.0.1` preview cannot receive callbacks. [Meta's WhatsApp developer hub](https://whatsappbusiness.com/developers/developer-hub/) links the current Cloud API and webhook setup.

This is a business-number inbox, not a way to read your personal WhatsApp groups or Channels. Meta's Groups API is limited to eligible business-created groups; it does not attach to arbitrary existing groups. Forward or paste posts from personal chats and Channels using **Import a forwarded post** in the same connector. For relay-based imports from elsewhere, create a one-time inbox token under **Connections → Extension & relay** and POST to `/api/inbox`:

```http
Authorization: Bearer YOUR_INBOX_TOKEN
Content-Type: application/json
```

```json
{"source":"WhatsApp","text":"Company: Example\nRole: Engineer\nhttps://example.com/careers/engineer"}
```

Forwarded WhatsApp Cloud message envelopes and Telegram message/channel-post envelopes are also understood at this relay endpoint. It cannot send messages through WhatsApp.

A generic email/chat reply can go to the same review queue:

```json
{"source":"Email relay","kind":"reply","message":{"id":"provider-message-id","from":"recruiter@example.com","subject":"Interview","body":"Could you schedule a call?"}}
```

The endpoint authenticates its token, deduplicates imports and never automatically applies status suggestions. Do not expose the local preview publicly: its simulated local sign-in is a development facility.

## Telegram

Drag Telegram onto the desk and enter its bot token and permitted chat IDs in the connector panel. The token is encrypted per signed-in account. Add the bot where Telegram permits it; bot privacy/membership rules determine which messages are visible. Use **Sync messages**. Polling cannot run simultaneously with an active Telegram webhook for the same bot. The app does not delete someone else's webhook or relax the allowlist.

## Gmail

Drag Gmail onto the desk. First use the linked Google Cloud pages to enable Gmail API, configure the OAuth consent screen, and create a Web application client. Add the exact callback URI shown by Applyflow, paste the client ID and secret once, then choose **Continue to Google** and approve access. Applyflow stores the refresh token encrypted per signed-in account. The app requests `gmail.readonly` to review replies and `gmail.send` to send application emails. Google requires Gmail API to be enabled for the Cloud project; apps in testing may need your account added as a test user. External apps in Testing can issue seven-day refresh tokens for Gmail scopes, so keep it in Testing for a short experiment or publish the consent configuration for lasting access. [Google's Gmail quickstart](https://developers.google.com/workspace/gmail/api/quickstart/js), [OAuth web-server guide](https://developers.google.com/identity/protocols/oauth2/web-server), and [OAuth token policy](https://developers.google.com/identity/protocols/oauth2) describe these steps.

For a local workspace, the callback stays on that exact loopback origin even if `APPLYFLOW_PUBLIC_URL` points to a hosted workspace. For a requested account, `/api/integrations/google/start?email=you@example.com` adds an account hint and binds that address to the one-use state; the callback refuses tokens for a different Gmail profile. Setup and connection are distinct: `gmailSetup` means client credentials exist; `gmail` requires an offline refresh token. Completed or closed applications have their obsolete questions cancelled before further continuation.


Use **Applications → Replies & next steps → Sync Gmail**. It reads a page of up to 30 recent application-related incoming messages; if more remain, sync again. Suggestions retain the original message and require application/status review. Plain-text and HTML messages are supported. This is manual polling, not push/background monitoring. Email sending remains the explicit action in an application's email tab.

## Tracxn

CSV company exports work immediately. For live access, drag Tracxn onto the desk and enter the HTTPS endpoint and API token supplied with your licensed account. The token is encrypted per signed-in account. The experimental adapter accepts array/`companies`/`data` company datasets and a Bearer token; if your contract requires another auth/header or response format, adapt `syncTracxn` to that documented contract. No universal API endpoint or automatic MCP access is assumed.

Local credential encryption is initialized by `npm run setup:local`; it stores a random key in ignored `.dev.vars`. Keep that file private and backed up if you need to retain local connector settings. Hosted deployments must provide `INTEGRATION_ENCRYPTION_KEY` as a server secret. Losing or rotating the key makes saved connector credentials unreadable; users can reconnect them from the desk.

## Optional JobSpy import

```sh
uv run --with python-jobspy python scripts/jobspy-import.py \
  --site naukri --query "software engineer intern" --location Bengaluru \
  --limit 20 --output tmp/jobspy-jobs.json
```

Import that file under **Leads → Import posts**, choosing JobSpy as the source. Standard JobSpy CSV and JSONL exports are also accepted. Upstream blocking or empty results are errors/empty imports, not evidence that tracked jobs closed. No board accounts, application submissions, or proxies are configured by the adapter.

## Optional local model

Set `OLLAMA_URL=http://127.0.0.1:11434` and `OLLAMA_MODEL` after starting your own local model. Source selection works without it. Model drafts show citations and require review; invalid or unavailable generation falls back to source selection. Citation/number/skill checks are guardrails, not a proof that every proposed sentence is entailed by its source.
