import { parseMessages } from './leads.mjs';

export function whatsappLeads(payload) {
  const message = payload.whatsapp;
  if (!message || typeof payload.text !== 'string' || !/^\d+(?:-\d+)?@(g\.us|newsletter)$/.test(message.chatId || '') ||
      typeof message.id !== 'string' || !message.id || typeof message.chatName !== 'string') throw new SyntaxError('Invalid WhatsApp import.');
  const at = typeof message.at === 'string' && Number.isFinite(Date.parse(message.at)) ? new Date(message.at).toISOString() : null;
  const name = `WhatsApp / ${message.chatName.slice(0, 200)}`;
  // A WhatsApp message timestamp is evidence of the post, not the job's publication date.
  return parseMessages(payload.text.slice(0, 60000), 'WhatsApp').map(lead => ({ ...lead,
    sources: [{ name, chatId: message.chatId, messageId: message.id, url: lead.url, at: at || new Date().toISOString(), availability: 'unverified', checkedAt: null }] }));
}
