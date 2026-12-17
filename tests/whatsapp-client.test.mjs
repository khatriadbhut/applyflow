import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readableWhatsAppClient } from '../lib/whatsapp-client.mjs';

function clientFor(modules) {
  const window = { WWebJS: { getChatModel: value => value, getMessageModel: value => value }, require: name => {
    if (!Object.hasOwn(modules, name)) throw new Error(`Missing module ${name}`);
    return modules[name];
  } };
  return readableWhatsAppClient({ pupPage: { evaluate: async (fn, arg) => runInNewContext(`(${fn.toString()})`, { window, setTimeout, clearTimeout })(arg) } });
}

test('channel lookup works when WhatsApp removed getRoleByIdentifier and optional metadata is absent', async () => {
  let calls = 0;
  const client = clientFor({
    WAWebNewsletterModelUtils: {},
    WAWebNewsletterMetadataQueryJob: { queryNewsletterMetadataByInviteCode: async (code, role) => {
      assert.equal(code, 'KnownChannelCode'); assert.equal(role, undefined); calls++;
      return { idJid: '123456@newsletter', newsletterNameMetadataMixin: { nameElementValue: 'Engineering Jobs' } };
    } },
  });
  const result = await client.getChannelByInviteCode('KnownChannelCode');
  assert.equal(result.id._serialized, '123456@newsletter'); assert.equal(result.name, 'Engineering Jobs');
  assert.equal(calls, 1);
});

test('channel lookup supports existing role helper and renamed IDs without requesting a full chat', async () => {
  const client = clientFor({
    WAWebNewsletterModelUtils: { getRoleByIdentifier: () => 'subscriber' },
    WAWebNewsletterMetadataQueryJob: { queryNewsletterMetadataByInviteCode: async (_, role) => {
      assert.equal(role, 'subscriber');
      return { idJid: { $1: '456@newsletter' } };
    } },
  });
  const result = await client.getChannelByInviteCode('Code');
  assert.equal(result.id._serialized, '456@newsletter'); assert.equal(result.name, '456@newsletter');
});

test('channel lookup distinguishes provider incompatibility from an invalid response', async () => {
  const changed = clientFor({ WAWebNewsletterModelUtils: {}, WAWebNewsletterMetadataQueryJob: {} });
  await assert.rejects(changed.getChannelByInviteCode('Code'), error => error.code === 'CHANNEL_PROVIDER');
  const invalid = clientFor({ WAWebNewsletterModelUtils: {}, WAWebNewsletterMetadataQueryJob: { queryNewsletterMetadataByInviteCode: async () => ({}) } });
  await assert.rejects(invalid.getChannelByInviteCode('Code'), error => error.code === 'CHANNEL_RESPONSE');
});

test('discovers the account channel list instead of relying on an empty local cache', async () => {
  let queried = false;
  const client = clientFor({
    WAWebNewsletterMetadataQueryJob: { queryAllNewslettersMetadata: async () => {
      queried = true;
      return [{ idJid: '111@newsletter', newsletterNameMetadataMixin: { nameElementValue: 'First' } },
        { idJid: { $1: '222@newsletter' }, newsletterNameMetadataMixin: { nameElementValue: 'Second' } }];
    } },
    WAWebCollections: { WAWebNewsletterCollection: { getModelsArray: () => [] } },
  });
  const channels = await client.getChannels();
  assert.equal(queried, true); assert.equal(channels.length, 2);
  assert.equal(channels[0].name, 'First'); assert.equal(channels[1].id._serialized, '222@newsletter');
  assert.equal(client.channelListingInfo.complete, true); assert.equal(client.channelListingInfo.accountCount, 2);
});

test('an incomplete account response cannot be labeled a complete channel list', async () => {
  const client = clientFor({ WAWebNewsletterMetadataQueryJob: { queryAllNewslettersMetadata: async () => [{ idJid: '111@newsletter' }, {}] } });
  await assert.rejects(client.getChannels(), /could not be read/);
  assert.notEqual(client.channelListingInfo?.complete, true);
});

test('falls back to cached channels explicitly when the account query is unavailable', async () => {
  const client = clientFor({ WAWebNewsletterMetadataQueryJob: {}, WAWebCollections: { WAWebNewsletterCollection: { getModelsArray: () => [{ id: { $1: '123@newsletter' }, name: 'Cached' }] } } });
  const channels = await client.getChannels();
  assert.equal(channels.length, 1); assert.equal(channels[0].name, 'Cached');
  assert.equal(client.channelListingInfo.complete, false);
});

test('returns available channel posts when loading older history stalls', async () => {
  const chat = { name: 'Jobs', msgs: { getModelsArray: () => [{ id: { $1: 'post-1' }, body: 'Current job', t: 1793600000 }] } };
  const window = { WWebJS: { getChatModel: x => x, getMessageModel: x => x, getChat: async () => chat }, require: () => ({ loadEarlierMsgs: () => new Promise(() => {}) }) };
  const client = readableWhatsAppClient({ pupPage: { evaluate: async (fn, arg) => runInNewContext(`(${fn.toString()})`, { window, setTimeout, clearTimeout })(arg) } });
  const source = await client.getChatById('123@newsletter');
  const messages = await source.fetchMessages({ limit: 100 });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].body, 'Current job');
  assert.equal(messages[0].id._serialized, 'post-1');
});
