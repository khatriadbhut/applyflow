import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';

export const isImportSource = id => typeof id === 'string' && /^\d+(?:-\d+)?@(g\.us|newsletter)$/.test(id);
export function sourceInfo(chat) {
  const id = chat.id?._serialized || chat.id?.$1;
  if (!isImportSource(id)) return null;
  return { id, name: String(chat.name || id).slice(0, 200), kind: id.endsWith('@newsletter') ? 'channel' : 'group' };
}

// This controller never calls sending, marking-read, joining, or subscription APIs.
export async function createWhatsAppBridge({ directory, clientFactory, qrImage, deliver, now = Date.now, timeoutMs = 20000 }) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, 'imports.json');
  let saved = { owner: '', selected: [], delivered: [], relay: null, channels: [] };
  try { saved = { ...saved, ...JSON.parse(await readFile(file, 'utf8')) }; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  let client, state = 'disconnected', qr = '', error = '', chats = [], syncing = null, starting = null;
  let lastSync = null, sourceErrors = [], imported = 0, closed = false;
  const hydratedChannels = new Set();
  let discovering = null, retryAt = 0;
  let activity = { label: 'Waiting to connect', at: new Date(now()).toISOString(), percent: null };
  let deviceSync = { percent: null, at: null };
  let channelListing = { complete: false, method: 'linked-device-cache', available: 0, addedByLink: saved.channels.length };
  let channelLookup = { state: 'idle', stage: '', label: '', startedAt: null, completedAt: null };
  let discovery = { groups: { state: 'idle', count: 0, error: '' }, channels: { state: 'idle', count: 0, error: '' }, startedAt: null, completedAt: null };
  let syncProgress = { total: 0, completed: 0, checked: 0, current: '', startedAt: null };
  function update(label, percent = null) { activity = { label, at: new Date(now()).toISOString(), percent }; }
  async function bounded(operation, label) {
    let timer;
    try { return await Promise.race([Promise.resolve().then(operation), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} timed out.`)), timeoutMs); })]); }
    finally { clearTimeout(timer); }
  }
  const seen = new Set(saved.delivered);
  let saving = Promise.resolve();
  function persist() {
    const contents = JSON.stringify({ ...saved, delivered: [...seen].slice(-20000) });
    saving = saving.then(async () => {
      await writeFile(file + '.tmp', contents, { mode: 0o600 });
      await rename(file + '.tmp', file);
    });
    return saving;
  }
  function ownerCheck(owner) {
    if (!/^[a-f0-9]{64}$/.test(owner)) throw Object.assign(new Error('Invalid workspace.'), { status: 400 });
    if (saved.owner && owner !== saved.owner) throw Object.assign(new Error('This WhatsApp session belongs to another workspace.'), { status: 403 });
  }
  function status(owner) {
    ownerCheck(owner);
    return { state, qr, error, chats, selected: saved.selected, lastSync, sourceErrors, imported, syncing: !!syncing, discovering: !!discovering, discovery, activity, deviceSync, channelListing, channelLookup, syncProgress, nextDiscoveryAt: retryAt ? new Date(retryAt).toISOString() : null };
  }
  async function refreshChats() {
    if (discovering) return discovering;
    if (state !== 'ready' || closed) return;
    error = ''; retryAt = 0;
    discovery = { groups: { ...discovery.groups, state: 'loading', error: '' }, channels: { ...discovery.channels, state: 'loading', error: '' }, startedAt: new Date(now()).toISOString(), completedAt: null };
    update('Loading groups and channels');
    discovering = Promise.allSettled(['groups', 'channels'].map(async kind => {
      try {
        const values = await bounded(() => kind === 'groups' ? client.getChats() : client.getChannels(), kind);
        const found = [...new Map([...values.map(sourceInfo).filter(c => c && c.kind === (kind === 'groups' ? 'group' : 'channel')), ...(kind === 'channels' ? saved.channels : [])].map(c => [c.id, c])).values()];
        if (closed || state !== 'ready') return;
        const others = chats.filter(c => c.kind !== (kind === 'groups' ? 'group' : 'channel'));
        chats = [...new Map([...others, ...found].map(c => [c.id, c])).values()].sort((a, b) => a.name.localeCompare(b.name));
        discovery[kind] = { state: found.length ? 'ready' : 'empty', count: found.length, error: '' };
        if (kind === 'channels') channelListing = { complete: client.channelListingInfo?.complete === true, method: client.channelListingInfo?.method || 'linked-device-cache', accountCount: client.channelListingInfo?.accountCount ?? null, available: found.length, addedByLink: saved.channels.length };
        update(`${found.length} ${kind} found`);
      } catch (cause) {
        console.warn(`WhatsApp ${kind} discovery: ${cause.name}: ${String(cause.message).slice(0, 300)}`);
        discovery[kind] = { ...discovery[kind], state: 'error', error: `Could not load ${kind}. Retrying automatically.` };
        if (kind === 'channels') channelListing = { ...channelListing, complete: false, method: 'last-successful-list' };
        update(`${kind === 'groups' ? 'Group' : 'Channel'} loading failed; retry scheduled`);
      }
    })).then(() => {
      discovery.completedAt = new Date(now()).toISOString();
      const failed = ['groups', 'channels'].some(kind => discovery[kind].state === 'error' || discovery[kind].state === 'empty' && (kind === 'groups' || !channelListing.complete));
      if (failed) retryAt = now() + 15000;
      update(failed ? 'Source refresh finished; some sources are unavailable' : channelListing.complete ? 'Followed channels and groups loaded; choose sources to import' : 'Available sources refreshed; full followed-channel list is not loaded');
    }).finally(() => { discovering = null; });
    return discovering;
  }
  async function sync() {
    if (syncing) return syncing;
    if (state !== 'ready' || !saved.relay || !saved.selected.length || closed) return;
    syncing = (async () => {
      sourceErrors = [];
      syncProgress = { total: saved.selected.length, completed: 0, checked: 0, current: '', startedAt: new Date(now()).toISOString() };
      for (const id of [...saved.selected]) {
        if (closed || !saved.selected.includes(id) || state !== 'ready') break;
        let stage = 'Source lookup';
        try {
          syncProgress.current = chats.find(c => c.id === id)?.name || id;
          update(`Checking ${syncProgress.current}`);
          const chat = await bounded(() => client.getChatById(id), 'Source lookup');
          const source = sourceInfo(chat || {});
          if (!source) throw new Error('Source is no longer available.');
          if (source.kind === 'channel' && !hydratedChannels.has(id)) {
            stage = 'Channel history load';
            // Linked-device reconnects can expose only one cached channel post
            // until its history is opened in the background browser.
            await bounded(() => client.interface.openChatWindow(id), 'Channel history load');
            await new Promise(resolve => setTimeout(resolve, 1000));
            hydratedChannels.add(id);
          }
          stage = 'Message loading';
          const messages = await bounded(() => chat.fetchMessages({ limit: 100 }), stage);
          for (const message of messages) {
            if (closed || !saved.selected.includes(id) || state !== 'ready') break;
            syncProgress.checked++;
            const messageId = message.id?._serialized || message.id?.$1;
            const text = typeof message.body === 'string' ? message.body.trim() : '';
            const timestamp = Number(message.timestamp) * 1000;
            if (!messageId || seen.has(messageId) || !text || !Number.isFinite(timestamp) || timestamp < now() - 7 * 86400000) continue;
            // Only forward messages containing a URL. The workspace extracts and deduplicates leads.
            if (/https?:\/\/\S+/i.test(text)) {
              const result = await bounded(() => deliver(saved.relay, { source: 'WhatsApp', text: text.slice(0, 60000),
                whatsapp: { id: messageId, chatId: id, chatName: source.name, kind: source.kind, at: new Date(timestamp).toISOString() } }), 'Lead import');
              imported += Number(result.added) || 0;
              update(`Importing posts from ${source.name}`);
            }
            seen.add(messageId);
            while (seen.size > 20000) seen.delete(seen.values().next().value);
            await persist();
          }
        } catch (cause) {
          console.warn(`WhatsApp import ${id}: ${stage}: ${cause?.name || 'Error'}: ${String(cause?.message || cause).slice(0, 300)}`);
          sourceErrors.push({ id, name: chats.find(c => c.id === id)?.name || id, error: `Could not import this source (${stage}). It will retry on the next sync.` });
        }
        syncProgress.completed++;
      }
      lastSync = new Date(now()).toISOString();
      syncProgress.current = '';
      update(sourceErrors.length ? 'Import check finished with errors; retrying next minute' : 'Import check complete');
    })().finally(() => { syncing = null; });
    return syncing;
  }
  async function start(owner, relay) {
    ownerCheck(owner);
    if (closed) throw new Error('Bridge is stopping.');
    if (!relay?.url || !relay?.token || relay.token.length < 40) throw Object.assign(new Error('Workspace relay is required.'), { status: 400 });
    const target = new URL(relay.url);
    if (target.pathname !== '/api/inbox' || target.username || target.password || target.search || target.hash ||
      !(target.protocol === 'https:' || target.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname))) {
      throw Object.assign(new Error('Use the workspace HTTPS inbox or a local inbox.'), { status: 400 });
    }
    saved.owner = owner;
    saved.relay = relay;
    await persist();
    if (starting || ['starting', 'qr', 'authenticating', 'ready'].includes(state)) return status(owner);
    state = 'starting'; error = ''; qr = ''; deviceSync = { percent: null, at: null }; update('Opening WhatsApp');
    starting = (async () => {
      if (client) await client.destroy().catch(() => {});
      client = clientFactory();
      client.on('qr', value => { qrImage(value).then(image => { if (state === 'starting' || state === 'qr') { qr = image; state = 'qr'; } }).catch(() => { error = 'Could not create the pairing QR. Try connecting again.'; state = 'error'; }); });
      client.on('loading_screen', percent => { const value = Number.isFinite(Number(percent)) ? Math.max(0, Math.min(100, Number(percent))) : null; deviceSync = { percent: value, at: new Date(now()).toISOString() }; update('WhatsApp is syncing your linked device', value); });
      client.on('authenticated', () => { qr = ''; state = 'authenticating'; update('Paired; waiting for WhatsApp to finish loading'); });
      client.on('ready', () => { qr = ''; state = 'ready'; error = ''; update('WhatsApp linked; discovering sources'); void refreshChats().then(sync).catch(() => { error = 'Could not list sources. Refresh sources to retry.'; }); });
      client.on('auth_failure', () => { state = 'error'; qr = ''; error = 'WhatsApp pairing failed. Connect again to get a new QR.'; });
      client.on('disconnected', () => { state = 'disconnected'; qr = ''; error = 'WhatsApp disconnected. Connect again to resume imports.'; });
      await client.initialize();
    })().catch(cause => { console.warn(`WhatsApp initialization: ${cause.name}: ${String(cause.message).slice(0, 1200)}`); state = 'error'; qr = ''; error = 'Could not open WhatsApp Web. Check Chrome and your internet connection, then try again.'; })
      .finally(() => { starting = null; });
    return status(owner);
  }
  async function select(owner, ids) {
    ownerCheck(owner);
    if (state !== 'ready') throw Object.assign(new Error('Pair WhatsApp first.'), { status: 409 });
    if (!Array.isArray(ids) || ids.length > 30 || ids.some(id => !isImportSource(id) || !chats.some(c => c.id === id))) {
      throw Object.assign(new Error('Choose up to 30 available groups or channels.'), { status: 400 });
    }
    saved.selected = [...new Set(ids)];
    await persist();
    void sync().catch(() => { error = 'Could not save the import progress. Try syncing again.'; });
    return status(owner);
  }
  async function addChannel(owner, url) {
    ownerCheck(owner);
    if (state !== 'ready') throw Object.assign(new Error('Pair WhatsApp first.'), { status: 409 });
    let code;
    try {
      const link = new URL(url);
      if (link.protocol !== 'https:' || !['whatsapp.com', 'www.whatsapp.com'].includes(link.hostname) || link.username || link.password || link.port) throw new Error();
      code = link.pathname.match(/^\/channel\/([a-zA-Z0-9_-]{8,100})\/?$/)?.[1];
      if (!code) throw new Error();
    } catch { throw Object.assign(new Error('Paste a WhatsApp channel link: https://whatsapp.com/channel/…'), { status: 400 }); }
    update('Looking up the channel link');
    channelLookup = { state: 'loading', stage: 'metadata', label: 'Resolving the channel link', startedAt: new Date(now()).toISOString(), completedAt: null };
    let value;
    try { value = await bounded(() => client.getChannelByInviteCode(code), 'Channel lookup'); }
    catch (cause) {
      console.warn(`WhatsApp channel lookup: ${cause.code || 'CHANNEL_LOOKUP'}: ${String(cause.message).slice(0, 400)}`);
      update('Channel lookup failed');
      const message = cause.code === 'CHANNEL_UNAVAILABLE' ? 'WhatsApp reports this channel is unavailable to the linked device. The link may still work on your phone.'
        : cause.code === 'CHANNEL_RESPONSE' ? 'WhatsApp returned a channel response this connector could not read. Your link has not been marked invalid.'
        : cause.message === 'Channel lookup timed out.' ? 'WhatsApp channel lookup timed out after 20 seconds. Your device is still paired; try again.'
        : 'The WhatsApp channel lookup failed in the connector. This does not mean your link is invalid. Try again or import a forwarded post while this is investigated.';
      channelLookup = { ...channelLookup, state: 'error', label: message, completedAt: new Date(now()).toISOString() };
      throw Object.assign(new Error(message), { status: 502 });
    }
    const source = sourceInfo(value || {});
    if (!source || source.kind !== 'channel') { channelLookup = { ...channelLookup, state: 'error', label: 'No channel returned for this link', completedAt: new Date(now()).toISOString() }; throw Object.assign(new Error('WhatsApp did not return a channel for this link.'), { status: 404 }); }
    channelLookup = { ...channelLookup, stage: 'posts', label: `Found “${source.name}”; checking post access` };
    update(channelLookup.label);
    try {
      const channel = await bounded(() => client.getChatById(source.id), 'Channel access check');
      if (!channel?.fetchMessages) throw new Error('Channel preview unavailable.');
      await bounded(() => channel.fetchMessages({ limit: 1 }), 'Channel post check');
    } catch (cause) {
      console.warn(`WhatsApp channel post check: ${String(cause.message).slice(0, 400)}`);
      const timedOut = /timed out/.test(cause.message);
      const message = timedOut ? `Found “${source.name}”, but opening its posts timed out. This does not confirm an access restriction. No job posts were imported.` : `Found “${source.name}”, but the connector could not open its posts. No job posts were imported.`;
      channelLookup = { ...channelLookup, state: 'error', label: message, completedAt: new Date(now()).toISOString() };
      update('Channel post check failed');
      throw Object.assign(new Error(message), { status: 502 });
    }
    saved.channels = [...new Map([...saved.channels, source].map(c => [c.id, c])).values()].slice(-100);
    await persist();
    chats = [...new Map([...chats, source].map(c => [c.id, c])).values()].sort((a, b) => a.name.localeCompare(b.name));
    discovery.channels = { state: 'ready', count: chats.filter(c => c.kind === 'channel').length, error: '' };
    channelListing = { ...channelListing, available: discovery.channels.count, addedByLink: saved.channels.length };
    channelLookup = { ...channelLookup, state: 'success', label: `“${source.name}” added and post access checked`, completedAt: new Date(now()).toISOString() };
    update('Channel added; select and save it to start imports');
    return status(owner);
  }
  async function disconnect(owner) {
    ownerCheck(owner);
    const wasReady = state === 'ready';
    state = 'disconnecting'; qr = ''; saved.selected = []; await persist();
    if (syncing) await syncing;
    if (client) { if (wasReady) await client.logout(); await client.destroy().catch(() => {}); }
    if (starting) await starting;
    client = null;
    state = 'disconnected'; qr = ''; error = ''; chats = []; saved.relay = null; saved.channels = []; await persist();
    return status(owner);
  }
  async function dispatch(owner, action, data = {}) {
    ownerCheck(owner);
    if (action === 'status') return status(owner);
    if (action === 'start') return start(owner, data.relay);
    if (action === 'select') return select(owner, data.ids);
    if (action === 'addChannel') return addChannel(owner, data.url);
    if (action === 'checkSource') {
      if (state !== 'ready' || !chats.some(source => source.id === data.id)) throw Object.assign(new Error('Choose an available source first.'), { status: 400 });
      let stage = 'Source access check';
      try {
        const source = await bounded(() => client.getChatById(data.id), 'Source access check');
        if (!source?.fetchMessages) throw new Error('Source is not available in this session.');
        if (data.open === true) {
          stage = 'Open source history';
          await bounded(() => client.interface.openChatWindow(data.id), 'Open source history');
          await new Promise(resolve => setTimeout(resolve, 1500));
        }
        stage = 'Source post check';
        const sample = await bounded(() => source.fetchMessages({ limit: 100 }), stage);
        const dated = sample.map(message => ({ at: Number(message.timestamp) * 1000, link: /https?:\/\/\S+/i.test(message.body || '') }))
          .filter(message => Number.isFinite(message.at) && message.at > 0).sort((a, b) => a.at - b.at);
        const days = {};
        for (const message of dated) {
          const day = new Date(message.at + 5.5 * 3600000).toISOString().slice(0, 10);
          const counts = days[day] ||= { messages: 0, links: 0 };
          counts.messages++;
          if (message.link) counts.links++;
        }
        return { ...status(owner), sourceCheck: { ok: true, availableMessages: sample.length,
          oldest: dated.length ? new Date(dated[0].at).toISOString() : null,
          newest: dated.length ? new Date(dated.at(-1).at).toISOString() : null, days } };
      } catch (cause) { console.warn(`WhatsApp source access (${stage}): ${String(cause.message).slice(0, 400)}`); return { ...status(owner), sourceCheck: { ok: false, stage, error: String(cause.message) } }; }
    }
    if (action === 'disconnect') return disconnect(owner);
    if (action === 'chats') { void refreshChats().catch(() => { error = 'Could not refresh sources.'; }); return status(owner); }
    if (action === 'sync') { void sync().catch(() => { error = 'Could not sync posts.'; }); return status(owner); }
    throw Object.assign(new Error('Unknown WhatsApp action.'), { status: 400 });
  }
  const timer = setInterval(() => { void sync().catch(() => { error = 'Import failed; the next sync will retry.'; }); }, 60000);
  timer.unref();
  const discoveryTimer = setInterval(() => { if (state === 'ready' && !discovering && retryAt && now() >= retryAt) void refreshChats().catch(() => {}); }, 5000);
  discoveryTimer.unref();
  async function close() { closed = true; clearInterval(timer); clearInterval(discoveryTimer); if (client) await client.destroy().catch(() => {}); if (syncing) await syncing; if (discovering) await discovering; if (starting) await starting; await saving; }
  return { dispatch, close, resume: () => saved.owner && saved.relay ? start(saved.owner, saved.relay) : null };
}

export function bridgeServer(bridge, token, port = 4319) {
  if (typeof token !== 'string' || token.length < 40) throw new Error('Set WHATSAPP_BRIDGE_TOKEN with setup:local.');
  return createServer(async (request, response) => {
    const reply = (status, body) => { response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); response.end(JSON.stringify(body)); };
    // Loopback binding, exact Host, no browser origins, bearer auth, and workspace ownership.
    if (request.headers.host !== `127.0.0.1:${port}` || request.headers.origin) return reply(403, { error: 'Use the authenticated workspace connection.' });
    const supplied = Buffer.from((request.headers.authorization || '').replace(/^Bearer /, ''));
    const expected = Buffer.from(token);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return reply(401, { error: 'Invalid bridge token.' });
    if (request.method !== 'POST' || request.url !== '/connection') return reply(404, { error: 'Not found.' });
    try {
      let body = ''; for await (const chunk of request) { body += chunk; if (Buffer.byteLength(body) > 20000) return reply(413, { error: 'Request too large.' }); }
      const data = JSON.parse(body);
      reply(200, await bridge.dispatch(request.headers['x-applyflow-owner'] || '', data.action, data));
    } catch (error) { reply(error.status || 500, { error: error.status ? error.message : 'WhatsApp connection failed. Try again.' }); }
  });
}
