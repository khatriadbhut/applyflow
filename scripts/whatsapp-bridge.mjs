import { existsSync } from 'node:fs';
import path from 'node:path';
import wweb from 'whatsapp-web.js';
import QRCode from 'qrcode';
import { bridgeServer, createWhatsAppBridge } from '../lib/whatsapp-bridge.mjs';
import { readableWhatsAppClient } from '../lib/whatsapp-client.mjs';

const directory = path.resolve('output/whatsapp');
const chrome = process.env.WHATSAPP_CHROME_PATH || (existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined);
const bridge = await createWhatsAppBridge({
  directory,
  clientFactory: () => readableWhatsAppClient(new wweb.Client({
    authStrategy: new wweb.LocalAuth({ clientId: 'applyflow', dataPath: path.join(directory, 'session') }),
    puppeteer: { headless: true, pipe: true, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false, ...(chrome ? { executablePath: chrome } : {}) },
    webVersionCache: { type: 'local', path: path.join(directory, 'web-cache') },
    deviceName: 'Applyflow job imports', browserName: 'Chrome',
  })),
  qrImage: value => QRCode.toDataURL(value, { width: 280, margin: 2 }),
  deliver: async (relay, payload) => {
    const response = await fetch(relay.url, { method: 'POST', redirect: 'error',
      headers: { Authorization: `Bearer ${relay.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('Workspace rejected the import.');
    return response.json();
  },
});
const server = bridgeServer(bridge, process.env.WHATSAPP_BRIDGE_TOKEN);
server.listen(4319, '127.0.0.1', () => {
  console.log('WhatsApp bridge ready on 127.0.0.1:4319. Pair and choose sources in Applyflow → WhatsApp.');
  Promise.resolve(bridge.resume()).catch(() => console.error('Could not restore WhatsApp. Reconnect from Applyflow.'));
});
let closing = false;
async function close() { if (closing) return; closing = true; server.close(); await bridge.close(); }
process.on('SIGINT', close);
process.on('SIGTERM', close);
process.on('SIGHUP', close);
