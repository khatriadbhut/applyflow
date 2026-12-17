import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { request as httpRequest } from 'node:http';
import { bridgeServer, createWhatsAppBridge, sourceInfo } from '../lib/whatsapp-bridge.mjs';
import { whatsappLeads } from '../lib/whatsapp-import.mjs';

const owner = 'a'.repeat(64), relay = { url: 'http://127.0.0.1:5173/api/inbox', token: 'b'.repeat(64) };
const group = { id: { _serialized: '123-456@g.us' }, name: 'Engineering Jobs' };
const channel = { id: { _serialized: '123@newsletter' }, name: 'Campus Careers' };
const tick = () => new Promise(resolve => setImmediate(resolve));
async function idle(bridge) {
  for (let i = 0; i < 200; i++) {
    await new Promise(resolve => setTimeout(resolve, 1));
    const value = await bridge.dispatch(owner, 'status');
    if (!value.syncing && !value.discovering) return value;
  }
  throw new Error('Bridge did not become idle.');
}
async function fixture(t, overrides = {}) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'applyflow-wa-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const fake = new EventEmitter();
  Object.assign(fake, { initialize: async () => {}, destroy: async () => {}, logout: async () => {},
    getChats: async () => [group, { id: { _serialized: '999@c.us' }, name: 'Private chat' }], getChannels: async () => [channel],
    getChatById: async id => ({ ...(id === group.id._serialized ? group : channel), fetchMessages: async () => [] }), ...overrides });
  const delivered = [];
  const options = { directory, timeoutMs: 30, clientFactory: () => fake, qrImage: async () => 'data:image/png;base64,QR', deliver: async (_, value) => { delivered.push(value); return { added: 1 }; } };
  const bridge = await createWhatsAppBridge(options);
  t.after(() => bridge.close());
  await bridge.dispatch(owner, 'start', { relay }); fake.emit('ready'); await tick();
  return { bridge, fake, delivered, options };
}

test('lists groups and channels while excluding private chats', async t => {
  const { bridge } = await fixture(t);
  await bridge.dispatch(owner, 'chats'); const status = await idle(bridge);
  assert.equal(status.state, 'ready'); assert.equal(status.chats.length, 2);
  assert.deepEqual(status.chats.map(c => c.kind).sort(), ['channel', 'group']);
  assert.equal(sourceInfo({ id: { _serialized: '123@c.us' } }), null);
  await assert.rejects(bridge.dispatch('c'.repeat(64), 'status'), e => e.status === 403);
  await assert.rejects(bridge.dispatch(owner, 'select', { ids: ['123@c.us'] }), e => e.status === 400);
});

test('imports only selected sources, retries failed deliveries and survives restart without replay', async t => {
  let attempts = 0;
  const message = { id: { _serialized: 'message-1' }, body: 'Company: Example\nRole: Engineer\nhttps://example.com/jobs/1', timestamp: Math.floor(Date.now() / 1000) };
  const { bridge, options, delivered } = await fixture(t, { getChatById: async id => ({ ...group, fetchMessages: async () => { assert.equal(id, group.id._serialized); return [message]; } }) });
  const retryOptions = { ...options, deliver: async (...args) => { attempts++; if (attempts === 1) throw new Error('Offline'); return options.deliver(...args); } };
  await bridge.close();
  const retry = await createWhatsAppBridge(retryOptions); t.after(() => retry.close());
  await retry.resume(); options.clientFactory().emit('ready'); await tick();
  await retry.dispatch(owner, 'select', { ids: [group.id._serialized] });
  await retry.dispatch(owner, 'sync');
  await idle(retry);
  assert.equal((await retry.dispatch(owner, 'status')).sourceErrors.length, 1);
  await retry.dispatch(owner, 'sync'); await idle(retry); assert.equal(attempts, 2); assert.equal(delivered.length, 1);
  assert.equal(delivered[0].whatsapp.chatName, group.name);
  await retry.dispatch(owner, 'sync'); await idle(retry); assert.equal(attempts, 2);
  await retry.close();
  const restored = await createWhatsAppBridge(retryOptions); t.after(() => restored.close());
  await restored.resume(); options.clientFactory().emit('ready'); await tick();
  await restored.dispatch(owner, 'sync'); await idle(restored); assert.equal(attempts, 2);
});

test('rejects unknown sources, invalid relay destinations, and stops imports on disconnect', async t => {
  const { bridge, fake } = await fixture(t); let loggedOut = false; fake.logout = async () => { loggedOut = true; };
  await assert.rejects(bridge.dispatch(owner, 'select', { ids: ['999@g.us'] }), e => e.status === 400);
  await assert.rejects(bridge.dispatch(owner, 'start', { relay: { ...relay, url: 'http://example.com/api/inbox' } }), e => e.status === 400);
  await bridge.dispatch(owner, 'select', { ids: [channel.id._serialized] });
  await bridge.dispatch(owner, 'disconnect'); assert.equal(loggedOut, true);
  assert.deepEqual((await bridge.dispatch(owner, 'status')).selected, []);
  assert.equal((await bridge.dispatch(owner, 'status')).state, 'disconnected');
});

test('channel discovery failure keeps groups visible and reports a retry instead of a spinner', async t => {
  const { bridge, fake } = await fixture(t, { getChannels: async () => { throw new Error('Channel failure'); } });
  const status = await idle(bridge);
  assert.equal(status.state, 'ready'); assert.equal(status.chats.length, 1);
  assert.equal(status.discovery.groups.state, 'ready'); assert.equal(status.discovery.channels.state, 'error');
  assert.equal(status.discovering, false); assert.ok(status.nextDiscoveryAt);
  fake.getChannels = async () => [channel];
  await bridge.dispatch(owner, 'chats'); const recovered = await idle(bridge);
  assert.equal(recovered.chats.length, 2); assert.equal(recovered.discovery.channels.state, 'ready');
  assert.equal(recovered.nextDiscoveryAt, null);
});

test('a stalled source lookup times out while other sources appear immediately', async t => {
  const { bridge } = await fixture(t, { getChannels: () => new Promise(() => {}) });
  const loading = await bridge.dispatch(owner, 'status');
  assert.equal(loading.discovery.groups.count, 1); assert.equal(loading.discovery.channels.state, 'loading');
  const finished = await idle(bridge);
  assert.equal(finished.discovery.channels.state, 'error'); assert.equal(finished.discovering, false);
});

test('shows provider-reported loading progress and accepts renamed message IDs', async t => {
  const { bridge, fake, delivered } = await fixture(t, { getChatById: async () => ({ ...channel, fetchMessages: async () => [{ id: { $1: 'new-id' }, timestamp: Date.now() / 1000, body: 'Engineer https://example.com/jobs/2' }] }) });
  fake.emit('loading_screen', 67);
  assert.equal((await bridge.dispatch(owner, 'status')).activity.percent, 67);
  assert.equal((await bridge.dispatch(owner, 'status')).deviceSync.percent, 67);
  assert.equal(sourceInfo({ id: { $1: '456@newsletter' }, name: 'Channel' }).kind, 'channel');
  await bridge.dispatch(owner, 'select', { ids: [channel.id._serialized] }); await idle(bridge);
  assert.equal(delivered.length, 1); assert.equal(delivered[0].whatsapp.id, 'new-id');
  const status = await bridge.dispatch(owner, 'status');
  assert.equal(status.syncProgress.completed, 1); assert.equal(status.syncProgress.checked, 1);
  assert.equal(status.deviceSync.percent, 67);
});

test('channel links resolve without auto-selecting and remain available after a cache refresh', async t => {
  let lookupCount = 0;
  const { bridge } = await fixture(t, { getChannels: async () => [], getChannelByInviteCode: async code => { lookupCount++; assert.equal(code, 'ValidChannelCode'); return channel; } });
  await assert.rejects(bridge.dispatch(owner, 'addChannel', { url: 'https://evil.test/channel/ValidChannelCode' }), e => e.status === 400);
  assert.equal(lookupCount, 0);
  const result = await bridge.dispatch(owner, 'addChannel', { url: 'https://whatsapp.com/channel/ValidChannelCode' });
  assert.equal(result.discovery.channels.count, 1); assert.deepEqual(result.selected, []);
  await bridge.dispatch(owner, 'chats'); const refreshed = await idle(bridge);
  assert.equal(refreshed.discovery.channels.count, 1); assert.ok(refreshed.chats.some(c => c.id === channel.id._serialized));
  assert.equal(refreshed.channelListing.complete, false);
  assert.equal(refreshed.channelListing.addedByLink, 1);
  assert.equal(refreshed.channelLookup.state, 'success');
});

test('a channel post timeout is reported as a timeout rather than an access denial', async t => {
  const { bridge } = await fixture(t, { getChannelByInviteCode: async () => channel, getChatById: () => new Promise(() => {}) });
  const pending = bridge.dispatch(owner, 'addChannel', { url: 'https://whatsapp.com/channel/ValidChannelCode' });
  await tick();
  const checking = await bridge.dispatch(owner, 'status');
  assert.equal(checking.channelLookup.stage, 'posts');
  assert.equal(checking.channelLookup.state, 'loading');
  await assert.rejects(pending, error => error.status === 502 && /timed out/.test(error.message));
  const status = await bridge.dispatch(owner, 'status');
  assert.equal(status.channelLookup.state, 'error');
  assert.match(status.channelLookup.label, /does not confirm an access restriction/);
  assert.notEqual(status.activity.label, 'Looking up the channel link');
  assert.equal(status.channelListing.complete, false);
});

test('account query completeness is preserved and source checks are limited to available sources', async t => {
  let reads = 0;
  const { bridge, fake } = await fixture(t, { getChatById: async () => { reads++; return { ...channel, fetchMessages: async () => [{ body: 'Private source text' }] }; } });
  fake.channelListingInfo = { complete: true, method: 'account-query', accountCount: 1 };
  await bridge.dispatch(owner, 'chats');
  const refreshed = await idle(bridge);
  assert.equal(refreshed.channelListing.complete, true);
  assert.equal(refreshed.channelListing.accountCount, 1);
  await assert.rejects(bridge.dispatch(owner, 'checkSource', { id: '999@newsletter' }), error => error.status === 400);
  assert.equal(reads, 0);
  const checked = await bridge.dispatch(owner, 'checkSource', { id: channel.id._serialized });
  assert.equal(checked.sourceCheck.ok, true); assert.equal(checked.sourceCheck.availableMessages, 1);
  assert.ok(!JSON.stringify(checked.sourceCheck).includes('Private source text'));
  assert.deepEqual(checked.selected, []);
});

test('preserves source and timestamp without treating forwarded text as verified facts', () => {
  const leads = whatsappLeads({ text: 'Company: Example\nRole: Engineer\nhttps://example.com/jobs/1', whatsapp: { id: 'msg', chatId: '123@newsletter', chatName: 'Jobs', at: '2026-10-31T00:00:00Z' } });
  assert.equal(leads.length, 1); assert.equal(leads[0].publishedAt, null);
  assert.equal(leads[0].sources[0].at, '2026-10-31T00:00:00.000Z');
  assert.equal(leads[0].sources[0].name, 'WhatsApp / Jobs'); assert.equal(leads[0].sources[0].messageId, 'msg');
  assert.equal(leads[0].availability, 'unverified'); assert.match(leads[0].description, /Company: Example/);
  assert.throws(() => whatsappLeads({ text: 'secret', whatsapp: { id: 'x', chatId: '123@c.us', chatName: 'Private' } }), SyntaxError);
});

test('HTTP boundary requires bearer auth, loopback host and no browser Origin', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'applyflow-wa-http-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const token = 'd'.repeat(64);
  const bridge = await createWhatsAppBridge({ directory, clientFactory: () => {}, qrImage: () => {}, deliver: () => {} });
  t.after(() => bridge.close());
  const server = bridgeServer(bridge, token, 4319);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/connection`;
  const request = extra => new Promise((resolve, reject) => {
    const req = httpRequest(url, { method: 'POST', headers: { Host: '127.0.0.1:4319', Authorization: `Bearer ${token}`, 'X-Applyflow-Owner': owner, ...extra } }, response => { response.resume(); response.on('end', () => resolve({ status: response.statusCode })); });
    req.on('error', reject); req.end(JSON.stringify({ action: 'status' }));
  });
  assert.equal((await request({ Authorization: 'wrong' })).status, 401);
  assert.equal((await request({ Origin: 'https://evil.test' })).status, 403);
  assert.equal((await request({ Host: 'evil.test' })).status, 403);
  assert.equal((await request({})).status, 200);
});
