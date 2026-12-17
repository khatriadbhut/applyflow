// WhatsApp Web can rename serialized ID fields. Keep that compatibility at the
// local client boundary, and discover sources without serializing every chat.
export function readableWhatsAppClient(client) {
  let prepared;
  async function prepare() {
    if (!prepared) prepared = client.pupPage.evaluate(() => {
      const api = window.WWebJS;
      if (api.applyflowReadableIds) return;
      function alias(id) {
        if (id && typeof id === 'object' && !id._serialized && typeof id.$1 === 'string') {
          try { Object.defineProperty(id, '_serialized', { value: id.$1, configurable: true, enumerable: true }); } catch {}
        }
        return id;
      }
      const chatModel = api.getChatModel, messageModel = api.getMessageModel;
      api.getChatModel = async function(chat, options) {
        alias(chat?.id); alias(chat?.lastReceivedKey);
        const value = await chatModel.call(this, chat, options);
        alias(value?.id); alias(value?.lastMessage?.id);
        return value;
      };
      api.getMessageModel = function(message) {
        alias(message?.id); alias(message?.id?.remote); alias(message?.id?.participant);
        const value = messageModel.call(this, message);
        alias(value?.id);
        return value;
      };
      api.applyflowReadableIds = true;
    }).catch(error => { prepared = null; throw error; });
    return prepared;
  }
  async function list(kind) {
    await prepare();
    if (kind === 'channel') {
      client.channelListingInfo = { complete: false, method: 'account-query' };
      const result = await client.pupPage.evaluate(async () => {
        const query = window.require('WAWebNewsletterMetadataQueryJob');
        if (typeof query.queryAllNewslettersMetadata !== 'function') return { complete: false, sources: [] };
        const response = await query.queryAllNewslettersMetadata();
        const rows = Array.isArray(response) ? response : response?.newsletters || response?.newslettersMetadata || response?.data?.newsletters;
        if (!Array.isArray(rows)) throw new Error(`Unexpected followed-channel list shape: ${Object.keys(response || {}).join(', ')}`);
        const sources = rows.map(row => {
          const rawId = row.idJid || row.id;
          const id = typeof rawId === 'string' ? rawId : rawId?._serialized || rawId?.$1 || (rawId?.user && rawId?.server ? `${rawId.user}@${rawId.server}` : '');
          if (!/^\d+@newsletter$/.test(id)) return null;
          const name = row.newsletterNameMetadataMixin?.nameElementValue || row.titleMetadata?.title || row.name || id;
          return { id: { _serialized: id }, name: String(name), isChannel: true };
        }).filter(Boolean);
        if (sources.length !== rows.length) throw new Error('Some followed-channel IDs could not be read.');
        return { complete: true, sources };
      });
      if (result.complete) {
        client.channelListingInfo = { complete: true, method: 'account-query', accountCount: result.sources.length };
        return result.sources;
      }
      client.channelListingInfo = { complete: false, method: 'linked-device-cache' };
    }
    return client.pupPage.evaluate(sourceKind => {
      const collections = window.require('WAWebCollections');
      const collection = sourceKind === 'channel' ? collections.WAWebNewsletterCollection : collections.Chat;
      if (!collection?.getModelsArray) throw new Error('WhatsApp source collection is unavailable.');
      return collection.getModelsArray().flatMap(chat => {
        const rawId = chat.id || chat.__x_id;
        const id = rawId?._serialized || rawId?.$1 || (rawId?.user && rawId?.server ? `${rawId.user}@${rawId.server}` : '');
        if (!(sourceKind === 'channel' ? /^\d+@newsletter$/ : /^\d+(?:-\d+)?@g\.us$/).test(id)) return [];
        const name = chat.name || chat.formattedTitle || chat.__x_name || chat.newsletterMetadata?.name || id;
        return [{ id: { _serialized: id }, name: String(name), isGroup: sourceKind === 'group', isChannel: sourceKind === 'channel' }];
      });
    }, kind);
  }
  // Channel lookup needs only ID and name. The upstream helper also decodes
  // optional pictures/metadata and loads a full chat, which can fail even when
  // the channel itself exists.
  client.getChannelByInviteCode = async code => {
    await prepare();
    const result = await client.pupPage.evaluate(async inviteCode => {
      try {
        const modelUtils = window.require('WAWebNewsletterModelUtils');
        const role = typeof modelUtils.getRoleByIdentifier === 'function' ? modelUtils.getRoleByIdentifier(inviteCode) : undefined;
        const query = window.require('WAWebNewsletterMetadataQueryJob');
        if (typeof query.queryNewsletterMetadataByInviteCode !== 'function') return { ok: false, code: 'CHANNEL_PROVIDER', detail: `Channel query API changed. Available exports: ${Object.keys(query).join(', ')}` };
        const response = await query.queryNewsletterMetadataByInviteCode(inviteCode, role);
        const rawId = response?.idJid;
        const id = typeof rawId === 'string' ? rawId : rawId?._serialized || rawId?.$1 || (rawId?.user && rawId?.server ? `${rawId.user}@${rawId.server}` : '');
        if (!/^\d+@newsletter$/.test(id)) return { ok: false, code: 'CHANNEL_RESPONSE', detail: 'No channel ID in WhatsApp metadata.' };
        const name = response?.newsletterNameMetadataMixin?.nameElementValue || id;
        return { ok: true, id: { _serialized: id }, name: String(name) };
      } catch (error) {
        return { ok: false, code: error.name === 'ServerStatusCodeError' ? 'CHANNEL_UNAVAILABLE' : 'CHANNEL_PROVIDER', detail: `${error.name}: ${String(error.message).slice(0, 300)}` };
      }
    }, code);
    if (!result.ok) throw Object.assign(new Error(result.detail), { code: result.code });
    return result;
  };
  client.getChatById = async id => {
    await prepare();
    const result = await client.pupPage.evaluate(async chatId => {
      const chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
      if (!chat) return null;
      return { id: { _serialized: chatId }, name: String(chat.name || chat.formattedTitle || chat.__x_name || chatId) };
    }, id);
    if (!result) return null;
    return { ...result, fetchMessages: async ({ limit = 100 } = {}) => client.pupPage.evaluate(async ({ chatId, count }) => {
      const chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
      if (!chat?.msgs) throw new Error('WhatsApp has not made messages available for this source.');
      const eligible = message => !message.isNotification && message.type !== 'newsletter_notification';
      let messages = chat.msgs.getModelsArray().filter(eligible);
      // Bound history requests, and retain only the minimal fields needed by
      // imports. No contact, media or group-membership serialization is needed.
      for (let page = 0; messages.length < count && page < 5; page++) {
        // A channel history request can stall indefinitely. Keep the messages
        // already available instead of losing the entire import to that stall.
        let timer;
        let loaded;
        try {
          loaded = await Promise.race([
            window.require('WAWebChatLoadMessages').loadEarlierMsgs({ chat }),
            new Promise(resolve => { timer = setTimeout(() => resolve(null), 2500); }),
          ]);
        } finally { clearTimeout(timer); }
        if (!loaded?.length) break;
        messages = [...new Map([...loaded.filter(eligible), ...messages].map(message => [message.id?._serialized || message.id?.$1 || message.id?.id, message])).values()];
      }
      return messages.sort((a, b) => a.t - b.t).slice(-count).map(message => ({
        id: { _serialized: message.id?._serialized || message.id?.$1 || (message.id?.id ? `${chatId}:${message.id.id}` : '') },
        body: String(message.body || message.caption || ''), timestamp: Number(message.t),
      }));
    }, { chatId: id, count: Math.min(100, Math.max(1, limit)) }) };
  };
  client.getChats = () => list('group');
  client.getChannels = () => list('channel');
  return client;
}
