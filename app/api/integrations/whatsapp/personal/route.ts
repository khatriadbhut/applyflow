import { authorize, config, failure, read, readBody, write } from '../../../../../lib/server';
import { digest } from '../../../../../lib/career-server';
import { getIntegration, saveIntegration } from '../../../../../lib/integration-vault';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../../../../../db';
import { records } from '../../../../../db/schema';

export async function POST(request: Request) {
  try {
    const user = await authorize(request);
    const body = await readBody(request);
    const action = String(body.action || 'status');
    if (!['status', 'start', 'chats', 'select', 'sync', 'disconnect', 'addChannel', 'checkSource'].includes(action)) return Response.json({ error: 'Unknown WhatsApp action.' }, { status: 400 });
    const c = config();
    if (!c.WHATSAPP_BRIDGE_TOKEN) return Response.json({ error: 'Run npm run setup:local, then npm run whatsapp on this computer and restart Applyflow.' }, { status: 503 });
    // The personal linked device is local to this workspace, never exposed as a public browser API.
    const origin = new URL(request.url);
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)) return Response.json({ error: 'Open your local Applyflow workspace to connect personal WhatsApp.' }, { status: 503 });
    const owner = await digest(user.userId);
    const data: Record<string, unknown> = { action };
    if (action === 'start') {
      const saved = await getIntegration(user.userId, 'whatsapp-personal');
      let token = saved.relayToken;
      if (!token || !await read(user.userId, 'inboxKey', await digest(token))) {
        token = crypto.randomUUID() + crypto.randomUUID();
        const id = await digest(token);
        await write(user.userId, 'inboxKey', id, { id, createdAt: new Date().toISOString(), purpose: 'whatsapp-personal' });
        await saveIntegration(user.userId, 'whatsapp-personal', { relayToken: token });
      }
      data.relay = { url: new URL('/api/inbox', request.url).href, token };
    }
    if (action === 'select') data.ids = body.ids;
    if (action === 'addChannel') data.url = body.url;
    if (action === 'checkSource') { data.id = body.id; data.open = body.open === true; }
    let response;
    try {
      response = await fetch('http://127.0.0.1:4319/connection', { method: 'POST',
        headers: { Authorization: `Bearer ${c.WHATSAPP_BRIDGE_TOKEN}`, 'Content-Type': 'application/json', 'X-Applyflow-Owner': owner },
        body: JSON.stringify(data), signal: AbortSignal.timeout(['sync','disconnect','checkSource','addChannel'].includes(action) ? 60000 : 30000) });
    } catch { return Response.json({ error: 'WhatsApp bridge is offline. Start npm run whatsapp in your Applyflow folder.' }, { status: 503 }); }
    if (action === 'disconnect' && response.ok) {
      const saved = await getIntegration(user.userId, 'whatsapp-personal');
      if (saved.relayToken) await getDb().delete(records).where(and(eq(records.owner, user.userId), eq(records.kind, 'inboxKey'), eq(records.id, await digest(saved.relayToken))));
    }
    return Response.json(await response.json(), { status: response.status, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return failure(error); }
}
