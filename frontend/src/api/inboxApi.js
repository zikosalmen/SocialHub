import api from './axios';

/** Legacy XML endpoint — kept for SOA compliance tests */
export const processMessage = async ({ messageId, body, language = 'fr' }) => {
  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<processMessage>
  <messageId>${messageId}</messageId>
  <body><![CDATA[${body}]]></body>
  <language>${language}</language>
</processMessage>`;
  const res = await api.post('/inbox/process', xmlBody, {
    headers: { 'Content-Type': 'application/xml', Accept: 'application/xml' },
  });
  return res.data;
};

/** Fetch the connected Facebook pages for the tenant */
export const getInboxPages = async () => {
  const res = await api.get('/inbox/pages');
  return res.data;
};

/** Toggle AI auto-reply ON / OFF for a specific page */
export const setPageAutoReply = async (pageId, enabled) => {
  const res = await api.put(`/inbox/pages/${pageId}/auto-reply`, { enabled });
  return res.data;
};

/** Update AI prompt/instructions for a specific page */
export const updatePagePrompt = async (pageId, prompt) => {
  const res = await api.put(`/inbox/pages/${pageId}/prompt`, { prompt });
  return res.data;
};

/** Test prompt live with a sample customer message */
export const testPagePrompt = async (pageId, testMessage, prompt, options = {}) => {
  const res = await api.post(`/inbox/pages/${pageId}/test-prompt`, { testMessage, prompt, ...options });
  return res.data;
};

/** Fetch conversations (clients) for a given page */
export const getPageConversations = async (pageId) => {
  const res = await api.get(`/inbox/pages/${pageId}/conversations`);
  return res.data;
};

/** Fetch full message history for a conversation */
export const getConversationMessages = async (conversationId) => {
  const res = await api.get(`/inbox/conversations/${conversationId}/messages`);
  return res.data;
};

/** Manager manually sends a reply to a conversation */
export const sendManualReply = async (conversationId, messageText) => {
  const res = await api.post(`/inbox/conversations/${conversationId}/reply`, { messageText });
  return res.data;
};

/** Simulate a client message (for sandbox / test) — also triggers AI if auto-reply is ON */
export const simulateClientMessage = async ({ pageId, conversationId, customerName, messageText }) => {
  const res = await api.post(`/inbox/pages/${pageId}/simulate-client-message`, {
    conversationId, customerName, messageText,
  });
  return res.data;
};

/** Request an AI draft for manager review (without sending) */
export const getAiDraft = async (conversationId) => {
  const res = await api.post(`/inbox/conversations/${conversationId}/draft-ai`);
  return res.data;
};
